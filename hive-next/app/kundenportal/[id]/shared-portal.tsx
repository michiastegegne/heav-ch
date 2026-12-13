'use client';

import {useEffect,useRef,useState} from 'react';
import './shared-portal.css';

type Project={id:string;title:string;status:string;start_date:string|null;due_date:string|null;lightroom_album_url:string|null};
type Invoice={id:string;invoice_number:string;project_id:string|null;status:string;due_date:string;total_rappen:number;hasPdf:boolean};
type Item={description:string;quantity:number;unit_price_rappen:number;position:number};
type OfferLine = { description:string; quantity:number; unit_price_rappen:number; position:number };
function groupOfferItems<T extends OfferLine>(items: T[]) {
  const groups: { name:string; items:{item:T; label:string; amount:number}[]; total:number }[] = [];
  for (const item of [...items].sort((a,b)=>a.position-b.position)) {
    const raw = item.description.trim();
    const match = raw.match(/^(?:\d{2}\s+)?(Pre[- ]Production|Post[- ]Production|Production)\s*[·:–—|]\s*(.+)$/i)
      || raw.match(/^\d{2}\s+([^·]+?)\s*·\s*(.+)$/);
    const name = match ? match[1].trim() : '';
    const label = match ? match[2].trim() : raw;
    const amount = Math.round(Number(item.quantity)*Number(item.unit_price_rappen));
    let group=groups[groups.length-1];
    if (!group || group.name!==name) { group={name,items:[],total:0}; groups.push(group); }
    group.items.push({item,label,amount}); group.total+=amount;
  }
  return groups;
}

type Offer={id:string;offer_number:string;project_id:string|null;title:string;status:string;valid_until:string;accepted_at:string|null;total_rappen:number;notes:string|null;terms:string|null;offer_items:Item[]};
type File={id:string;project_id:string|null;title:string;original_filename:string;kind:string;mime_type:string;download_enabled:boolean};
type Portal={customer:string;department:string;expiresAt:string;projects:Project[];invoices:Invoice[];offers:Offer[];files:File[]};
const money=(value:number)=>new Intl.NumberFormat('de-CH',{style:'currency',currency:'CHF'}).format(value/100);
const date=(value:string|null)=>value?new Intl.DateTimeFormat('de-CH',{dateStyle:'medium'}).format(new Date(`${value.slice(0,10)}T12:00:00`)):'–';
const allowedLightroom=(value:string|null)=>{try{const url=new URL(value||'');return url.protocol==='https:'&&((url.hostname==='lightroom.adobe.com'&&/^\/shares\/[A-Za-z0-9_-]+\/?$/.test(url.pathname))||(url.hostname==='adobe.ly'&&/^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)))?url.href:'';}catch{return '';}};

const offerLabels:Record<string,string>={sent:'Offen',accepted:'Angenommen',expired:'Abgelaufen'};
const projectLabels:Record<string,string>={planning:'In Planung',active:'In Arbeit',completed:'Abgeschlossen',delivered:'Ausgeliefert',on_hold:'Pausiert'};
const canAccept=(offer:Offer)=>offer.status==='sent'&&offer.valid_until>=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date());

async function request<T>(id:string,token:string,body:Record<string,unknown>):Promise<T>{
  const response=await fetch(`/api/customer-portal-share/${encodeURIComponent(id)}`,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,...body})});
  const result=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(result.error||'Portal nicht verfügbar');
  return result as T;
}

function Thumbnail({file,id,token,onOpen}:{file:File;id:string;token:string;onOpen:(file:File)=>void}){
  const ref=useRef<HTMLButtonElement>(null);
  const [url,setUrl]=useState('');
  const [failed,setFailed]=useState(false);
  const isImage=file.kind==='image'||file.kind==='gallery'||file.mime_type?.startsWith('image/');
  useEffect(()=>{
    const element=ref.current;if(!element)return;
    let alive=true;
    const observer=new IntersectionObserver(entries=>{
      if(!entries[0]?.isIntersecting)return;
      observer.disconnect();
      void request<{signedUrl:string}>(id,token,{action:'file',fileId:file.id,variant:'thumbnail'})
        .then(data=>{if(alive)setUrl(data.signedUrl);}).catch(()=>{if(alive)setFailed(true);});
    },{rootMargin:'150px'});
    observer.observe(element);
    return()=>{alive=false;observer.disconnect();};
  },[file.id,id,token]);
  return <button ref={ref} className="share-media-card" type="button" onClick={()=>onOpen(file)}><span className="share-media-art">{url?<img src={url} alt="" loading="lazy"/>:<span>{failed?'Vorschau nicht verfügbar':isImage?'Foto wird geladen …':'▶'}</span>}{!isImage&&<span className="share-media-play">▶</span>}</span><strong>{file.title}</strong><small>{isImage?'Foto ansehen':'Film ansehen'}</small></button>;
}

export default function SharedPortal({id}:{id:string}){
  const [token,setToken]=useState('');
  const [data,setData]=useState<Portal|null>(null);
  const [error,setError]=useState('');
  const [active,setActive]=useState<{file:File;url:string}|null>(null);
  const [busy,setBusy]=useState('');
  const [selectedOffer,setSelectedOffer]=useState<Offer|null>(null);
  const [offerError,setOfferError]=useState('');
  const confirmDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const secret=window.location.hash.slice(1);
    if(!/^[0-9a-f]{64}$/.test(secret)){setError('Dieser Link ist unvollständig. Bitte kopiere den ganzen Link erneut.');return;}
    setToken(secret);
    let alive=true;
    void request<Portal>(id,secret,{action:'open'}).then(result=>{if(alive)setData(result);}).catch(cause=>{if(alive)setError(cause instanceof Error?cause.message:'Link ungültig.');});
    return()=>{alive=false;};
  },[id]);
  async function openFile(file:File,variant:'display'|'download'='display'){
    setBusy(file.id);
    try{
      const result=await request<{signedUrl:string}>(id,token,{action:'file',fileId:file.id,variant});
      if(variant==='download'||!(file.kind==='image'||file.kind==='gallery'||file.kind==='video'||file.mime_type?.startsWith('image/')||file.mime_type?.startsWith('video/')))
        window.location.assign(result.signedUrl);
      else setActive({file,url:result.signedUrl});
    }catch(cause){setError(cause instanceof Error?cause.message:'Datei derzeit nicht verfügbar.');}
    finally{setBusy('');}
  }
  async function invoicePdf(invoice:Invoice){
    setBusy(invoice.id);
    try{const result=await request<{signedUrl:string}>(id,token,{action:'invoice',invoiceId:invoice.id});window.location.assign(result.signedUrl);}
    catch(cause){setError(cause instanceof Error?cause.message:'PDF derzeit nicht verfügbar.');}
    finally{setBusy('');}
  }
  async function downloadOffer(offer:Offer){
    setBusy(offer.id);
    try {
      const response=await fetch(`/api/customer-portal-share/${encodeURIComponent(id)}`,{
        method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token,action:'offer-pdf',offerId:offer.id}),
      });
      if(!response.ok||!response.headers.get('Content-Type')?.includes('application/pdf')){
        throw new Error('Das PDF konnte nicht geladen werden.');
      }
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement('a');
      link.href=url;
      link.download=`Offerte-${offer.offer_number}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),30_000);
    }catch(cause){setError(cause instanceof Error?cause.message:'PDF derzeit nicht verfügbar.');}
    finally{setBusy('');}
  }
  async function acceptOffer(offer:Offer){
    setBusy(offer.id);
    setOfferError('');
    try {
      const {acceptedAt}=await request<{acceptedAt:string}>(id,token,{action:'accept-offer',offerId:offer.id});
      setData(current=>current&&{...current,offers:current.offers.map(item=>item.id===offer.id
        ?{...item,status:'accepted',accepted_at:acceptedAt}:item)});
      confirmDialog.current?.close();
    }catch(cause){setOfferError(cause instanceof Error?cause.message:'Die Offerte konnte nicht angenommen werden.');}
    finally{setBusy('');}
  }
  const nextOffer=data?.offers.find(canAccept);
  const media=data?.files.filter(file=>file.kind==='image'||file.kind==='gallery'||file.kind==='video'||file.mime_type?.startsWith('image/')||file.mime_type?.startsWith('video/'))||[];
  const documents=data?.files.filter(file=>!media.includes(file))||[];
  const isVideo=active?.file.kind==='video'||active?.file.mime_type?.startsWith('video/');
  return <div className="share-portal"><header><strong>HEAV<span className="share-dot">●</span></strong><span>KUNDENPORTAL</span></header>{error&&!data?<main className="share-error"><h1>Portal nicht verfügbar</h1><p>{error}</p></main>:!data?<main className="share-error"><h1>Dein Portal wird geladen …</h1></main>:<div className="share-layout">
    <details className="share-sidebar" open>
      <summary>Portalmenü</summary>
      <nav aria-label="Abschnitte">{[['projekte','Projekte'],['medien','Medien'],['offerten','Offerten'],['rechnungen','Rechnungen'],['dateien','Dateien']].map(([anchor,label])=><button key={anchor} type="button" onClick={()=>document.getElementById(anchor)?.scrollIntoView({behavior:'smooth'})}>{label}</button>)}</nav>
    </details>
    <main>
    <div className="share-hero"><span>DEIN KUNDENBEREICH</span><h1>{data.customer}</h1><p>Projekte, Medien und Dokumente an einem Ort.</p><small>Dieser Link ist bis {date(data.expiresAt)} gültig. Der Link gibt Zugriff auf die Inhalte und die Annahme von Offerten.</small></div>
    {error&&<p className="share-inline-error" role="alert">{error}<button onClick={()=>setError('')} aria-label="Meldung schliessen">×</button></p>}
    {nextOffer&&<div className="share-next-step"><div><small>NÄCHSTER SCHRITT</small><h2>{nextOffer.title}</h2><p>Offerte über {money(nextOffer.total_rappen)} · gültig bis {date(nextOffer.valid_until)}</p></div><button className="share-primary" type="button" onClick={()=>document.getElementById(`offer-${nextOffer.id}`)?.scrollIntoView({behavior:'smooth'})}>Offerte ansehen ↓</button></div>}
    <section id="projekte"><div className="share-section-head"><span>PROJEKTE</span><h2>Aktuelle Arbeit</h2></div>{data.projects.length?<div className="share-projects">{data.projects.map(project=><article key={project.id}><small>{projectLabels[project.status]||project.status}</small><h3>{project.title}</h3>{allowedLightroom(project.lightroom_album_url)&&<a href={allowedLightroom(project.lightroom_album_url)} target="_blank" rel="noopener noreferrer">Lightroom-Galerie öffnen ↗</a>}</article>)}</div>:<p className="share-empty">Noch keine Projekte sichtbar.</p>}</section>
    <section id="medien"><div className="share-section-head"><span>DEINE MEDIEN</span><h2>Filme & Galerien</h2></div>{media.length?<div className="share-media-grid">{media.map(file=><Thumbnail key={file.id} file={file} id={id} token={token} onOpen={item=>void openFile(item)}/>)}</div>:<p className="share-empty">Noch keine Medien veröffentlicht.</p>}</section>
    <section id="offerten"><div className="share-section-head"><span>OFFERTEN</span><h2>Deine Offerten</h2></div>{data.offers.length?data.offers.map(offer=><article className="share-record" id={`offer-${offer.id}`} key={offer.id}><div className="share-record-top"><div><small>{offer.offer_number} · gültig bis {date(offer.valid_until)}</small><h3>{offer.title}</h3></div><span>{offer.status==='sent'&&!canAccept(offer)?'Abgelaufen':offerLabels[offer.status]}</span></div>{offer.notes&&<p>{offer.notes}</p>}{groupOfferItems(offer.offer_items).map((group,index)=><div className="share-offer-group" key={index}>{group.name&&<div className="share-offer-group-head"><strong>{group.name}</strong><strong>{money(group.total)}</strong></div>}{group.items.map(({item,label,amount})=><div className="share-line share-offer-line" key={item.position}><div><span>{label}</span><small>{item.quantity} × {money(item.unit_price_rappen)}</small></div><strong>{money(amount)}</strong></div>)}</div>)}<div className="share-total">Total <strong>{money(offer.total_rappen)}</strong></div>{offer.terms&&<details className="share-terms"><summary>Weitere Informationen und Bedingungen</summary><p>{offer.terms}</p></details>}<div className="share-offer-actions">
      <button type="button" disabled={!!busy} onClick={()=>void downloadOffer(offer)}>PDF herunterladen</button>
      {canAccept(offer)&&<button className="share-primary" type="button" disabled={!!busy} onClick={()=>{setSelectedOffer(offer);setOfferError('');confirmDialog.current?.showModal();}}>Offerte annehmen</button>}
      {offer.status==='accepted'&&<small role="status">Offerte angenommen{offer.accepted_at?` am ${date(offer.accepted_at)}`:''}</small>}
    </div></article>):<p className="share-empty">Keine Offerten freigegeben.</p>}</section>
    <section id="rechnungen"><div className="share-section-head"><span>RECHNUNGEN</span><h2>Abrechnung</h2></div>{data.invoices.length?data.invoices.map(invoice=><article className="share-invoice" key={invoice.id}><div><strong>{invoice.invoice_number}</strong><small>Fällig {date(invoice.due_date)} · {invoice.status}</small></div><strong>{money(invoice.total_rappen)}</strong>{invoice.hasPdf?<button disabled={busy===invoice.id} onClick={()=>void invoicePdf(invoice)}>PDF herunterladen ↗</button>:<small>PDF noch nicht verfügbar</small>}</article>):<p className="share-empty">Keine Rechnungen freigegeben.</p>}</section>
    <section id="dateien"><div className="share-section-head"><span>DOKUMENTE</span><h2>Dateien</h2></div>{documents.length?documents.map(file=><article className="share-invoice" key={file.id}><strong>{file.title}</strong><small>{file.original_filename}</small>{file.download_enabled&&<button disabled={busy===file.id} onClick={()=>void openFile(file,'download')}>Herunterladen ↗</button>}</article>):<p className="share-empty">Noch keine Dokumente veröffentlicht.</p>}</section>
  </main></div>}{active&&<div className="share-viewer" role="dialog" aria-modal="true" aria-label={active.file.title} onClick={()=>setActive(null)}><div className="share-viewer-top"><strong>{active.file.title}</strong><button onClick={()=>setActive(null)} aria-label="Schliessen">×</button></div><div className="share-viewer-stage" onClick={event=>event.stopPropagation()}>{isVideo?<video src={active.url} controls playsInline autoPlay/>:<img src={active.url} alt={active.file.title}/>}</div><div className="share-viewer-bottom">{active.file.download_enabled&&<button onClick={()=>void openFile(active.file,'download')}>Herunterladen ↗</button>}</div></div>}<footer>HEAV · Kundenportal</footer>
    <dialog className="share-confirm" ref={confirmDialog} aria-labelledby="share-confirm-title" onCancel={event=>{if(busy)event.preventDefault();}} onClose={()=>{setSelectedOffer(null);setOfferError('');}}>
      {selectedOffer&&<form onSubmit={event=>{event.preventDefault();void acceptOffer(selectedOffer);}}>
        <h2 id="share-confirm-title">Offerte verbindlich annehmen?</h2>
        <p>{selectedOffer.title} · {money(selectedOffer.total_rappen)}</p>
        {offerError&&<p role="alert">{offerError}</p>}
        <div className="share-offer-actions"><button type="button" autoFocus disabled={!!busy} onClick={()=>confirmDialog.current?.close()}>Abbrechen</button><button className="share-primary" type="submit" disabled={!!busy}>{busy?'Wird bestätigt …':'Verbindlich annehmen'}</button></div>
      </form>}
    </dialog></div>;
}
