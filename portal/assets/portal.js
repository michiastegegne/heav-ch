import { HEAV_ADMIN_CONFIG, isBackendConfigured } from "/admin/config.js";

function invoiceDisplayStatus(invoice) {
  if (invoice.status !== "sent") return invoice.status;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(invoice.due_date || "")) return invoice.status;
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zurich", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const days = (Date.parse(invoice.due_date) - Date.parse(today)) / 86400000;
  return days < 0 ? "overdue" : days === 0 ? "due_today" : days <= 7 ? "due_soon" : "sent";
}
const invoiceDisplayLabel = (value) => ({due_soon:"Bald fällig",due_today:"Heute fällig",sent:"Offen"})[value];

const invoiceStatusStyles = document.createElement("style");
invoiceStatusStyles.textContent = "\nbody .status.due_soon, body .project-doc-badge.due_soon {background:#fff2bd!important;color:#785600!important;border-color:#d8b64a!important;}\nbody .status.due_today, body .project-doc-badge.due_today {background:#ffe4cc!important;color:#9a4100!important;border-color:#e6a46d!important;}\nbody .status.overdue {background:#fde1e4!important;color:#a51e32!important;border-color:#e5a1aa!important;}\n";
document.head.append(invoiceStatusStyles);

const loading = document.querySelector("#loading-screen");
const portal = document.querySelector("#portal");
const projectsEl = document.querySelector("#portal-projects");
const offersEl = document.querySelector("#portal-offers");
const invoicesEl = document.querySelector("#portal-invoices");
const filesEl = document.querySelector("#portal-files");
const mediaEl = document.querySelector("#portal-media");
const mediaSection = document.querySelector("#media-section");
const mediaNav = document.querySelector("#media-nav");
const mediaDialog = document.querySelector("#media-dialog");
const mediaStage = document.querySelector("#media-stage");
const galleryDialog = document.querySelector('#gallery-share-dialog');
const galleryForm = document.querySelector('#gallery-share-form');
let galleryProjectId = null;
let galleryShareId = null;
let activeMedia = [];
let activeMediaIndex = -1;
const mediaUrls = new Map();
const projectCount = document.querySelector("#project-count");
const customerSwitcher = document.querySelector("#portal-customer-switcher");
const customerSelect = document.querySelector("#portal-customer-select");
const customerLoading = document.querySelector("#portal-customer-loading");
const reviewForm = document.querySelector("#review-form");
const reviewCustomerField = document.querySelector("#review-customer-field");
const reviewCustomer = document.querySelector("#review-customer");
const reviewMessage = document.querySelector("#review-message");
const offerAcceptDialog = document.querySelector("#offer-accept-dialog");
const offerAcceptConfirm = document.querySelector("#offer-accept-confirm");
const invoicePreviewDialog = document.querySelector("#invoice-preview-dialog");
const invoicePreviewTitle = document.querySelector("#invoice-preview-title");
const invoicePreviewFrame = document.querySelector("#invoice-preview-frame");
const invoicePreviewLoading = document.querySelector("#invoice-preview-loading");
const invoicePreviewDownload = document.querySelector("#invoice-preview-download");
let supabase;
let previewBlob = null;
let previewFilename = "Rechnung.pdf";
let previewUrl = null;
let memberships = [];
let activeMembership = null;
let activeCustomerId = null;
let portalUserId = null;
let portalData = { projects: [], invoices: [], files: [], offers: [], selections: [] };
let activeOfferId = null;

const esc = (value = "") => String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);
const date = (value) => value ? new Intl.DateTimeFormat("de-CH", { dateStyle: "medium" }).format(new Date(`${value}T12:00:00`)) : "–";
const dateTime = (value) => value ? new Intl.DateTimeFormat("de-CH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "–";
const chf = (rappen = 0) => new Intl.NumberFormat("de-CH", { style: "currency", currency: "CHF" }).format((Number(rappen) || 0) / 100);
const status = (value) => ({ sent: "Offen", paid: "Bezahlt", overdue: "Überfällig", planning: "Planung", active: "Aktiv", completed: "Abgeschlossen", on_hold: "Pausiert", draft: "Entwurf", accepted: "Angenommen", expired: "Abgelaufen", withdrawn: "Zurückgezogen" })[value] || value;
const kind = (value) => ({ image: "BILD", video: "VIDEO", gallery: "GALERIE", offer: "OFFERTE", document: "DOKUMENT" })[value] || "DATEI";

function empty(message) { return `<p class="empty">${esc(message)}</p>`; }
function lightroomAlbumLink(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return "";
    if (url.hostname === "lightroom.adobe.com" && /^\/shares\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) return url.href;
    if (url.hostname === "adobe.ly" && /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) return url.href;
  } catch { /* No Lightroom album attached. */ }
  return "";
}
function renderNextStep(offers, invoices, files) {
  const target = document.querySelector("#portal-next-step");
  if (!target) return;
  const today = new Date().toISOString().slice(0, 10);
  const offer = offers.find((item) => item.status === "sent" && item.valid_until >= today);
  const openInvoices = invoices.filter((item) => ["sent", "overdue"].includes(item.status));
  let title = "Aktuell nichts zu bestätigen";
  let copy = "Sobald etwas für dich bereitsteht, findest du es hier.";
  let href = "";
  let label = "";
  if (offer) {
    title = "Deine Offerte ist bereit";
    copy = `${offer.title} · ${chf(offer.total_rappen)}`;
    href = `#offer-${offer.id}`;
    label = "Offerte prüfen";
  } else if (openInvoices.length) {
    title = "Deine Abrechnung im Blick";
    copy = `${openInvoices.length === 1 ? "Eine Rechnung ist" : `${openInvoices.length} Rechnungen sind`} noch offen. Die Zahlungsdaten findest du im PDF.`;
    href = "#invoices-heading";
    label = "Rechnung ansehen";
  } else if (files.some((file) => file.download_enabled)) {
    title = "Dateien für dich";
    copy = "Deine freigegebenen Dateien stehen zum Download bereit.";
    href = "#files-heading";
    label = "Dateien ansehen";
  }
  target.innerHTML = `<div><span class="eyebrow">NÄCHSTER SCHRITT</span><h2>${esc(title)}</h2><p>${esc(copy)}</p></div>${href ? `<a class="primary-button" href="${esc(href)}">${esc(label)} <span aria-hidden="true">→</span></a>` : ""}`;
}
function renderProjects(projects) {
  projectCount.textContent = `${projects.length} ${projects.length === 1 ? "Projekt" : "Projekte"}`;
  projectsEl.innerHTML = projects.length ? projects.map((project) => `<article class="project-card"><div><span>${esc(status(project.status))}</span><h3>${esc(project.title)}</h3><p>${esc(project.description || "Details und Delivery-Dateien werden hier bereitgestellt.")}</p>${lightroomAlbumLink(project.lightroom_album_url) ? `<a class="lightroom-album-link" href="${esc(lightroomAlbumLink(project.lightroom_album_url))}" target="_blank" rel="noopener noreferrer">Fotogalerie in Lightroom öffnen ↗</a>` : ""}</div><div class="project-meta"><span>${date(project.start_date)}</span><span>${project.due_date ? `bis ${date(project.due_date)}` : ""}</span></div></article>`).join("") : empty("Aktuell ist noch kein Projekt zugewiesen. Sobald HEAV ein Projekt freigibt, erscheint es hier.");
}
function renderInvoices(invoices) {
  invoicesEl.innerHTML = invoices.length ? invoices.map((invoice) => `<article class="record"><div><strong>${esc(invoice.invoice_number)}</strong><small>Fällig ${date(invoice.due_date)} · ${chf(invoice.total_rappen)}</small><div class="portal-document-actions"><button class="text-button" type="button" data-invoice-preview="${esc(invoice.id)}">Vorschau</button><button class="text-button" type="button" data-invoice-download="${esc(invoice.id)}">PDF herunterladen</button></div></div><span class="status ${esc(invoiceDisplayStatus(invoice))}">${esc(invoiceDisplayLabel(invoiceDisplayStatus(invoice)) || status(invoiceDisplayStatus(invoice)))}</span></article>`).join("") : empty("Für dieses Kundenkonto sind aktuell keine Rechnungen freigegeben.");
}
function renderOffers(offers) {
  const money = (value) => `CHF ${new Intl.NumberFormat('de-CH', {minimumFractionDigits:value % 100 ? 2 : 0, maximumFractionDigits:2}).format(Math.abs(value) / 100).replaceAll("'", "’")}${value % 100 ? '' : '.–'}`;
  offersEl.innerHTML = offers.length ? offers.map((offer) => {
    const items = [...(offer.offer_items || [])].sort((a,b) => a.position-b.position);
    const lines = items.filter(item => Number(item.unit_price_rappen) >= 0);
    const regular = lines.reduce((sum,item) => sum + Math.round(Number(item.quantity)*Number(item.unit_price_rappen)),0);
    const discount = items.filter(item => Number(item.unit_price_rappen)<0).reduce((sum,item) => sum + Math.round(Number(item.quantity)*Number(item.unit_price_rappen)),0);
    const selected = offer.id === new URLSearchParams(window.location.search).get('offer');
    const available = offer.status === 'sent' && offer.valid_until >= new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());
    return `<article class="offer-card ${selected?'is-selected':''}" id="offer-${esc(offer.id)}"><div class="offer-card-head"><div><span class="eyebrow">OFFERTE · ${esc(offer.offer_number)}</span><h3>${esc(offer.title)}</h3><span class="offer-reference">Gültig bis ${date(offer.valid_until)}</span></div><span class="status ${esc(offer.status)}">${esc(status(offer.status))}</span></div><div class="offer-items">${lines.map(item => {
      const match=item.description.match(/^(\d{2})\s+(Pre-Production|Post-Production|Production)\s*[·:]\s*([\s\S]+)$/i);
      return `<div class="offer-item"><div><strong>${esc(match?`${match[1]} — ${match[2]}`:item.description)}</strong>${match?`<p>${esc(match[3])}</p>`:''}<small>${esc(item.quantity)}${match?' Std.':''} × ${money(Number(item.unit_price_rappen)).replace('.–','')}</small></div><strong>${money(Math.round(Number(item.quantity)*Number(item.unit_price_rappen)))}</strong></div>`;
    }).join('')}</div>${discount<0?`<div class="offer-summary"><div><span>Regulärer Preis</span><span>${money(regular)}</span></div><div><span>Sonderrabatt (${Math.round(-discount/regular*100)} %)</span><span class="offer-discount">− ${money(discount)}</span></div></div>`:''}<div class="offer-total"><strong>Gesamtbetrag</strong><strong>${money(offer.total_rappen)}</strong></div>${offer.notes?`<details class="offer-legal-copy"><summary>Projektinformationen</summary><p>${esc(offer.notes)}</p></details>`:''}<details class="offer-legal-copy"><summary>Vertrags-, Nutzungs- und Zahlungsbedingungen</summary><p>${esc(offer.terms)}</p></details><div class="offer-actions">${available?`<button class="primary-button" type="button" data-accept-offer="${esc(offer.id)}">Offerte annehmen</button>`:offer.status==='accepted'?`<span class="offer-accepted">Verbindlich angenommen am ${dateTime(offer.accepted_at)}</span>`:''}</div></article>`;
  }).join('') : empty('Aktuell liegt keine Offerte für dieses Kundenkonto vor.');
}
function mediaType(file) {
  const filename = (file.original_filename || "").toLowerCase();
  if (file.kind === "video" || /\.(mp4|m4v|mov|webm)$/i.test(filename)) return "video";
  if (file.kind === "image" || /\.(jpe?g|png|webp|avif|gif)$/i.test(filename)) return "image";
  return "file";
}
function renderMedia(files) {
  const media = files.filter((file) => mediaType(file) !== "file");
  const favorites = new Set(portalData.selections.map((item) => item.file_id));
  mediaSection.hidden = !media.length;
  mediaNav.hidden = !media.length;
  const groups = new Map();
  for (const file of media) {
    const project = portalData.projects.find((item) => item.id === file.project_id);
    const title = project?.title || "Weitere Medien";
    const groupId = file.project_id || 'unassigned';
    if (!groups.has(groupId)) groups.set(groupId, {title,items:[]});
    groups.get(groupId).items.push(file);
  }
  mediaEl.innerHTML = [...groups].map(([projectId, group]) => `<div class="media-group"><div class="media-group-head"><h3>${esc(group.title)}</h3>${projectId !== 'unassigned' ? `<button type="button" class="gallery-share-trigger" data-gallery-project="${esc(projectId)}">Galerie öffnen & teilen ↗</button>` : ''}</div><div class="media-grid">${group.items.map((file) => `<article class="media-card"><button class="media-open" type="button" data-media-id="${esc(file.id)}"><span class="media-art">${mediaType(file) === "image" || file.preview_blob_path ? `<img data-media-thumbnail="${esc(file.id)}" loading="lazy" alt="${esc(file.title)}"/>${mediaType(file) === "video" ? `<span class="media-play media-play-overlay" aria-hidden="true">▶</span>` : ""}` : `<span class="media-play" aria-hidden="true">▶</span>`}</span><span class="media-info"><strong>${esc(file.title)}</strong><small>${mediaType(file) === "video" ? "Film ansehen" : "Foto ansehen"}</small></span></button>${mediaType(file)==='image'?`<button class="media-favorite ${favorites.has(file.id)?'is-selected':''}" type="button" data-select-file="${esc(file.id)}" aria-pressed="${favorites.has(file.id)}">${favorites.has(file.id)?'♥ Ausgewählt':'♡ Auswählen'}</button>`:''}</article>`).join("")}</div></div>`).join("");
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const image = entry.target;
      observer.unobserve(image);
      const file = media.find((item) => item.id === image.dataset.mediaThumbnail);
      if (file) void mediaUrl(file, "thumbnail").then((url) => { image.onload=()=>{image.dataset.loaded='1';}; if (image.isConnected && portalData.files.includes(file)) image.src = url; image.onerror = () => { if (image.dataset.fallback) return; image.dataset.fallback="1"; void mediaUrl(file, "full").then((original) => { if(image.isConnected) image.src=original; }).catch(() => { image.alt="Vorschau nicht verfügbar"; image.dataset.loaded="1"; }); }; }).catch(() => { image.alt = "Vorschau nicht verfügbar"; image.dataset.loaded="1"; });
    }
  }, { rootMargin:"200px" });
  mediaEl.querySelectorAll("[data-media-thumbnail]").forEach((image) => observer.observe(image));
}
function updateFavoriteControls() {
  const favorites = new Set(portalData.selections.map((item) => item.file_id));
  for (const button of mediaEl.querySelectorAll("[data-select-file]")) {
    const selected = favorites.has(button.dataset.selectFile);
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
    button.textContent = selected ? "♥ Ausgewählt" : "♡ Auswählen";
  }
  const viewer = document.querySelector("#media-favorite");
  const file = activeMedia[activeMediaIndex];
  const selected = Boolean(file && favorites.has(file.id));
  viewer.classList.toggle("is-selected", selected);
  viewer.setAttribute("aria-pressed", String(selected));
  viewer.textContent = selected ? "♥ Ausgewählt" : "♡ Auswählen";
}
async function toggleFavorite(fileId, button) {
  const file = portalData.files.find((item) => item.id === fileId);
  if (!file || mediaType(file) !== "image" || !activeMembership || !portalUserId) return;
  button.disabled = true;
  try {
    const selected = portalData.selections.some((item) => item.file_id === fileId);
    const result = selected
      ? await supabase.from("customer_file_selections").delete().eq("file_id", fileId).eq("user_id", portalUserId)
      : await supabase.from("customer_file_selections").insert({
          file_id: fileId,
          workspace_id: file.workspace_id,
          customer_id: activeMembership.customer_id,
          user_id: portalUserId,
        });
    if (result.error) throw result.error;
    portalData.selections = selected
      ? portalData.selections.filter((item) => item.file_id !== fileId)
      : [...portalData.selections, { file_id: fileId }];
    updateFavoriteControls();
  } catch (error) {
    alert(error.message || "Bildauswahl konnte nicht gespeichert werden.");
  } finally {
    button.disabled = false;
  }
}
function renderFiles(files) {
  const documents = files.filter((file) => mediaType(file) === "file");
  filesEl.innerHTML = documents.length ? documents.map((file) => `<article class="file-row"><div><span class="file-kind">${esc(kind(file.kind))}</span><strong>${esc(file.title)}</strong><small>${esc(file.original_filename)}</small></div>${file.download_enabled ? `<button class="download-button" type="button" data-file-id="${esc(file.id)}">Download</button>` : ""}</article>`).join("") : empty("Noch keine Dokumente freigegeben.");
}
async function mediaUrl(file, variant = "full") {
  const key = `${file.id}:${variant}`;
  const cached = mediaUrls.get(key);
  if (cached && cached.until > Date.now()) return cached.url;
  let url;
  if (file.preview_blob_path && variant === "thumbnail") {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("Bitte melde dich erneut an.");
    const response = await fetch(`https://os.michiastegegne.com/api/hive/portal-file/${encodeURIComponent(file.id)}?thumbnail=1`, { headers: { Authorization:`Bearer ${data.session.access_token}` } });
    if (!response.ok) throw new Error("Cover nicht verfügbar.");
    url = (await response.json()).signedUrl;
  } else if (file.storage_bucket === "vercel-blob") {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw new Error("Bitte melde dich erneut an.");
    const response = await fetch(`https://os.michiastegegne.com/api/hive/portal-file/${encodeURIComponent(file.id)}?preview=1`, { headers: { Authorization: `Bearer ${data.session.access_token}` } });
    if (!response.ok) throw new Error("Medium ist derzeit nicht verfügbar.");
    url = (await response.json()).signedUrl;
  } else {
    const options = variant === "thumbnail" ? { transform:{ width:480, height:360, resize:"cover", quality:58 } } : variant === "display" && mediaType(file) === "image" ? { transform:{ width:1800, quality:78 } } : undefined;
    const { data, error } = await supabase.storage.from(file.storage_bucket).createSignedUrl(file.storage_path, 1800, options);
    if (error || !data) throw new Error("Medium ist derzeit nicht verfügbar.");
    url = data.signedUrl;
  }
  mediaUrls.set(key,{url,until:Date.now()+240000});
  return url;
}
async function showMedia(index) {
  if (index < 0 || index >= activeMedia.length) return;
  const file = activeMedia[index];
  activeMediaIndex = index;
  mediaStage.replaceChildren();
  const project = portalData.projects.find((item) => item.id === file.project_id);
  document.querySelector("#media-dialog-title").textContent = file.title;
  document.querySelector("#media-dialog-project").textContent = project?.title || "DEINE MEDIEN";
  document.querySelector("#media-counter").textContent = mediaType(file) === "image" ? `${index + 1} / ${activeMedia.length}` : file.original_filename;
  document.querySelector("#media-download").hidden = !file.download_enabled;
  document.querySelector("#media-favorite").hidden = mediaType(file) !== "image";
  updateFavoriteControls();
  document.querySelector("#media-prev").hidden = document.querySelector("#media-next").hidden = mediaType(file) !== "image" || activeMedia.length < 2;
  const loadingMessage = document.createElement("p"); loadingMessage.textContent = "Medium wird geladen …";
  mediaStage.append(loadingMessage);
  if (!mediaDialog.open) mediaDialog.showModal();
  try {
    const isVideo = mediaType(file) === "video";
    if (!isVideo && file.preview_blob_path) {
      void mediaUrl(file,"thumbnail").then((quickUrl)=>{
        if (!mediaDialog.open || activeMedia[activeMediaIndex]?.id!==file.id || mediaStage.querySelector('img')) return;
        const quick=document.createElement("img");quick.alt=file.title;quick.src=quickUrl;
        mediaStage.replaceChildren(quick);
      }).catch(()=>{});
    }
    const url = await mediaUrl(file, isVideo ? "full" : "display");
    if (!mediaDialog.open || activeMedia[activeMediaIndex]?.id !== file.id) return;
    const element = document.createElement(isVideo ? "video" : "img");
    if (isVideo) {
      element.controls = true; element.playsInline = true; element.preload = "metadata";
      if(file.preview_blob_path) void mediaUrl(file,"thumbnail").then((poster)=>{if(element.isConnected)element.poster=poster;});
      element.src = url;
      element.onerror = () => { mediaStage.textContent = "Video konnte nicht geladen werden."; };
      mediaStage.replaceChildren(element);
    } else {
      element.alt = file.title;
      element.onload = () => { if(mediaDialog.open && activeMedia[activeMediaIndex]?.id===file.id)mediaStage.replaceChildren(element); };
      element.onerror = () => {
        if(element.dataset.fallback) {if(!file.preview_blob_path)mediaStage.textContent="Foto konnte nicht geladen werden.";return;}
        element.dataset.fallback="1";
        void mediaUrl(file,"full").then((original)=>{element.src=original;}).catch(()=>{if(!file.preview_blob_path)mediaStage.textContent="Foto konnte nicht geladen werden.";});
      };
      element.src = url;
    }
  } catch (error) { mediaStage.textContent = error.message || "Medium konnte nicht geladen werden."; }
}
async function loadCustomerData(membership) {
  const customerId = membership.customer_id;
  const departmentId = membership.department_id;
  const [projects, invoices, files, offers, selections] = await Promise.all([
    supabase.from("projects").select("id,title,description,status,start_date,due_date,lightroom_album_url").eq("customer_id", customerId).eq("department_id", departmentId).order("created_at", { ascending: false }),
    supabase.from("invoices").select("id,invoice_number,due_date,total_rappen,status").eq("customer_id", customerId).eq("department_id", departmentId).order("issue_date", { ascending: false }),
    supabase.from("customer_files").select("id,workspace_id,project_id,title,original_filename,storage_bucket,storage_path,preview_blob_path,kind,download_enabled").eq("customer_id", customerId).eq("department_id", departmentId).order("published_at", { ascending: false }),
    supabase.from("offers").select("id,offer_number,title,valid_until,status,notes,terms,total_rappen,accepted_at,offer_items(id,position,description,quantity,unit_price_rappen)").eq("customer_id", customerId).eq("department_id", departmentId).order("issue_date", { ascending: false }),
    supabase.from('customer_file_selections').select('file_id').eq('customer_id',customerId).eq('user_id',portalUserId),
  ]);
  [projects, invoices, files, offers, selections].forEach((result) => { if (result.error) throw result.error; });
  return { projects: projects.data || [], invoices: invoices.data || [], files: files.data || [], offers: offers.data || [], selections: selections.data || [] };
}
function renderCustomerData(data) {
  portalData = data;
  renderProjects(data.projects);
  renderInvoices(data.invoices);
  renderOffers(data.offers);
  renderFiles(data.files);
  renderMedia(data.files);
  renderNextStep(data.offers, data.invoices, data.files);
  if (reviewCustomer && memberships.length > 1 && activeMembership) reviewCustomer.value = activeMembership.id;
}
function renderCustomerSwitcher() {
  if (!customerSwitcher || !customerSelect) return;
  customerSwitcher.hidden = memberships.length < 2;
  if (memberships.length < 2) return;
  customerSelect.innerHTML = memberships.map((membership, index) => `<option value="${esc(membership.id)}">${esc(membership.department?.name || `Abteilung ${index + 1}`)}</option>`).join("");
}
async function setActiveMembership(membershipId) {
  const membership = memberships.find((item) => item.id === membershipId);
  if (!membership) return;
  if (customerSelect) customerSelect.value = membership.id;
  if (customerLoading) customerLoading.hidden = false;
  if (portal) portal.setAttribute("aria-busy", "true");
  if (customerSelect) customerSelect.disabled = true;
  try {
    const data = await loadCustomerData(membership);
    activeMembership = membership;
    activeCustomerId = membership.customer_id;
    renderCustomerData(data);
  } finally {
    if (customerLoading) customerLoading.hidden = true;
    if (portal) portal.removeAttribute("aria-busy");
    if (customerSelect) customerSelect.disabled = false;
  }
}

async function downloadFile(file) {
  if (file.storage_bucket === 'vercel-blob') {
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) throw new Error('Bitte melde dich erneut an.');
    const response = await fetch(`https://os.michiastegegne.com/api/hive/portal-file/${encodeURIComponent(file.id)}`, {
      headers: { Authorization: `Bearer ${sessionData.session.access_token}` },
    });
    if (!response.ok) throw new Error('Datei ist derzeit nicht verfügbar.');
    const { signedUrl } = await response.json();
    window.location.assign(signedUrl);
    return;
  }
  const { data, error } = await supabase.storage.from(file.storage_bucket).createSignedUrl(file.storage_path, 60, { download: file.original_filename });
  if (error) throw new Error("Datei ist derzeit nicht verfügbar.");
  window.location.assign(data.signedUrl);
}
async function invoicePdf(invoiceId) {
  const { data } = await supabase.auth.getSession();
  const response = await fetch(`${HEAV_ADMIN_CONFIG.supabaseUrl}/functions/v1/invoice-document`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}`, apikey: HEAV_ADMIN_CONFIG.supabaseAnonKey },
    body: JSON.stringify({ invoiceId, action: "download" }),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Rechnung konnte nicht geladen werden.");
  }
  return response.blob();
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function clearInvoicePreview() {
  invoicePreviewFrame.removeAttribute("src");
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  previewUrl = null;
  previewBlob = null;
  previewFilename = "Rechnung.pdf";
  invoicePreviewDownload.disabled = true;
  invoicePreviewLoading.hidden = false;
}
function startInvoicePreview(invoice) {
  clearInvoicePreview();
  invoicePreviewTitle.textContent = invoice.invoice_number;
  invoicePreviewLoading.textContent = "PDF wird geladen …";
  invoicePreviewDialog.showModal();
}
function showInvoicePreview(blob, invoice) {
  previewBlob = blob;
  previewFilename = `${invoice.invoice_number}.pdf`;
  previewUrl = URL.createObjectURL(blob);
  invoicePreviewFrame.src = previewUrl;
  invoicePreviewLoading.hidden = true;
  invoicePreviewDownload.disabled = false;
}
invoicePreviewDialog.addEventListener("close", clearInvoicePreview);
invoicePreviewDownload.addEventListener("click", () => {
  if (previewBlob) downloadBlob(previewBlob, previewFilename);
});

async function loadPortal() {
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
  if (sessionError || !sessionData.session) { window.location.replace(`/login/?next=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}`); return; }
  const userId = sessionData.session.user.id;
  portalUserId = userId;
  const { data: access, error: accessError } = await supabase.from("customer_portal_memberships").select("id,customer_id,department_id,role").eq("user_id", userId).eq("status", "active");
  if (accessError) throw accessError;
  const departmentIds = (access || []).map((membership) => membership.department_id).filter(Boolean);
  const { data: departments, error: departmentError } = await supabase.from("customer_departments").select("id,customer_id,name").in("id", departmentIds);
  if (departmentError) throw departmentError;
  const departmentMap = new Map((departments || []).map((department) => [department.id, department]));
  memberships = (access || []).map((membership) => ({ ...membership, department: departmentMap.get(membership.department_id) })).filter((membership) => membership.department);
  if (!memberships.length) throw new Error("Für dieses Konto ist noch kein Kundenportal freigeschaltet.");
  renderCustomerSwitcher();
  const targetOffer = new URLSearchParams(window.location.search).get("offer");
  let initialMembership = memberships[0];
  if (targetOffer) {
    for (const membership of memberships) {
      const candidate = await loadCustomerData(membership);
      if (candidate.offers.some((offer) => offer.id === targetOffer)) { initialMembership = membership; break; }
    }
  }
  await setActiveMembership(initialMembership.id);
  void supabase.rpc("record_customer_portal_login", { p_customer_id: initialMembership.customer_id, p_department_id: initialMembership.department_id });
  const suppliedName = sessionData.session.user.user_metadata?.full_name;
  if (suppliedName) reviewForm.elements.reviewer_name.value = suppliedName;
  if (memberships.length === 1) reviewCustomer.innerHTML = `<option value="${esc(memberships[0].id)}">${esc(memberships[0].department.name)}</option>`;
  else { reviewCustomerField.hidden = false; reviewCustomer.innerHTML = memberships.map((membership, index) => `<option value="${esc(membership.id)}">${esc(membership.department?.name || `Abteilung ${index + 1}`)}</option>`).join(""); }
  if (customerSelect) customerSelect.addEventListener("change", async () => {
    const previousMembershipId = activeMembership?.id || "";
    try { await setActiveMembership(customerSelect.value); }
    catch (error) { alert(error.message || "Abteilung konnte nicht geladen werden."); customerSelect.value = previousMembershipId; }
  });
  loading.remove(); portal.hidden = false;
  if (targetOffer) document.querySelector(`#offer-${CSS.escape(targetOffer)}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  invoicesEl.addEventListener("click", async (event) => {
    const preview = event.target.closest("[data-invoice-preview]");
    const download = event.target.closest("[data-invoice-download]");
    if (!preview && !download) return;
    const button = preview || download;
    button.disabled = true;
    const invoice = portalData.invoices.find((item) => item.id === button.dataset.invoicePreview || item.id === button.dataset.invoiceDownload);
    if (!invoice) { button.disabled = false; return; }
    if (preview) startInvoicePreview(invoice);
    try {
      const blob = await invoicePdf(invoice.id);
      if (preview) showInvoicePreview(blob, invoice);
      else downloadBlob(blob, `${invoice.invoice_number}.pdf`);
    } catch (error) {
      if (preview && invoicePreviewDialog.open) invoicePreviewDialog.close();
      alert(error.message || "Rechnung konnte nicht geladen werden.");
    } finally { button.disabled = false; }
  });
  mediaEl.addEventListener("click", (event) => {
    const favorite=event.target.closest('[data-select-file]');
    if(favorite){void toggleFavorite(favorite.dataset.selectFile,favorite);return;}
    const gallery = event.target.closest('[data-gallery-project]');
    if(gallery){void openGalleryShare(gallery.dataset.galleryProject);return;}
    const button = event.target.closest("[data-media-id]");
    if (!button) return;
    const file = portalData.files.find((item) => item.id === button.dataset.mediaId);
    if (!file) return;
    activeMedia = portalData.files.filter((item) => item.project_id === file.project_id && mediaType(item) === "image");
    if (mediaType(file) === "video") activeMedia = [file];
    void showMedia(activeMedia.findIndex((item) => item.id === file.id));
  });
  document.querySelector("#media-close").addEventListener("click", () => mediaDialog.close());
  mediaDialog.addEventListener("close", () => { const video = mediaStage.querySelector("video"); if (video) { video.pause(); video.removeAttribute("src"); video.load(); } mediaStage.replaceChildren(); activeMediaIndex = -1; });
  document.querySelector("#media-prev").addEventListener("click", () => void showMedia((activeMediaIndex - 1 + activeMedia.length) % activeMedia.length));
  document.querySelector("#media-next").addEventListener("click", () => void showMedia((activeMediaIndex + 1) % activeMedia.length));
  document.querySelector("#media-download").addEventListener("click", async (event) => { const file = activeMedia[activeMediaIndex]; if (!file) return; event.currentTarget.disabled = true; try { await downloadFile(file); } catch(error) { alert(error.message || "Download fehlgeschlagen."); } finally { event.currentTarget.disabled = false; } });
  document.querySelector('#media-favorite').addEventListener('click',(event)=>{const file=activeMedia[activeMediaIndex];if(file)void toggleFavorite(file.id,event.currentTarget);});
  mediaDialog.addEventListener("keydown", (event) => { if (event.key === "ArrowRight" && activeMedia.length > 1) void showMedia((activeMediaIndex + 1) % activeMedia.length); if (event.key === "ArrowLeft" && activeMedia.length > 1) void showMedia((activeMediaIndex - 1 + activeMedia.length) % activeMedia.length); });
  filesEl.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-file-id]");
    if (!button) return;
    const file = portalData.files.find((item) => item.id === button.dataset.fileId);
    if (!file) return;
    button.disabled = true;
    try { await downloadFile(file); } catch (error) { alert(error.message || "Download fehlgeschlagen."); } finally { button.disabled = false; }
  });
  offersEl.addEventListener("click", (event) => {
    const button = event.target.closest("[data-accept-offer]");
    if (!button) return;
    activeOfferId = button.dataset.acceptOffer;
    offerAcceptDialog.showModal();
    offerAcceptConfirm.focus({ preventScroll: true });
  });
}

offerAcceptConfirm.addEventListener("click", async () => {
  if (!activeOfferId) return;
  offerAcceptConfirm.disabled = true;
  const { error } = await supabase.rpc("accept_customer_offer", { p_offer_id: activeOfferId });
  offerAcceptConfirm.disabled = false;
  if (error) { alert(error.message || "Die Offerte konnte nicht angenommen werden."); return; }
  offerAcceptDialog.close();
  activeOfferId = null;
  await loadPortal();
});

async function galleryRequest(action,projectId,password=''){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session)throw new Error('Bitte melde dich erneut an.');
  const response=await fetch(`${HEAV_ADMIN_CONFIG.supabaseUrl}/functions/v1/gallery-share`,{method:'POST',headers:{'Content-Type':'application/json','apikey':HEAV_ADMIN_CONFIG.supabaseAnonKey,Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({action,projectId,password})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||'Galerie konnte nicht aktualisiert werden.');
  return result;
}
function updateGalleryShare(share){
  galleryShareId=share.shareId||null;
  const link=galleryShareId?`https://os.michiastegegne.com/gallery/${galleryShareId}`:'';
  document.querySelector('#gallery-share-link').value=link;
  document.querySelector('#gallery-share-open').href=link;
  document.querySelector('#gallery-share-actions').hidden=!share.enabled;
  document.querySelector('#gallery-share-state').textContent=share.enabled?'Link aktiv. Das Passwort wird zum Öffnen benötigt.':'Noch kein Galerielink aktiv.';
}
async function openGalleryShare(projectId){
  galleryProjectId=projectId;
  const project=portalData.projects.find(item=>item.id===projectId);
  document.querySelector('#gallery-share-title').textContent=project?.title||'Galerie teilen';
  document.querySelector('#gallery-share-error').textContent='';
  galleryForm.reset();
  updateGalleryShare({shareId:null,enabled:false});
  galleryDialog.showModal();
  try{updateGalleryShare(await galleryRequest('status',projectId));}catch(error){document.querySelector('#gallery-share-error').textContent=error.message;}
}
galleryForm.addEventListener('submit',async event=>{
  event.preventDefault();const password=galleryForm.elements.password.value;
  const submit=galleryForm.querySelector('[type=submit]');submit.disabled=true;
  document.querySelector('#gallery-share-error').textContent='';
  try{updateGalleryShare(await galleryRequest('save',galleryProjectId,password));galleryForm.elements.password.value='';}
  catch(error){document.querySelector('#gallery-share-error').textContent=error.message;}
  finally{submit.disabled=false;}
});
document.querySelector('#gallery-share-copy').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(document.querySelector('#gallery-share-link').value);document.querySelector('#gallery-share-state').textContent='Link kopiert. Teile das Passwort separat.';}
  catch{document.querySelector('#gallery-share-error').textContent='Kopieren nicht möglich. Markiere den Link und kopiere ihn manuell.';}
});
document.querySelector('#gallery-share-disable').addEventListener('click',async()=>{
  if(!galleryProjectId)return;
  try{updateGalleryShare(await galleryRequest('disable',galleryProjectId));}
  catch(error){document.querySelector('#gallery-share-error').textContent=error.message;}
});

reviewForm.addEventListener("submit", async (event) => {
  event.preventDefault(); reviewMessage.textContent = "";
  if (!reviewForm.reportValidity()) return;
  const values = new FormData(reviewForm); const selectedMembership = memberships.find((membership) => membership.id === values.get("customer_id")) || activeMembership; const customerId = selectedMembership?.customer_id || activeCustomerId;
  const button = reviewForm.querySelector("button[type=submit]"); button.disabled = true;
  const { error } = await supabase.from("customer_reviews").insert({ customer_id: customerId, department_id: selectedMembership?.department_id, reviewer_name: values.get("reviewer_name").trim(), body: values.get("body").trim() });
  button.disabled = false;
  if (error) { reviewMessage.textContent = "Die Rezension konnte nicht gesendet werden. Bitte versuche es später erneut."; return; }
  reviewForm.elements.body.value = ""; reviewMessage.classList.add("success"); reviewMessage.textContent = "Danke. Deine Rezension wurde zur Prüfung übermittelt.";
});

document.querySelector("#logout-button").addEventListener("click", async () => { await supabase?.auth.signOut(); window.location.replace("/login/"); });

(async () => {
  try {
    if (!isBackendConfigured()) throw new Error("Das Kundenportal wird gerade eingerichtet.");
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm");
    supabase = createClient(HEAV_ADMIN_CONFIG.supabaseUrl, HEAV_ADMIN_CONFIG.supabaseAnonKey);
    await loadPortal();
  } catch (error) {
    loading.innerHTML = `<strong>HEAV</strong><span>${esc(error.message || "Portal konnte nicht geladen werden.")}</span><a href="/login/" style="color:#d7ff38">Zum Login</a>`;
  }
})();
