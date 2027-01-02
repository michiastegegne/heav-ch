'use client';

import { useState } from 'react';
import { LayoutDashboard, Users, BriefcaseBusiness, CreditCard, FileText, Activity, PanelLeft } from 'lucide-react';
import WorkspaceOverview from '../studio/workspace-overview';
import ThemeToggle from '../components/theme-toggle';
import '../studio/styles.css';

const projects=[
 {id:'demo-1',title:'Brandfilm',status:'active',due_date:'2027-01-15',budget_rappen:240000,customers:{company:'Beispiel Studio'}},
 {id:'demo-2',title:'Eventfotografie',status:'planning',due_date:'2027-02-12',budget_rappen:120000,customers:{company:'Beispiel Events'}},
 {id:'demo-3',title:'Portraits',status:'completed',due_date:'2026-12-10',budget_rappen:60000,customers:{company:'Beispiel Atelier'}},
];
const currentMonth=new Date().toISOString().slice(0,7);
const invoices=[
 {id:'demo-i1',project_id:null,source_offer_id:null,invoice_number:'DEMO-001',status:'overdue',due_date:'2026-12-01',total_rappen:85000,currency:'CHF',customers:{company:'Beispiel Events'}},
 {id:'demo-i2',project_id:null,source_offer_id:null,invoice_number:'DEMO-002',status:'paid',due_date:'2026-11-30',total_rappen:185000,currency:'CHF',paid_at:currentMonth+'-02T10:00:00Z',customers:{company:'Beispiel Atelier'}},
 {id:'demo-i3',project_id:null,source_offer_id:null,invoice_number:'DEMO-003',status:'paid',due_date:'2026-12-05',total_rappen:240000,currency:'CHF',paid_at:currentMonth+'-05T10:00:00Z',customers:{company:'Beispiel Studio'}},
 {id:'demo-i4',project_id:null,source_offer_id:null,invoice_number:'DEMO-004',status:'paid',due_date:'2026-12-09',total_rappen:420000,currency:'CHF',paid_at:currentMonth+'-09T10:00:00Z',customers:{company:'Beispiel Media'}},
];
const offers=[{id:'demo-o1',valid_until:'2027-02-28',project_id:null,title:'Social Media Produktion',status:'sent',total_rappen:150000,customers:{company:'Beispiel Media'}}];
const activity=[{id:'demo-a1',summary:'Zahlung eingegangen · CHF 2’400',createdAt:'2026-12-10',source:'demo'},{id:'demo-a2',summary:'Rechnung aufgerufen · Beispiel Studio',createdAt:'2026-12-10',source:'demo'},{id:'demo-a3',summary:'Neue Kundenanfrage · Business Portraits',createdAt:'2026-12-09',source:'demo'}];
const nav=[['overview','Übersicht',LayoutDashboard],['customers','Kunden',Users],['projects','Projekte',BriefcaseBusiness],['invoices','Rechnungen',CreditCard],['offers','Offerten',FileText],['activity','Aktivität',Activity]] as const;
type View=typeof nav[number][0];
const money=(n:number)=>new Intl.NumberFormat('de-CH',{style:'currency',currency:'CHF'}).format(n/100);

export default function DesignPreview(){
 const [view,setView]=useState<View>('overview');
 const [collapsed,setCollapsed]=useState(false);
 const [notice,setNotice]=useState('');
 const [search,setSearch]=useState('');
 const [selected,setSelected]=useState('');
 const select=(v:View)=>{setView(v);setSelected('');setSearch('');setNotice('');};
 const project=(id:string)=>{select('projects');setSelected(id);};
 const rows=view==='projects'?projects.map(p=>({id:p.id,title:p.title,detail:p.customers.company,value:money(p.budget_rappen)})):view==='invoices'?invoices.map(p=>({id:p.id,title:p.invoice_number,detail:p.customers.company,value:money(p.total_rappen)})):view==='offers'?offers.map(p=>({id:p.id,title:p.title,detail:p.customers.company,value:money(p.total_rappen)})):view==='customers'?['Beispiel Studio','Beispiel Events','Beispiel Atelier','Beispiel Media'].map((name,i)=>({id:'c'+i,title:name,detail:'Demo-Kontakt',value:''})):activity.map(a=>({id:a.id,title:a.summary,detail:'Demo-Aktivität',value:''}));
 return <div className="hsv hive-system-app hive-flow-app ref-preview-shell" data-view={view} data-sidebar={collapsed?'collapsed':'open'}>
 <header className="hsv-top"><button type="button" aria-label="Navigation umschalten" className="hive-sidebar-toggle" onClick={()=>setCollapsed(!collapsed)}><PanelLeft size={20}/></button><div className="hsv-identity"><span className="hive-header-title">Hive</span><span style={{fontSize:12,color:'var(--ui-muted-foreground)'}}>Design-Preview</span></div><div className="hive-header-actions"><ThemeToggle/><a href="/studio" className="hsv-outline" style={{display:'inline-flex',alignItems:'center',padding:'8px 12px'}}>Anmelden</a></div></header>
 <div className="hsv-layout"><nav className="hsv-nav hive-workspace-sidebar crm-ui" aria-label="Demo-Navigation"><div className="hive-sidebar-head"><button type="button" onClick={()=>select('overview')}><span className="hive-sidebar-mark">h</span><span>hive</span></button></div><div className="hive-sidebar-scroll"><section className="hive-sidebar-group"><h2>Workspace</h2>{nav.map(([id,label,Icon])=><button key={id} className={view===id?'on':''} aria-current={view===id?'page':undefined} onClick={()=>select(id)}><Icon size={18}/><span>{label}</span></button>)}</section></div><div className="hive-sidebar-footer"><div className="hive-sidebar-profile"><span className="hive-profile-avatar">D</span><span><strong>Demo Workspace</strong><small>Nur Beispieldaten</small></span></div></div></nav>
 <main className="hsv-main"><style>{`.ref-preview-dock{display:none}@media(max-width:760px){.ref-preview-shell .ref-preview-dock{display:flex;position:fixed;bottom:0;left:0;right:0;z-index:70;justify-content:space-around;background:var(--ref-bg);border-top:1px solid var(--ref-edge);padding:10px 6px calc(10px + env(safe-area-inset-bottom));gap:2px}.ref-preview-dock button{display:flex;flex-direction:column;align-items:center;gap:5px;background:transparent;border:0;color:var(--ref-muted);min-width:56px;min-height:44px}.ref-preview-dock button[aria-current=page]{color:var(--ref-ink)}.ref-preview-dock small{font-size:11px}}`}</style><p role="note" style={{fontSize:12,color:'var(--ui-muted-foreground)',marginBottom:16}}>Design-Vorschau · Fiktive Daten · Keine Verbindung zu Kundendaten.</p>
 <nav className="ref-preview-dock" aria-label="Mobile Navigation">{nav.filter(([id])=>id!=='offers').map(([id,label,Icon])=><button key={id} onClick={()=>select(id)} aria-current={view===id?'page':undefined}><Icon size={21}/><small>{id==='overview'?'Home':id==='invoices'?'Finanzen':id==='activity'?'Mehr':label}</small></button>)}</nav>
 {notice&&<p role="status" style={{padding:12,border:'1px solid var(--ui-border)',borderRadius:12}}>{notice}</p>}
 {view==='overview'?<WorkspaceOverview invoices={invoices} projects={projects} customerCount={4} offers={offers} currency="CHF" activity={activity} canViewFinance onNavigate={select} onProject={project} onCreateProject={()=>setNotice('Das Erstellen ist in dieser schreibgeschützten Design-Vorschau deaktiviert.')} activityState="ready" day={new Date().toISOString().slice(0,10)} onCreateCustomer={()=>select('customers')} onCreateInvoice={()=>select('invoices')} onCreateOffer={()=>select('offers')} onDocument={(kind,id)=>{select(kind==='offer'?'offers':'invoices');setSelected(id);}} onUpload={()=>setNotice('Uploads sind in der Demo deaktiviert.')}/>:<><div className="hsv-heading"><div><h1>{nav.find(n=>n[0]===view)?.[1]}</h1><p>Beispieldaten zur visuellen Prüfung.</p></div></div><div className="hive-list-tools"><label><input aria-label="Beispiele suchen" placeholder="Suchen …" value={search} onChange={e=>setSearch(e.target.value)}/></label></div><div className="hsv-table">{rows.filter(r=>(!selected||r.id===selected)&&(!search||(r.title+' '+r.detail).toLowerCase().includes(search.toLowerCase()))).map(r=><div key={r.id}><span className="hsv-letter">{r.title[0]}</span><span className="hsv-grow"><strong>{r.title}</strong><small>{r.detail}</small></span><strong>{r.value}</strong></div>)}</div>{selected&&<button className="hsv-outline" onClick={()=>setSelected('')}>Alle Projekte</button>}</>}
 </main></div></div>;
}
