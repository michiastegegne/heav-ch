// All civil dates in the studio use Swiss time, including on UTC servers.
const calendar = new Intl.DateTimeFormat('sv-SE', {timeZone:'Europe/Zurich',year:'numeric',month:'2-digit',day:'2-digit'});
export function studioDay(at:Date|string = new Date()) {
  if (typeof at==='string' && /^\d{4}-\d\d-\d\d$/.test(at)) return at;
  const date = new Date(at);
  return Number.isFinite(date.getTime()) ? calendar.format(date) : '';
}
export function addDays(days:number, day=studioDay()) {
  const date=new Date(day+'T12:00:00Z');
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString().slice(0,10);
}
export function invoiceState(invoice:{status:string;due_date:string}, day=studioDay()) {
  return invoice.status==='sent' && invoice.due_date && invoice.due_date<day ? 'overdue' : invoice.status;
}
export function offerState(offer:{status:string;valid_until:string}, day=studioDay()) {
  return offer.status==='sent' && offer.valid_until && offer.valid_until<day ? 'expired' : offer.status;
}
type Related = {customers?:{company?:string|null;contact_name?:string|null}|null};
type Project = Related & {id:string;title:string;status:string;budget_rappen:number};
type Invoice = Related & {id:string;invoice_number:string;status:string;currency:string;total_rappen:number;due_date:string;source_offer_id:string|null;project_id:string|null};
type Offer = Related & {id:string;title:string;status:string;total_rappen:number;valid_until:string;project_id:string|null};
type Row = {id:string;title:string;detail:string;amount:number;status:string;tab:'projects'|'offers'|'invoices'};
const amount=(value:number)=>Math.max(0,Number(value)||0);
const name=(item:Related)=>item.customers?.company||item.customers?.contact_name||'Kunde';
export const stageTotal=(rows:Row[])=>rows.reduce((sum,row)=>sum+row.amount,0);

export function studioFinance(projects:Project[], invoices:Invoice[], offers:Offer[], currency:string, day=studioDay()) {
  const stages = [
    {id:'planning',label:'In Aussicht',rows:[] as Row[]},
    {id:'active',label:'In Arbeit',rows:[] as Row[]},
    {id:'completed',label:'Abzurechnen',rows:[] as Row[]},
    {id:'on_hold',label:'Pausiert',rows:[] as Row[]},
  ];
  const same=invoices.filter(i=>i.currency===currency);
  const billed=same.filter(i=>['sent','overdue','paid'].includes(i.status));
  const open=billed.filter(i=>i.status!=='paid').sort((a,b)=>(a.due_date||'9999').localeCompare(b.due_date||'9999'));
  const sum=(items:Invoice[])=>items.reduce((n,i)=>n+amount(i.total_rappen),0);
  const valid=offers.filter(o=>['accepted','sent','draft'].includes(offerState(o,day)) && (o.status==='accepted'||!o.valid_until||o.valid_until>=day));
  const projectIds=new Set(projects.map(p=>p.id));
  const byOffer=new Map(offers.map(o=>[o.id,o]));
  const linked=(id:string|null)=>Boolean(id&&projectIds.has(id));
  // A quote may have been issued before the project was created. Only infer
  // the project when all linked invoices that specify one agree.
  const inferred=new Map<string,string|null>();
  for(const i of same){
    if(!i.source_offer_id||!i.project_id||!linked(i.project_id)||i.status==='cancelled') continue;
    const prior=inferred.get(i.source_offer_id);
    inferred.set(i.source_offer_id,prior===undefined||prior===i.project_id ? i.project_id : null);
  }
  const quoteProject=(o:Offer)=>o.project_id||inferred.get(o.id);
  const invoiceProject=(i:Invoice)=>{
    const source=i.source_offer_id&&byOffer.get(i.source_offer_id);
    return linked(i.project_id)?i.project_id:source?quoteProject(source):null;
  };
  const draftByProject=new Map<string,number>();
  for(const i of same){
    if(i.status!=='draft') continue;
    const project=invoiceProject(i);
    if(project) draftByProject.set(project,(draftByProject.get(project)||0)+amount(i.total_rappen));
  }
  const billedByProject=new Map<string,number>();
  const billedByOffer=new Map<string,number>();
  for(const i of billed){
    const source=i.source_offer_id;
    const project=invoiceProject(i);
    if(project) billedByProject.set(project,(billedByProject.get(project)||0)+amount(i.total_rappen));
    if(source) billedByOffer.set(source,(billedByOffer.get(source)||0)+amount(i.total_rappen));
  }
  for(const p of projects){
    const related=valid.filter(o=>quoteProject(o)===p.id);
    const accepted=related.filter(o=>o.status==='accepted');
    // Alternatives are not additive. Retain the higher of project budget and selected quote.
    const expected=Math.max(amount(p.budget_rappen),...(accepted.length?accepted:related).map(o=>amount(o.total_rappen)));
    const remaining=Math.max(expected-(billedByProject.get(p.id)||0),draftByProject.get(p.id)||0);
    if(remaining>0) stages.find(s=>s.id===p.status)?.rows.push({id:p.id,title:p.title,detail:name(p),amount:remaining,status:p.status,tab:'projects'});
  }
  for(const o of valid){
    if(linked(quoteProject(o)??null)) continue;
    const remaining=amount(o.total_rappen)-(billedByOffer.get(o.id)||0);
    if(remaining>0) stages[o.status==='accepted'?1:0].rows.push({id:o.id,title:o.title,detail:name(o),amount:remaining,status:o.status,tab:'offers'});
  }
  const validIds=new Set(valid.map(o=>o.id));
  for(const i of same){
    if(i.status!=='draft'||invoiceProject(i)||(i.source_offer_id&&validIds.has(i.source_offer_id))) continue;
    if(amount(i.total_rappen)>0) stages[2].rows.push({id:i.id,title:i.invoice_number||'Rechnungsentwurf',detail:name(i),amount:amount(i.total_rappen),status:i.status,tab:'invoices'});
  }
  for(const stage of stages) stage.rows.sort((a,b)=>b.amount-a.amount);
  return {
    stages,open,openRappen:sum(open),paidRappen:sum(billed.filter(i=>i.status==='paid')),
    overdueCount:open.filter(i=>invoiceState(i,day)==='overdue').length,
    pipelineRappen:stages.filter(s=>s.id!=='on_hold').reduce((n,s)=>n+stageTotal(s.rows),0),
  };
}
