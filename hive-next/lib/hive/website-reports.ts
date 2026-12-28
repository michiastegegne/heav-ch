import { JWT } from 'google-auth-library';
import type { Counts, Range, WebsiteReport } from './website';

type Row = {dimensionValues?: {value:string}[]; metricValues?: {value:string}[]};
type Report = {rows?:Row[]};
type Batch = {reports:Report[]};
const dimension = (row:Row, index=0) => row.dimensionValues?.[index]?.value || '';
const metric = (row?:Row, index=0) => Number(row?.metricValues?.[index]?.value) || 0;
const counts = (report:Report): Counts => (report.rows || []).map(r=>({ label:dimension(r), value:metric(r) }));
const fields = (list:string[]) => list.map(name=>({name}));
const api = 'https://analyticsdata.googleapis.com/v1beta/properties/571765036:';
let client: JWT | undefined;
function reader() {
  if (!client) {
    const service = JSON.parse(process.env.HIVE_GA4_READER || '{}');
    if (!service.client_email || !service.private_key) throw Error('GA4 unavailable');
    client = new JWT({email:service.client_email,key:service.private_key,scopes:['https://www.googleapis.com/auth/analytics.readonly']});
  }
  return client;
}
async function request<T>(method:string, data:object) {
  const response = await reader().request<T>({url:api+method,method:'POST',data,timeout:11000,retry:false});
  return response.data;
}
function aggregate(report:Report) {
  const projects = new Map<string, NonNullable<WebsiteReport['projects']>[number]>();
  for (const row of report.rows || []) {
    const slug = dimension(row);
    if (!slug || slug==='(not set)') continue;
    const item = projects.get(slug) ?? {slug,clicks:0,starts:0,completions:0,seconds:0};
    switch (dimension(row,1)) {
      case 'project_click': item.clicks+=metric(row);break;
      case 'video_start': item.starts+=metric(row);break;
      case 'video_complete': item.completions+=metric(row);break;
      case 'video_watch': item.seconds+=metric(row,1);break;
      default:continue;
    }
    projects.set(slug,item);
  }
  return Array.from(projects.values()).sort((a,b)=>(b.starts+b.clicks)-(a.starts+a.clicks));
}
async function realtime() {
  const [totals,events] = await Promise.all([
    request<Report>('runRealtimeReport',{metrics:fields(['activeUsers','screenPageViews'])}),
    request<Report>('runRealtimeReport',{dimensions:fields(['eventName']),metrics:fields(['eventCount'])})
  ]);
  return {users:metric(totals.rows?.[0]),views:metric(totals.rows?.[0],1),events:counts(events)};
}
async function fetchDashboard(days:Range):Promise<WebsiteReport> {
  const query=(dimensions:string[],metrics:string[],sort=false)=>({
    dateRanges:[{startDate:(days-1)+'daysAgo',endDate:'today'}],dimensions:fields(dimensions),metrics:fields(metrics),
    ...(sort?{orderBys:[{metric:{metricName:metrics[0]},desc:true}],limit:'50'}:{})
  });
  const batch=(...requests:object[])=>request<Batch>('batchRunReports',{requests});
  const [core,detail,projects,live]=await Promise.all([
    batch(query([],['totalUsers','sessions','screenPageViews','userEngagementDuration']),
      query(['date'],['totalUsers','screenPageViews']),query(['sessionSourceMedium'],['sessions'],true),
      query(['countryId'],['sessions'],true),query(['deviceCategory'],['sessions'],true)),
    batch(query(['pagePath'],['screenPageViews'],true),query(['eventName'],['eventCount'],true)),
    // Newly registered custom fields can take longer than the standard reports.
    batch(query(['customEvent:project_id','eventName'],['eventCount','customEvent:watch_seconds'])).catch(()=>null),
    realtime().catch(()=>null)
  ]);
  const [summary,daysData,sources,countries,devices] = core.reports;
  const [pages,events] = detail.reports;
  const row=summary.rows?.[0], sessions=metric(row,1);
  return {days,updated:new Date().toISOString(),until:new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(new Date()),
    visitors:metric(row),sessions,views:metric(row,2),seconds:sessions?metric(row,3)/sessions:0,
    daily:(daysData.rows||[]).map(r=>({date:dimension(r),visitors:metric(r),views:metric(r,1)})),
    sources:counts(sources),countries:counts(countries),devices:counts(devices),pages:counts(pages),events:counts(events),
    projects:projects?aggregate(projects.reports[0]):null,realtime:live};
}
// Only the three allowed time ranges can be cached. Check identity and permissions before every read.
const cache = new Map<Range,{until:number; result:Promise<WebsiteReport>}>();
export function readDashboard(days:Range) {
  const hit=cache.get(days);
  if(hit && hit.until>Date.now()) return hit.result;
  const result=fetchDashboard(days).catch(error=>{cache.delete(days);throw error});
  cache.set(days,{until:Date.now()+45000,result});
  return result;
}
