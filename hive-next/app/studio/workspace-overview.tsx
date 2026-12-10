"use client";

import { useState, type FormEvent } from "react";
import { ArrowUp, ArrowUpRight, BriefcaseBusiness, CircleCheck, ChevronRight, Database, CreditCard, FileText, Plus, Search, Users } from "lucide-react";
import { stateLabel } from "./status-labels";

type Related = { customers?: { company?:string|null; contact_name?:string|null }|null };
type Invoice = Related & {id:string;project_id:string|null;source_offer_id:string|null;invoice_number:string;status:string;due_date:string;total_rappen:number;currency:string};
type Project = Related & {id:string;title:string;status:string;due_date:string|null;budget_rappen:number};
type Offer = Related & {id:string;project_id:string|null;title:string;status:string;total_rappen:number};
type PipelineRow = {id:string;title:string;detail:string;amount:number;status:string;tab:'projects'|'offers'|'invoices'};
type Activity = {id:string;summary:string;createdAt:string;source:string};
type Tab = "invoices"|"projects"|"customers"|"offers"|"activity";
type Props = {
 invoices:Invoice[]; projects:Project[]; customerCount:number; offers:Offer[]; currency:string; activity:Activity[]; canViewFinance:boolean;
 onNavigate:(tab:Tab)=>void; onProject:(id:string)=>void; onCreateProject:()=>void;
 onSearch:(query:string)=>void; onCreate:()=>void;
};
const money=(value:number,currency="CHF")=>new Intl.NumberFormat("de-CH",{style:"currency",currency}).format(value/100);
const name=(item:Related)=>item.customers?.company||item.customers?.contact_name||"Kunde";
const date=(value:string)=>new Intl.DateTimeFormat("de-CH",{day:"2-digit",month:"short"}).format(new Date(value+"T12:00:00"));

export default function WorkspaceOverview({invoices,projects,customerCount,offers,currency,activity,canViewFinance,onNavigate,onProject,onCreateProject,onSearch,onCreate}:Props) {
 const [query,setQuery]=useState("");
 const open=invoices.filter(i=>i.status==='sent'||i.status==='overdue');
 const amount=(value:number)=>Math.max(0,Number(value)||0);
 const sameCurrency=invoices.filter(i=>i.currency===currency);
 const billed=sameCurrency.filter(i=>['sent','overdue','paid'].includes(i.status));
 const outstanding=billed.filter(i=>i.status!=='paid').reduce((sum,i)=>sum+amount(i.total_rappen),0);
 const paid=billed.filter(i=>i.status==='paid').reduce((sum,i)=>sum+amount(i.total_rappen),0);
 const validOffers=offers.filter(o=>['draft','sent','accepted'].includes(o.status));
 const projectIds=new Set(projects.map(p=>p.id));
 const linkedProject=(id:string|null)=>Boolean(id&&projectIds.has(id));
 const offerIds=new Set(billed.map(i=>i.source_offer_id).filter(Boolean));
 const stages=[
  {id:'planning',label:'Geplant / in Aussicht',rows:[] as PipelineRow[]},
  {id:'active',label:'In Arbeit / zugesagt',rows:[] as PipelineRow[]},
  {id:'completed',label:'Noch abzurechnen',rows:[] as PipelineRow[]},
  {id:'on_hold',label:'Pausiert',rows:[] as PipelineRow[]},
 ];
 for(const project of projects){
  const relatedOffers=validOffers.filter(o=>o.project_id===project.id);
  const relatedIds=new Set(relatedOffers.map(o=>o.id));
  const projectInvoices=billed.filter(i=>i.project_id===project.id||(!linkedProject(i.project_id)&&i.source_offer_id&&relatedIds.has(i.source_offer_id)));
  const alreadyBilled=projectInvoices.reduce((sum,i)=>sum+amount(i.total_rappen),0);
  const accepted=relatedOffers.filter(o=>o.status==='accepted');
  const offerValue=Math.max(0,...(accepted.length?accepted:relatedOffers).map(o=>amount(o.total_rappen)));
  const expected=Math.max(amount(project.budget_rappen),offerValue);
  const remaining=Math.max(0,expected-alreadyBilled);
  const stage=stages.find(s=>s.id===project.status);
  if(stage&&remaining>0)stage.rows.push({id:project.id,title:project.title,detail:name(project),amount:remaining,status:project.status,tab:'projects'});
 }
 for(const offer of validOffers.filter(o=>!linkedProject(o.project_id)&&!offerIds.has(o.id))){
  if(amount(offer.total_rappen)>0)stages[offer.status==='accepted'?1:0].rows.push({id:offer.id,title:offer.title,detail:name(offer),amount:amount(offer.total_rappen),status:offer.status,tab:'offers'});
 }
 const validOfferIds=new Set(validOffers.map(o=>o.id));
 for(const invoice of sameCurrency.filter(i=>i.status==='draft'&&!linkedProject(i.project_id)&&!(i.source_offer_id&&validOfferIds.has(i.source_offer_id)))){
  if(amount(invoice.total_rappen)>0)stages[2].rows.push({id:invoice.id,title:invoice.invoice_number||'Rechnungsentwurf',detail:name(invoice),amount:amount(invoice.total_rappen),status:invoice.status,tab:'invoices'});
 }
 const stageTotal=(rows:PipelineRow[])=>rows.reduce((sum,row)=>sum+row.amount,0);
 for(const stage of stages)stage.rows.sort((a,b)=>b.amount-a.amount);
 const pipeline=stages.filter(s=>s.id!=='on_hold').reduce((sum,s)=>sum+stageTotal(s.rows),0);
 const paused=stageTotal(stages[3].rows);
 const offerCount=validOffers.filter(o=>o.status!=='accepted').length;
 const format=(value:number)=>money(value,currency);
 const metrics=canViewFinance?[
  {label:'Erwartete Einnahmen',value:format(pipeline+outstanding),note:'Pipeline + offene Rechnungen',tab:'projects' as const},
  {label:'Noch nicht fakturiert',value:format(pipeline),note:'Ohne pausierte Projekte',tab:'projects' as const},
  {label:'Offene Forderungen',value:format(outstanding),note:'Versendet oder überfällig',tab:'invoices' as const},
  {label:'Zahlungseingänge',value:format(paid),note:'Bezahlte Rechnungen · gesamt',tab:'invoices' as const},
 ]:[
  {label:'Kunden',value:String(customerCount),note:'Kontakte im Workspace',tab:'customers' as const},
  {label:'Laufende Projekte',value:String(projects.filter(p=>p.status==='active'||p.status==='planning').length),note:`${projects.length} Projekte insgesamt`,tab:'projects' as const},
 ];
 const focus=projects.filter(p=>p.status==='active'||p.status==='planning').sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')).slice(0,3);
 const shortcuts=[{label:'Kunden ansehen',icon:Users,tab:'customers' as const},{label:'Projekte öffnen',icon:BriefcaseBusiness,tab:'projects' as const},...(canViewFinance?[{label:'Rechnungen',icon:CreditCard,tab:'invoices' as const},{label:'Offerten',icon:FileText,tab:'offers' as const}]:[])];
 function submit(event:FormEvent){event.preventDefault();onSearch(query.trim());}
 return <div className="hive-start-screen">
  <section className="hive-start-intro" aria-label="Dein Workspace">
   <h1>Was steht heute an?</h1>
   <form className="hive-composer" onSubmit={submit} role="search" aria-label="Workspace-Suche">
    <div className="hive-composer-field"><Search size={16} aria-hidden="true"/><input aria-label="Im Workspace suchen" placeholder="Im Workspace suchen …" value={query} onChange={event=>setQuery(event.target.value)} autoComplete="off"/></div>
    <div className="hive-composer-controls">
     <button type="button" aria-label="Schnell erstellen" onClick={onCreate} className="hive-composer-plus"><Plus size={22}/></button>
     <span>Dein Workspace</span>
     <button type="submit" aria-label="Suche öffnen" className="hive-composer-submit"><ArrowUp size={20}/></button>
    </div>
   </form>
   <div className="hive-start-shortcuts">{shortcuts.map(({label,icon:Icon,tab})=><button key={tab} onClick={()=>onNavigate(tab)}><Icon size={16}/>{label}</button>)}</div>
  </section>
  <section className="hive-start-content" aria-label="Workspace im Überblick">
   <div className="hive-start-section-label"><h2><Database size={15} aria-hidden="true"/> Workspace im Überblick</h2><span>{offerCount ? `${offerCount} offene ${offerCount===1?'Offerte':'Offerten'}`:'Alles an einem Ort'}</span></div>
   <div className="crm-metrics" role="group" aria-label="Business-Kennzahlen">{metrics.map(metric=><button key={metric.label} onClick={()=>onNavigate(metric.tab)}><span>{metric.label}</span><strong className="hive-kpi-value">{metric.value}</strong><small>{metric.note}</small></button>)}</div>
   {canViewFinance&&<section aria-label="Umsatz-Pipeline" style={{marginTop:24,marginBottom:24}}>
    <div className="hive-start-section-label"><h2><BriefcaseBusiness size={15} aria-hidden="true"/> Umsatz-Pipeline</h2><span>{format(paused)} pausiert</span></div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%, 210px),1fr))',gap:12,alignItems:'start'}}>
     {stages.map(stage=><section className="hive-start-section" key={stage.id} aria-label={stage.label} style={{minWidth:0}}>
      <header><h3>{stage.label}</h3><span className="hive-status">{stage.rows.length}</span></header>
      <div style={{padding:'4px 12px 12px'}}><strong className="hive-kpi-value" style={{fontSize:22}}>{format(stageTotal(stage.rows))}</strong></div>
      {stage.rows.length?stage.rows.map(row=><button className="hive-start-record" key={row.tab+row.id} onClick={()=>row.tab==='projects'?onProject(row.id):onNavigate(row.tab)} style={{textAlign:'left',display:'flex',alignItems:'center',gap:10,width:'100%'}}>
       <span style={{flex:1,minWidth:0}}><strong style={{whiteSpace:'normal',overflowWrap:'anywhere'}}>{row.title}</strong><small>{row.detail}</small><small className="hive-status" data-state={row.status}>{stateLabel[row.status]||row.status}</small></span>
       <span className="hive-start-amount" style={{whiteSpace:'nowrap'}}>{format(row.amount)}</span>
      </button>):<p className="hive-start-settled">Keine offenen Beträge.</p>}
     </section>)}
    </div>
    <p style={{fontSize:12,opacity:.7,marginTop:10}}>Schätzung der noch nicht fakturierten Projektwerte und offenen Offerten. Bereits versendete oder bezahlte Rechnungen werden abgezogen. Pausierte Projekte zählen nicht zu den erwarteten Einnahmen.{invoices.some(i=>i.currency!==currency)?' Kennzahlen zeigen nur '+currency+'; andere Währungen stehen in der Rechnungsliste.':''}</p>
   </section>}
   <div className="hive-start-sections">
    {!canViewFinance&&<section className="hive-start-section" aria-label="Projekte im Fokus">
     <header><h3><BriefcaseBusiness size={15} aria-hidden="true"/> Projekte im Fokus</h3><button onClick={()=>onNavigate('projects')} aria-label="Alle Projekte"><ArrowUpRight size={17}/></button></header>
     {focus.length?focus.map(p=><button className="hive-start-record" onClick={()=>onProject(p.id)} key={p.id}><span className="hive-start-record-icon"><BriefcaseBusiness size={18}/></span><span><strong>{p.title}</strong><small>{name(p)}{p.due_date?` · ${date(p.due_date)}`:''}</small></span><span className="hive-status" data-state={p.status}>{stateLabel[p.status] || p.status}</span></button>):<div className="hive-start-empty"><p>Dein nächstes Projekt beginnt hier.</p><button onClick={customerCount?onCreateProject:()=>onNavigate('customers')}><Plus size={16}/>{customerCount?'Projekt anlegen':'Ersten Kunden anlegen'}</button></div>}
    </section>}
    {canViewFinance&&<section className="hive-start-section" aria-label="Offene Rechnungen"><header><h3><FileText size={15} aria-hidden="true"/> Offene Rechnungen</h3><button onClick={()=>onNavigate('invoices')} aria-label="Alle Rechnungen"><ArrowUpRight size={17}/></button></header>{open.length?[...open].sort((a,b)=>a.due_date.localeCompare(b.due_date)).slice(0,3).map(i=><button className="hive-start-record" onClick={()=>onNavigate('invoices')} key={i.id}><span className="hive-start-record-icon"><FileText size={18}/></span><span><strong>{name(i)}</strong><small>{i.invoice_number} · {date(i.due_date)}</small></span><span className="hive-start-amount">{money(i.total_rappen,i.currency)}<small className="hive-status" data-state={i.status}>{stateLabel[i.status] || i.status}</small></span></button>):<p className="hive-start-settled"><CircleCheck size={15} aria-hidden="true"/> Alles ausgeglichen.</p>}</section>}
   </div>
   {activity.length>0&&<button className="hive-start-latest" onClick={()=>onNavigate('activity')}><span><span className="hive-activity-dot"/>{activity[0].summary}</span><span>Verlauf <ChevronRight size={14}/></span></button>}
  </section>
 </div>;
}
