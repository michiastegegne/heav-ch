'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { portfolioWorkspace, ranges, type Counts, type Range, type WebsiteSnapshot, type WebsiteReport } from '@/lib/hive/website';
import css from './website.module.css';

const number = new Intl.NumberFormat('de-CH',{maximumFractionDigits:0});
const fmt = (value:number) => number.format(value);
function duration(seconds:number) {
  const n=Math.round(seconds);
  return n>=3600 ? Math.floor(n/3600)+' h '+Math.floor(n%3600/60)+' min'
    : n>=60? Math.floor(n/60)+' min '+n%60+' s' : n+' s';
}
const region = new Intl.DisplayNames(['de-CH'],{type:'region'});
const projects:Record<string,string> = {lawel:'LAWEL',frauenfeld:'Openair Frauenfeld',dope:'Lucky Punch × DOPE',
  'anja-dean':'Anja & Dean',alps:'Swiss Alps',liestal:'Heilsarmee Liestal',cars:'Cars and Coffee'};
const events:Record<string,string> = {project_click:'Projekt geöffnet',start_project:'Start a project',contact_click:'Kontakt geöffnet',
  email_click:'E-Mail angeklickt',generate_lead:'Anfrage bestätigt',video_start:'Film gestartet',video_complete:'Film beendet',
  navigation_click:'Navigation',filter_click:'Filter',outbound_click:'Externe Links',service_click:'Leistung geöffnet',control_click:'Bedienelement'};
const labels:Record<string,string> = {'(not set)':'Unbekannt','(direct) / (none)':'Direkt oder unbekannt',desktop:'Desktop',mobile:'Smartphone',tablet:'Tablet','/':'Startseite','/projects/':'Projekte','/photography/':'Fotografie','/contact/':'Kontakt'};
function displayName(value:string) {
  const slug=value.split('/')[2];
  if(Object.hasOwn(labels,value)) return labels[value];
  return value.startsWith('/projects/') && Object.hasOwn(projects,slug)?projects[slug]:value;
}

function Ranking({title,unit,items,country=false}:{title:string;unit:string;items:Counts;country?:boolean}) {
  const [open,setOpen]=useState(false);
  const max=Math.max(1,...items.map(item=>item.value));
  return <section className={css.rank}>
    <div className={css.row}><h3>{title}</h3><small>{unit}</small></div>
    {items.length===0 && <p className={css.empty}>Noch keine Daten im Zeitraum.</p>}
    {items.slice(0,open?items.length:5).map(({label,value})=><div className={css.entry} key={label}>
      <div className={css.row}><span>{country&&/^[A-Z]{2}$/.test(label)?region.of(label):displayName(label)}</span><b>{fmt(value)}</b></div>
      <div className={css.rail}><i style={{width:value/max*100+'%'}}/></div>
    </div>)}
    {items.length>5&&<button type="button" onClick={()=>setOpen(!open)} aria-expanded={open}>{open?'Weniger anzeigen':'Alle anzeigen ('+items.length+')'}</button>}
  </section>
}
function Trend({report}:{report:WebsiteReport}) {
  const [key,setKey]=useState<'visitors'|'views'>('visitors');
  const [focus,setFocus]=useState<number|null>(null);
  const points=Array.from({length:report.days},(_,i)=>{
    const date=new Date(report.until+'T12:00:00Z');
    date.setUTCDate(date.getUTCDate()+i+1-report.days);
    const iso=date.toISOString().slice(0,10).replaceAll('-','');
    const label=date.toLocaleDateString('de-CH',{day:'numeric',month:'short',timeZone:'UTC'});
    return {label,n:report.daily.find(p=>p.date===iso)?.[key]??0};
  });
  const max=Math.max(1,...points.map(p=>p.n));
  const active=points[focus??points.length-1];
  return <section className={css.chart}>
    <div className={css.row}><div className={css.switcher}>
      <button type="button" aria-pressed={key==='visitors'} onClick={()=>setKey('visitors')}>Besucher</button>
      <button type="button" aria-pressed={key==='views'} onClick={()=>setKey('views')}>Aufrufe</button>
    </div><span>{active.label} · <b>{fmt(active.n)}</b></span></div>
    <div className={css.plot} onPointerLeave={()=>setFocus(null)} onBlur={()=>setFocus(null)}>
      {points.map((p,i)=><button type="button" key={i} aria-label={p.label+', '+fmt(p.n)+(key==='visitors'?' Besucher':' Aufrufe')}
        onFocus={()=>setFocus(i)} onPointerEnter={()=>setFocus(i)} onClick={()=>setFocus(i)} aria-pressed={i===focus}
        onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
          e.preventDefault();const next=e.key==='ArrowRight'?e.currentTarget.nextElementSibling:e.currentTarget.previousElementSibling;
          if(next instanceof HTMLElement)next.focus();
        }}} tabIndex={i===(focus??points.length-1)?0:-1}>
        <i style={{height:Math.max(p.n===0?0:2,100*p.n/max)+'%'}}/>
      </button>)}
      {report.daily.length===0&&<p>Der Tagesbericht wird noch verarbeitet.</p>}
    </div>
    <div className={css.row}>{[0,Math.floor(points.length/2),points.length-1].map(i=><small key={i}>{points[i].label}</small>)}</div>
  </section>
}
function Overview({report:r}:{report:WebsiteReport}) {
  const eventCount=(name:string)=>r.events.find(e=>e.label===name)?.value||0;
  const live=r.realtime;
  const cards=[['Besucher',fmt(r.visitors)],['Aufrufe',fmt(r.views)],['Videostarts',fmt(eventCount('video_start'))],['Anfragen',fmt(eventCount('generate_lead'))]];
  const actions=r.events.filter(e=>Object.hasOwn(events,e.label)).map(e=>({label:events[e.label],value:e.value}));
  return <>
    <div className={css.live}>
      <span><i data-active={!!live?.users}/><strong>{live?fmt(live.users):'–'}</strong> aktiv in den letzten 30 Min.</span>
      <span>{live?fmt(live.views)+' Aufrufe':'Echtzeitdaten fehlen'}</span>
    </div>
    {r.daily.length===0&&<p className={css.info}>Die Tagesberichte sind noch leer. Aktuelle Besuche siehst du oben, sobald Google sie meldet.</p>}
    <div className={css.metrics}>{cards.map(([title,value])=><div key={title}><small>{title}</small><b>{r.daily.length?value:'–'}</b></div>)}</div>
    <Trend report={r}/>
    <div className={css.caption}>{fmt(r.sessions)} Sitzungen · {duration(r.seconds)} aktive Zeit pro Sitzung</div>
    <div className={css.grid}>
      <Ranking title="Herkunft" unit="Sitzungen" items={r.sources}/>
      <Ranking title="Seiten" unit="Aufrufe" items={r.pages}/>
    </div>
    <section className={css.table}>
      <h3>Projekte und Filme</h3>
      {r.projects?.length?<table><thead><tr><th>Projekt</th><th>Klicks</th><th>Starts</th><th>Bis zum Ende</th><th>Abspielzeit</th></tr></thead>
        <tbody>{r.projects.map(p=><tr key={p.slug}>
          <th>{Object.hasOwn(projects,p.slug)?projects[p.slug]:p.slug}</th>
          <td data-label="Klicks">{fmt(p.clicks)}</td>
          <td data-label="Starts">{fmt(p.starts)}</td>
          <td data-label="Bis zum Ende">{fmt(p.completions)}</td>
          <td data-label="Abspielzeit">{duration(p.seconds)}</td>
        </tr>)}</tbody></table>:<p className={css.empty}>{r.projects?'Noch keine Projektklicks oder Videostarts im Zeitraum.':'Projektwerte sind bei Google noch nicht verfügbar.'}</p>}
    </section>
    <div className={css.grid}>
      <Ranking title="Interaktionen" unit="Anzahl" items={actions}/>
      <Ranking title="Länder" country unit="Sitzungen" items={r.countries}/>
      <Ranking title="Geräte" unit="Sitzungen" items={r.devices}/>
      <Ranking title="Letzte 30 Minuten" unit="Ereignisse" items={(live?.events||[]).filter(e=>Object.hasOwn(events,e.label)||e.label==='page_view'||e.label==='scroll_depth')
        .map(e=>({label:events[e.label]||(e.label==='page_view'?'Seitenaufruf':'Scrolltiefe erreicht'),value:e.value}))}/>
    </div>
    <div className={css.foot}>Quelle: Google Analytics 4 · Stand {new Date(r.updated).toLocaleTimeString('de-CH',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Zurich'})} Uhr (Zürich)
      <p>Nur Besuche mit Einwilligung. Tageswerte können verzögert eintreffen. Eine Anfrage zählt erst nach erfolgreichem Versand.</p>
    </div>
  </>
}
function ImportedReport({report:r}:{report:WebsiteSnapshot}){
  const clicks=r.clicks.reduce((sum,entry)=>sum+entry.value,0);
  const cards=[['Besucher',r.visitors],['Sitzungen',r.sessions],['Aufrufe',r.views],['Klicks',clicks]];
  return <>
    <div className={css.metrics}>{cards.map(([title,value])=><div key={title}><small>{title}</small><b>{fmt(Number(value))}</b></div>)}</div>
    <div className={css.grid}>
      <Ranking title="Herkunft" unit="Sitzungen" items={r.sources}/>
      <Ranking title="Seiten" unit="Aufrufe" items={r.pages}/>
      <Ranking title="Klicks" unit="Anzahl" items={r.clicks}/>
      <Ranking title="Ereignisse" unit="Anzahl" items={[
        {label:'Scrollmarken erreicht',value:r.scrolls},{label:'Seitenaufrufe',value:r.views},
        {label:'Klicks',value:clicks},{label:'Weitere Ereignisse',value:r.events-r.scrolls-r.views-clicks}
      ]}/>
    </div>
    <div className={css.foot}>Importierter Bericht aus Google Analytics 4 · {r.period}
      <p>Nur Besuche mit Einwilligung. Ein Besuch kann mehrere Klicks und Scrollmarken enthalten.</p>
    </div>
  </>
}
export default function WebsiteDashboard(){
  const [days,changeDays]=useState<Range>(30);
  const [revision,refresh]=useState(0);
  const [data,setData]=useState<WebsiteReport>();
  const [snapshot,setSnapshot]=useState<WebsiteSnapshot>();
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const controller=new AbortController();
    const {signal}=controller;
    let pending=false;
    async function load(){
      if(pending)return;
      pending=true;setLoading(true);
      try{
        const response=await fetch('/api/hive/website?workspace='+portfolioWorkspace+'&days='+days,{cache:'no-store',signal});
        const report=await response.json();
        if(signal.aborted)return;
        if(response.ok && report.code==='access_pending' && report.snapshot){
          setSnapshot(report.snapshot);setData(undefined);setError('');return;
        }
        if(!response.ok){
          if(response.status===401 || response.status===403){
            setData(undefined);setSnapshot(undefined);
            setError('Bitte melde dich mit dem verknüpften CRM-Konto an.');
          }else if(report.code==='access_pending'){
            setError('Google Analytics hat den Lesezugriff noch nicht freigegeben.');
          }else throw Error();
          return;
        }
        setData(report);setSnapshot(undefined);setError('');
      }catch{if(!signal.aborted)setError('Die Verbindung zu Google Analytics ist unterbrochen.')}
      finally{pending=false;if(!signal.aborted)setLoading(false)}
    }
    void load();
    const timer=setInterval(()=>{if(!document.hidden)void load()},60000);
    return ()=>{controller.abort();clearInterval(timer)};
  },[days,revision]);
  return <div className={css.dashboard}>
    <div className={css.tools}>
      <a href="https://michiastegegne.com/" target="_blank" rel="noreferrer">michiastegegne.com <ArrowUpRight size={15}/></a>
      {snapshot?<span>{snapshot.period}</span>:<div className={css.switcher} aria-label="Zeitraum">{ranges.map(n=>
        <button key={n} type="button" onClick={()=>changeDays(n)} aria-pressed={days===n}>{n} Tage</button>)}</div>}
      <button type="button" disabled={loading} aria-label="Aktualisieren" title="Aktualisieren" onClick={()=>refresh(v=>v+1)}><RefreshCw size={16}/></button>
    </div>
    {snapshot&&<>
      <p role="status" className={css.info}>Gespeicherter Stand · Google hat den automatischen Abruf noch nicht freigegeben. <a href="https://analytics.google.com/analytics/web/#/a366620106p571765036/reports/reportinghub" rel="noreferrer" target="_blank">Google Analytics öffnen</a></p>
      <ImportedReport report={snapshot}/>
    </>}
    {error&&<p className={css.info} role="alert">{error} {data?.days===days?'Du siehst den letzten verfügbaren Stand. ':''}<button onClick={()=>refresh(v=>v+1)}>Erneut versuchen</button> <a href="https://analytics.google.com/analytics/web/#/a366620106p571765036/reports/reportinghub" rel="noreferrer" target="_blank">In Google Analytics öffnen</a></p>}
    {data?.days===days?<Overview report={data} key={days}/>:loading&&!snapshot?<p role="status" className={css.empty}>Website-Statistik wird geladen …</p>:null}
  </div>
}
