"use client";

import { BriefcaseBusiness, CircleCheck, ChevronRight, FileText, UserPlus, FolderPlus, Upload, ReceiptText, FilePlus2 } from "lucide-react";
import { stageTotal, studioDay, studioFinance, invoiceState } from "@/lib/hive/finance";
import { stateLabel } from "./status-labels";

type Related = { customers?: { company?:string|null; contact_name?:string|null }|null };
type Invoice = Related & {id:string;project_id:string|null;source_offer_id:string|null;invoice_number:string;status:string;due_date:string;total_rappen:number;currency:string;paid_at?:string|null};
type Project = Related & {id:string;title:string;status:string;due_date:string|null;budget_rappen:number};
type Offer = Related & {id:string;project_id:string|null;valid_until:string;title:string;status:string;total_rappen:number};
type Activity = {id:string;summary:string;createdAt:string;source:string};
type Tab = "invoices"|"projects"|"customers"|"offers"|"activity";
type Props = {
 invoices:Invoice[]; projects:Project[]; customerCount:number; offers:Offer[]; currency:string; activity:Activity[]; canViewFinance:boolean;
 day:string; onNavigate:(tab:Tab,status?:string)=>void; onProject:(id:string)=>void; onCreateProject:()=>void;
 onDocument:(kind:'invoice'|'offer',id:string)=>void; onUpload:()=>void; onCreateInvoice:()=>void; onCreateCustomer:()=>void; onCreateOffer:()=>void;
 activityState:'error'|'pending'|'ready';
};
const money=(value:number,currency="CHF")=>new Intl.NumberFormat("de-CH",{style:"currency",currency}).format(value/100);
const name=(item:Related)=>item.customers?.company||item.customers?.contact_name||"Kunde";
const date=(value:string)=>new Intl.DateTimeFormat("de-CH",{day:"2-digit",month:"2-digit",year:"2-digit"}).format(new Date(value+"T12:00:00"));

export default function WorkspaceOverview({
 invoices,projects,customerCount,offers,currency,activity,canViewFinance,day,onNavigate,onProject,
 onCreateProject,onDocument,onUpload,onCreateInvoice,onCreateCustomer,onCreateOffer,activityState,
}:Props) {
 const {open,openRappen,overdueCount,stages,pipelineRappen}=studioFinance(projects,invoices,offers,currency,day);
 const format=(value:number)=>money(value,currency);
 const focus=projects.filter(p=>p.status==='active'||p.status==='planning')
   .sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')).slice(0,4);
 const today=new Date(day+'T12:00:00');
 const monthly=invoices.filter(i=>i.currency===currency && i.status==='paid' && i.paid_at &&
   studioDay(i.paid_at).slice(0,7)===day.slice(0,7) && studioDay(i.paid_at)<=day);
 const revenue=monthly.reduce((n,i)=>n+Number(i.total_rappen),0);
 const activeCount=projects.filter(p=>p.status==='active').length;
 const actions=[
   {label:'Kunde',icon:UserPlus,run:onCreateCustomer},
   {label:'Projekt',icon:FolderPlus,run:onCreateProject},
   ...(canViewFinance?[{label:'Offerte',icon:FilePlus2,run:onCreateOffer},{label:'Rechnung',icon:ReceiptText,run:onCreateInvoice}]:[]),
   {label:'Upload',icon:Upload,run:onUpload},
 ];
 return <div className="hive-reference-dashboard">
   <header className="ref-overview-head"><div>
     <p>{new Intl.DateTimeFormat('de-CH',{weekday:'long',day:'numeric',month:'long'}).format(today)}</p>
     <h1>Übersicht</h1>
   </div></header>
   <section className="studio-metrics" aria-label="Kennzahlen">
     {canViewFinance ? <>
       <button onClick={()=>onNavigate('invoices','month')}><span>Zahlungseingänge</span><strong>{format(revenue)}</strong>
         <small>{today.toLocaleDateString('de-CH',{month:'long',year:'numeric'})}</small></button>
       <button onClick={()=>onNavigate('invoices','open')}><span>Offene Rechnungen</span><strong>{format(openRappen)}</strong>
         <small data-urgent={overdueCount>0}>{overdueCount?overdueCount+' überfällig':open.length+' offen'}</small></button>
     </> : <button onClick={()=>onNavigate('customers')}><span>Kunden</span><strong>{customerCount}</strong></button>}
     <button onClick={()=>onNavigate('projects','active')}><span>Aktive Projekte</span><strong>{activeCount}</strong>
       <small>{projects.filter(p=>p.status==='planning').length} in Planung</small></button>
   </section>
   <section className="studio-shortcuts" aria-label="Schnellaktionen">
     {actions.map(({label,icon:Icon,run})=><button key={label} type="button" disabled={!customerCount&&label!=='Kunde'} onClick={run}><Icon size={18}/>{label}</button>)}
   </section>
   {!customerCount&&<p className="ref-muted">Lege zuerst einen Kunden an, um ein Projekt zu starten.</p>}
   <div className="studio-focus">
     <section className="ref-table-panel"><div className="ref-section-title"><h2>Projektfristen</h2>
       <button className="ref-tertiary" onClick={()=>onNavigate('projects')}>Alle Projekte <ChevronRight size={15}/></button></div>
       {focus.length?focus.map(p=><button key={p.id} className="ref-file-row" onClick={()=>onProject(p.id)}>
         <BriefcaseBusiness size={18}/><span><strong>{p.title}</strong><small>{name(p)}</small></span>
         <small data-urgent={!!p.due_date&&p.due_date<day}>{p.due_date?(p.due_date===day?'Heute':date(p.due_date)):'Ohne Frist'}</small>
       </button>):<p className="ref-muted">Keine laufenden oder geplanten Projekte.</p>}
     </section>
     {canViewFinance&&<section className="ref-table-panel"><div className="ref-section-title"><h2>Offene Rechnungen</h2>
       <button className="ref-tertiary" onClick={()=>onNavigate('invoices','open')}>Alle öffnen <ChevronRight size={15}/></button></div>
       {open.length?open.slice(0,4).map(i=><button className="ref-file-row" key={i.id} onClick={()=>onDocument('invoice',i.id)}>
         <FileText size={18}/><span><strong>{name(i)}</strong><small>{i.invoice_number} · {i.due_date?date(i.due_date):'Ohne Frist'}</small></span>
         <span><strong>{format(i.total_rappen)}</strong><small data-urgent={invoiceState(i,day)==='overdue'}>{stateLabel[invoiceState(i,day)]}</small></span>
       </button>):<p className="ref-muted">Keine offenen Rechnungen in {currency}.</p>}
     </section>}
   </div>
   {canViewFinance&&<section className="ref-table-panel"><div className="ref-section-title"><h2>Umsatz-Pipeline</h2><strong>{format(pipelineRappen)}</strong></div>
     <div className="ref-pipeline-grid">{stages.map(stage=><div key={stage.id}><span>{stage.label}</span><strong>{format(stageTotal(stage.rows))}</strong></div>)}</div>
     <p className="ref-muted">Pausierte Projekte sind vom Gesamtbetrag ausgenommen.</p>
     {stages.flatMap(stage=>stage.rows).map(row=><button className="studio-pipeline-row" key={row.tab+row.id}
       onClick={()=>row.tab==='projects'?onProject(row.id):onDocument(row.tab==='offers'?'offer':'invoice',row.id)}>
       <span><strong>{row.title}</strong><small>{row.detail}</small></span>
       <span className="ref-status" data-state={row.status}>{stateLabel[row.status]||row.status}</span><strong>{format(row.amount)}</strong>
     </button>)}
   </section>}
   <section className="ref-activity"><div className="ref-section-title"><h2>Letzte Aktivitäten</h2>
     <button className="ref-tertiary" onClick={()=>onNavigate('activity')}>Alle ansehen <ChevronRight size={16}/></button></div>
     {activityState!=='ready'?<p className="ref-muted">{activityState==='pending'?'Aktivitäten werden geladen …':'Aktivitäten sind gerade nicht verfügbar.'}</p>:
       activity.length?activity.slice(0,3).map(a=><button className="ref-activity-row" key={a.source+a.id} onClick={()=>onNavigate('activity')}>
         <span className="ref-activity-icon"><CircleCheck size={19}/></span><span><strong>{a.summary}</strong><small>{new Date(a.createdAt).toLocaleDateString('de-CH')}</small></span><ChevronRight size={16}/>
       </button>):<p className="ref-muted">Noch keine Aktivitäten vorhanden.</p>}
   </section>
 </div>;
}
