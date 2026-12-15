import { HEAV_ADMIN_CONFIG, isBackendConfigured } from "/admin/config.js";

const loading = document.querySelector("#loading-screen");
const portal = document.querySelector("#portal");
const projectsEl = document.querySelector("#portal-projects");
const offersEl = document.querySelector("#portal-offers");
const invoicesEl = document.querySelector("#portal-invoices");
const filesEl = document.querySelector("#portal-files");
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
const photoDialog = document.querySelector('#client-photo-dialog');
const photoImage = document.querySelector('#client-photo-image');
const photoLoading = document.querySelector('#client-photo-loading');
const photoTitle = document.querySelector('#client-photo-title');
const photoSelect = document.querySelector('#client-photo-select');
let activePhotoId = null;
let supabase;
let previewBlob = null;
let previewFilename = "Rechnung.pdf";
let previewUrl = null;
let memberships = [];
let activeMembership = null;
let activeCustomerId = null;
let portalData = { projects: [], invoices: [], files: [], offers: [], selections: [] };
let activeOfferId = null;
let portalUserId = null;
const thumbnailCache = new Map();

function customerPreferenceKey(userId) {
  return `heav-portal-customer:${userId}`;
}
function rememberedMembershipId(userId) {
  try { return localStorage.getItem(customerPreferenceKey(userId)) || ""; }
  catch { return ""; }
}
function rememberMembership(userId, membershipId) {
  if (!userId || !membershipId) return;
  try { localStorage.setItem(customerPreferenceKey(userId), membershipId); } catch {}
}
function forgetRememberedMembership(userId) {
  if (!userId) return;
  try { localStorage.removeItem(customerPreferenceKey(userId)); } catch {}
}

const esc = (value = "") => String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);
const date = (value) => value ? new Intl.DateTimeFormat("de-CH", { dateStyle: "medium" }).format(new Date(`${value}T12:00:00`)) : "–";
const dateTime = (value) => value ? new Intl.DateTimeFormat("de-CH", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "–";
const chf = (rappen = 0) => new Intl.NumberFormat("de-CH", { style: "currency", currency: "CHF" }).format((Number(rappen) || 0) / 100);
const status = (value) => ({ sent: "Offen", paid: "Bezahlt", overdue: "Überfällig", planning: "Planung", active: "Aktiv", completed: "Abgeschlossen", on_hold: "Pausiert", draft: "Entwurf", accepted: "Angenommen", expired: "Abgelaufen", withdrawn: "Zurückgezogen" })[value] || value;
const kind = (value) => ({ image: "BILD", video: "VIDEO", gallery: "GALERIE", offer: "OFFERTE", document: "DOKUMENT" })[value] || "DATEI";

function empty(message) { return `<p class="empty">${esc(message)}</p>`; }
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
  projectsEl.innerHTML = projects.length ? projects.map((project) => `<article class="project-card"><div><span>${esc(status(project.status))}</span><h3>${esc(project.title)}</h3><p>${esc(project.description || "Details und Delivery-Dateien werden hier bereitgestellt.")}</p></div><div class="project-meta"><span>${date(project.start_date)}</span><span>${project.due_date ? `bis ${date(project.due_date)}` : ""}</span></div></article>`).join("") : empty("Aktuell ist noch kein Projekt zugewiesen. Sobald HEAV ein Projekt freigibt, erscheint es hier.");
}
function renderInvoices(invoices) {
  invoicesEl.innerHTML = invoices.length ? invoices.map((invoice) => `<article class="record"><div><strong>${esc(invoice.invoice_number)}</strong><small>Fällig ${date(invoice.due_date)} · ${chf(invoice.total_rappen)}</small><div class="portal-document-actions"><button class="text-button" type="button" data-invoice-preview="${esc(invoice.id)}">Vorschau</button><button class="text-button" type="button" data-invoice-download="${esc(invoice.id)}">PDF herunterladen</button></div></div><span class="status ${esc(invoice.status)}">${esc(status(invoice.status))}</span></article>`).join("") : empty("Für dieses Kundenkonto sind aktuell keine Rechnungen freigegeben.");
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
function renderFiles(files) {
  const selected = new Set(portalData.selections.map((selection) => selection.file_id));
  const photos=files.filter(file=>file.kind==='image'||file.kind==='gallery');
  const documents=files.filter(file=>file.kind!=='image'&&file.kind!=='gallery');
  const image=(file)=>file.preview_blob_path ? `<button class="file-preview-button" type="button" data-preview-file="${esc(file.id)}" aria-label="${esc(file.title)} ansehen"><img class="file-thumbnail" data-thumbnail-file="${esc(file.id)}" ${thumbnailCache.has(file.id) ? `src="${esc(thumbnailCache.get(file.id))}"` : ''} alt="" loading="lazy"/></button>` : `<button class="file-preview-button file-no-thumbnail" type="button" data-preview-file="${esc(file.id)}">Foto ansehen</button>`;
  filesEl.innerHTML = files.length ? `${photos.length ? `<div class="client-photo-grid">${photos.map(file=>`<article class="client-photo-card">${image(file)}<div class="client-photo-card-body"><strong>${esc(file.title)}</strong><small>${esc(file.original_filename)}</small><div class="file-actions"><button class="favorite-button ${selected.has(file.id) ? 'is-selected' : ''}" type="button" data-select-file="${esc(file.id)}" aria-pressed="${selected.has(file.id)}" aria-label="${selected.has(file.id) ? 'Auswahl entfernen' : 'Bild auswählen'}">${selected.has(file.id) ? '♥ Ausgewählt' : '♡ Auswählen'}</button>${file.download_enabled ? `<button class="download-button" type="button" data-file-id="${esc(file.id)}">Download</button>` : ''}</div></div></article>`).join('')}</div>` : ''}${documents.map(file=>`<article class="file-row"><div><span class="file-kind">${esc(kind(file.kind))}</span><strong>${esc(file.title)}</strong><small>${esc(file.original_filename)}</small></div>${file.download_enabled ? `<button class="download-button" type="button" data-file-id="${esc(file.id)}">Download</button>` : ''}</article>`).join('')}` : empty("Noch keine Dateien freigegeben. Sobald eine Galerie, Offerte oder Delivery bereitsteht, erscheint sie hier.");
  void loadThumbnails();
}
async function loadThumbnails() {
  const images=Array.from(filesEl.querySelectorAll('[data-thumbnail-file]')).filter(image=>!thumbnailCache.has(image.dataset.thumbnailFile));
  if(!images.length)return;
  const {data:{session}}=await supabase.auth.getSession();
  if(!session)return;
  await Promise.all(images.map(async image=>{
    const id=image.dataset.thumbnailFile;
    try{
      const response=await fetch(`https://os.michiastegegne.com/api/hive/portal-file/${encodeURIComponent(id)}?thumbnail=1`,{headers:{Authorization:`Bearer ${session.access_token}`}});
      if(!response.ok)return;
      const {signedUrl}=await response.json();
      thumbnailCache.set(id,signedUrl);
      if(image.isConnected)image.src=signedUrl;
    }catch{ /* Thumbnail is optional. */ }
  }));
}
async function loadCustomerData(membership) {
  const customerId = membership.customer_id;
  const departmentId = membership.department_id;
  const [projects, invoices, files, offers, selections] = await Promise.all([
    supabase.from("projects").select("id,title,description,status,start_date,due_date").eq("customer_id", customerId).eq("department_id", departmentId).order("created_at", { ascending: false }),
    supabase.from("invoices").select("id,invoice_number,due_date,total_rappen,status").eq("customer_id", customerId).eq("department_id", departmentId).order("issue_date", { ascending: false }),
    supabase.from("customer_files").select("id,workspace_id,title,original_filename,storage_bucket,storage_path,preview_blob_path,kind,download_enabled").eq("customer_id", customerId).eq("department_id", departmentId).order("published_at", { ascending: false }),
    supabase.from("offers").select("id,offer_number,title,valid_until,status,notes,terms,total_rappen,accepted_at,offer_items(id,position,description,quantity,unit_price_rappen)").eq("customer_id", customerId).eq("department_id", departmentId).order("issue_date", { ascending: false }),
    supabase.from("customer_file_selections").select("file_id").eq("customer_id", customerId).eq("user_id", portalUserId),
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
    if (portalUserId) rememberMembership(portalUserId, membership.id);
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
async function previewPhoto(file) {
  activePhotoId=file.id;
  photoTitle.textContent=file.title;
  photoImage.removeAttribute('src');
  photoImage.alt=file.title;
  photoLoading.hidden=false;
  photoSelect.dataset.selectFile=file.id;
  updatePhotoSelection();
  photoDialog.showModal();
  try {
    let signedUrl;
    if(file.storage_bucket==='vercel-blob') {
      const {data:{session}}=await supabase.auth.getSession();
      if(!session)throw new Error('Bitte erneut anmelden.');
      const response=await fetch(`https://os.michiastegegne.com/api/hive/portal-file/${encodeURIComponent(file.id)}?preview=1`,{headers:{Authorization:`Bearer ${session.access_token}`}});
      if(!response.ok)throw new Error('Foto nicht verfügbar.');
      ({signedUrl}=await response.json());
    } else {
      const {data,error}=await supabase.storage.from(file.storage_bucket).createSignedUrl(file.storage_path,3600);
      if(error||!data)throw error||new Error('Foto nicht verfügbar.');
      signedUrl=data.signedUrl;
    }
    if(activePhotoId===file.id)photoImage.src=signedUrl;
  } catch(error) {if(activePhotoId===file.id)photoLoading.textContent=error.message||'Foto nicht verfügbar.';}
}
function updatePhotoSelection(){
  const selected=portalData.selections.some(item=>item.file_id===activePhotoId);
  photoSelect.classList.toggle('is-selected',selected);
  photoSelect.setAttribute('aria-pressed',String(selected));
  photoSelect.textContent=selected?'♥ Ausgewählt':'♡ Auswählen';
}
photoImage.addEventListener('load',()=>{photoLoading.hidden=true;});
photoDialog.addEventListener('close',()=>{activePhotoId=null;photoImage.removeAttribute('src');photoLoading.textContent='Foto wird geladen …';});
photoSelect.addEventListener('click',()=>{const button=filesEl.querySelector(`[data-select-file="${CSS.escape(activePhotoId)}"]`);button?.click();});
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
  const rememberedId = rememberedMembershipId(userId);
  const rememberedMembership = memberships.find((membership) => membership.id === rememberedId);
  if (rememberedId && !rememberedMembership) forgetRememberedMembership(userId);

  let initialMembership = rememberedMembership || memberships[0];
  if (targetOffer) {
    for (const membership of memberships) {
      const candidate = await loadCustomerData(membership);
      if (candidate.offers.some((offer) => offer.id === targetOffer)) {
        initialMembership = membership;
        break;
      }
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
  filesEl.addEventListener("click", async (event) => {
    const select = event.target.closest('[data-select-file]');
    if (select) {
      const file = portalData.files.find((item) => item.id === select.dataset.selectFile);
      if (!file || !activeMembership || !portalUserId) return;
      select.disabled = true;
      try {
        const exists = portalData.selections.some((item) => item.file_id === file.id);
        const result = exists
          ? await supabase.from('customer_file_selections').delete().eq('file_id', file.id).eq('user_id', portalUserId)
          : await supabase.from('customer_file_selections').insert({file_id:file.id,customer_id:activeMembership.customer_id,workspace_id:file.workspace_id,user_id:portalUserId});
        if (result.error) throw result.error;
        portalData.selections = exists ? portalData.selections.filter((item) => item.file_id !== file.id) : [...portalData.selections,{file_id:file.id}];
        renderFiles(portalData.files);
        if(activePhotoId===file.id)updatePhotoSelection();
      } catch (error) { select.disabled = false; alert(error.message || 'Auswahl konnte nicht gespeichert werden.'); }
      return;
    }
    const preview=event.target.closest('[data-preview-file]');
    if(preview){const file=portalData.files.find(item=>item.id===preview.dataset.previewFile);if(file)void previewPhoto(file);return;}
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
    const terms = button.closest(".offer-card")?.querySelector(".offer-terms-details .offer-legal-copy")?.textContent || "";
    const dialogTerms = document.querySelector("#offer-accept-terms");
    if (dialogTerms) dialogTerms.textContent = terms;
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

document.querySelector("#logout-button").addEventListener("click", async () => {
  await supabase?.auth.signOut();
  window.location.replace("/login/");
});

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
