"use client";

import { useState, type FormEvent } from "react";
import { ArrowUpRight, BriefcaseBusiness, CircleCheck, ChevronRight, CreditCard, FileText, Search, UserPlus, FolderPlus, Upload, ReceiptText, Bell } from "lucide-react";
import { stateLabel } from "./status-labels";

type Related = { customers?: { company?:string|null; contact_name?:string|null }|null };
type Invoice = Related & {id:string;project_id:string|null;source_offer_id:string|null;invoice_number:string;status:string;due_date:string;total_rappen:number;currency:string;paid_at?:string|null};
type Project = Related & {id:string;title:string;status:string;due_date:string|null;budget_rappen:number};
type Offer = Related & {id:string;project_id:string|null;title:string;status:string;total_rappen:number};
type PipelineRow = {id:string;title:string;detail:string;amount:number;status:string;tab:'projects'|'offers'|'invoices'};
type Activity = {id:string;summary:string;createdAt:string;source:string};
type Tab = "invoices"|"projects"|"customers"|"offers"|"activity";
type Props = {
 invoices:Invoice[]; projects:Project[]; customerCount:number; offers:Offer[]; currency:string; activity:Activity[]; canViewFinance:boolean;
 onNavigate:(tab:Tab)=>void; onProject:(id:string)=>void; onCreateProject:()=>void;
 onSearch:(query:string)=>void; onCreate:()=>void; onUpload?:()=>void; onCreateInvoice?:()=>void; onCreateCustomer?:()=>void;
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
 const format=(value:number)=>money(value,currency);
 const focus=projects.filter(p=>p.status==='active'||p.status==='planning').sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999')).slice(0,3);
 function submit(event:FormEvent){event.preventDefault();onSearch(query.trim());}
 const today=new Date();
 const monthKey=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
 const current=monthKey(today), previous=monthKey(new Date(today.getFullYear(),today.getMonth()-1,1));
 const paidIn=(key:string)=>billed.filter(i=>i.status==='paid'&&i.paid_at?.slice(0,7)===key);
 const monthly=paidIn(current), last=paidIn(previous).reduce((n,i)=>n+amount(i.total_rappen),0);
 const revenue=monthly.reduce((n,i)=>n+amount(i.total_rappen),0);
 const change=last>0?(revenue-last)/last*100:null;
 const days=Math.max(1,today.getDate());
 const chart=Array.from({length:days+1},(_,day)=>monthly.filter(i=>Number(i.paid_at?.slice(8,10))<=day).reduce((n,i)=>n+amount(i.total_rappen),0));
 const max=Math.max(1,...chart);
 const coords=chart.map((n,i)=>[i/days*600,106-n/max*88]);
 const line=coords.map(([x,y],i)=>(i?'L':'M')+x+' '+y).join(' ');
 const area=line+' L600 120 L0 120 Z';
 const activeCount=projects.filter(p=>p.status==='active').length;
 const shortMoney=(n:number)=>new Intl.NumberFormat('de-CH',{style:'currency',currency,maximumFractionDigits:0}).format(n/100);
 const actions=[...(canViewFinance?[{label:'Rechnung',icon:ReceiptText,run:onCreateInvoice||(()=>onNavigate('invoices'))}]:[]),{label:'Kunde',icon:UserPlus,run:onCreateCustomer||(()=>onNavigate('customers'))},{label:'Projekt',icon:FolderPlus,run:onCreateProject},{label:'Upload',icon:Upload,run:onUpload||onCreate}];
 return <div className="hive-reference-dashboard">
 <header className="ref-overview-head"><div><p>{new Intl.DateTimeFormat('de-CH',{weekday:'long',day:'numeric',month:'long'}).format(today)}</p><h1>Overview</h1></div><button type="button" className="ref-icon-button" aria-label="Aktivität anzeigen" onClick={()=>onNavigate('activity')}><Bell size={23}/></button></header>
 {canViewFinance?<><section className="ref-summary-grid" aria-label="Finanzübersicht">
 <button className="ref-revenue" onClick={()=>onNavigate('invoices')}><span>Umsatz diesen Monat</span><strong>{format(revenue)}</strong><small className={change!==null&&change<0?'ref-negative':'ref-positive'}>{change===null?'Zahlungseingänge im laufenden Monat':(change>=0?'+':'')+change.toLocaleString('de-CH',{maximumFractionDigits:1})+' % zum Vormonat'}</small><svg viewBox="0 0 600 120" preserveAspectRatio="none" role="img" aria-label="Kumulierte Zahlungseingänge im laufenden Monat"><path d={area} fill="currentColor" opacity=".09"/><path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round"/></svg></button>
 <div className="ref-summary-small"><button onClick={()=>onNavigate('invoices')}><span>Offene Rechnungen</span><strong>{shortMoney(outstanding)}</strong></button><button onClick={()=>onNavigate('projects')}><span>Aktive Projekte</span><strong>{activeCount}</strong></button></div>
 </section></>:<div className="ref-summary-small"><button onClick={()=>onNavigate('customers')}><span>Kunden</span><strong>{customerCount}</strong></button><button onClick={()=>onNavigate('projects')}><span>Aktive Projekte</span><strong>{activeCount}</strong></button></div>}
 <div className="ref-dashboard-columns"><section className="ref-quick"><h2>Quick Actions</h2><div className="ref-quick-grid">{actions.map(({label,icon:Icon,run})=><button key={label} type="button" onClick={run}><span><Icon size={23} strokeWidth={1.7}/></span><small>{label}</small></button>)}</div></section>
 <section className="ref-activity"><div className="ref-section-title"><h2>Activity</h2><button className="ref-tertiary" onClick={()=>onNavigate('activity')}>Alle ansehen <ChevronRight size={16}/></button></div>{activity.length?activity.slice(0,3).map(a=><button className="ref-activity-row" key={a.id} onClick={()=>onNavigate('activity')}><span className="ref-activity-icon"><CircleCheck size={19}/></span><span><strong>{a.summary}</strong><small>{new Date(a.createdAt).toLocaleDateString('de-CH')}</small></span><ChevronRight size={16}/></button>):<p className="ref-muted">Noch keine Aktivitäten vorhanden.</p>}</section></div>
 {canViewFinance&&<section className="ref-table-panel"><div className="ref-section-title"><h2>Umsatz-Pipeline</h2><span className="ref-muted">{shortMoney(pipeline)} erwartet</span></div><div className="ref-pipeline-grid">{stages.map(stage=><div key={stage.id}><span>{stage.label}</span><strong>{shortMoney(stageTotal(stage.rows))}</strong><small>{stage.rows.length} Einträge</small></div>)}</div><div className="ref-table-scroll"><table><thead><tr><th>Projekt / Offerte</th><th>Betrag</th><th>Status</th></tr></thead><tbody>{stages.flatMap(stage=>stage.rows).map(row=><tr key={row.tab+row.id}><td><button onClick={()=>row.tab==='projects'?onProject(row.id):onNavigate(row.tab)}>{row.title}<small>{row.detail}</small></button></td><td>{format(row.amount)}</td><td><span className="ref-status" data-state={row.status}>{stateLabel[row.status]||row.status}</span></td></tr>)}</tbody></table></div>{!stages.some(stage=>stage.rows.length)&&<p className="ref-muted">Keine offenen Projektbeträge.</p>}</section>}
 <section className="ref-table-panel"><div className="ref-section-title"><h2>{canViewFinance?'Offene Rechnungen':'Projekte'}</h2><button className="ref-tertiary" onClick={()=>onNavigate(canViewFinance?'invoices':'projects')}>Alle ansehen <ChevronRight size={16}/></button></div>{canViewFinance?(open.length?open.map(i=><button className="ref-file-row" key={i.id} onClick={()=>onNavigate('invoices')}><FileText size={21}/><span><strong>{name(i)}</strong><small>{i.invoice_number} · {date(i.due_date)}</small></span><span>{money(i.total_rappen,i.currency)}<small className="ref-status" data-state={i.status}>{stateLabel[i.status]}</small></span><ChevronRight size={16}/></button>):<p className="ref-muted">Alles ausgeglichen.</p>):focus.map(p=><button key={p.id} className="ref-file-row" onClick={()=>onProject(p.id)}><BriefcaseBusiness size={21}/><span><strong>{p.title}</strong><small>{name(p)}</small></span><ChevronRight size={16}/></button>)}</section>
 <form className="ref-search" onSubmit={submit}><Search size={19}/><input aria-label="Im Workspace suchen" placeholder="Im Workspace suchen …" value={query} onChange={e=>setQuery(e.target.value)}/><button type="submit" aria-label="Suchen"><ArrowUpRight size={19}/></button></form>
 </div>;
}
