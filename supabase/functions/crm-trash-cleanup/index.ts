import { createClient } from 'npm:@supabase/supabase-js@2.57.4';

const url=Deno.env.get('SUPABASE_URL')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
const tables={customer:'customers',project:'projects',invoice:'invoices',offer:'offers',file:'customer_files'} as const;
type Kind=keyof typeof tables;
const isKind=(value:unknown):value is Kind=>typeof value==='string'&&value in tables;
const uuid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f-]{36}$/i.test(value);
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});

async function cronAuthorized(key:string){
  if(!key)return false;
  const {data}=await service.from('crm_trash_cron_key').select('key_hash').eq('id',1).maybeSingle();
  if(!data)return false;
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))),b=>b.toString(16).padStart(2,'0')).join('');
  if(hash.length!==data.key_hash.length)return false;
  let diff=0;for(let i=0;i<hash.length;i++)diff|=hash.charCodeAt(i)^data.key_hash.charCodeAt(i);
  return diff===0;
}

Deno.serve(async(request)=>{
  if(request.method!=='POST')return reply({error:'Method not allowed'},405);
  const input=await request.json().catch(()=>null);
  if(!input||typeof input.action!=='string')return reply({error:'Invalid request'},400);
  const scheduled=await cronAuthorized(request.headers.get('x-crm-trash-cron')||'');
  try{
    if(input.action==='list'){
      if(!scheduled)return reply({error:'Unauthorized'},401);
      const cutoff=new Date(Date.now()-90*86400000).toISOString();
      const items=[];
      for(const [kind,table] of Object.entries(tables)){
        const {data,error}=await service.from(table).select('id,workspace_id').lt('deleted_at',cutoff).order('deleted_at').limit(100);
        if(error)throw error;
        for(const row of data||[])items.push({kind,id:row.id,workspaceId:row.workspace_id});
      }
      return reply({items});
    }
    if(!isKind(input.kind)||!uuid(input.id)||!uuid(input.workspaceId)||!['prepare','purge'].includes(input.action))return reply({error:'Invalid record'},400);
    if(!scheduled){
      const token=request.headers.get('Authorization')||'';
      if(!token.startsWith('Bearer '))return reply({error:'Unauthorized'},401);
      const caller=createClient(url,anon,{global:{headers:{Authorization:token}},auth:{persistSession:false}});
      const {data:admin,error}=await caller.rpc('is_workspace_member',{p_workspace_id:input.workspaceId,p_required:'admin'});
      if(error||!admin)return reply({error:'Admin access required'},403);
    }
    const {data:record,error:recordError}=await service.from(tables[input.kind]).select('id,deleted_at').eq('id',input.id).eq('workspace_id',input.workspaceId).not('deleted_at','is',null).maybeSingle();
    if(recordError)throw recordError;
    if(!record)return reply({error:'Record not in trash'},404);
    if(scheduled&&new Date(record.deleted_at).getTime()>Date.now()-90*86400000)return reply({error:'Retention period not over'},409);
    let filesQuery=service.from('customer_files').select('storage_bucket,storage_path,preview_blob_path').eq('workspace_id',input.workspaceId);
    if(input.kind==='customer')filesQuery=filesQuery.eq('customer_id',input.id);
    else if(input.kind==='project')filesQuery=filesQuery.eq('project_id',input.id);
    else if(input.kind==='file')filesQuery=filesQuery.eq('id',input.id);
    else filesQuery=filesQuery.eq('id','00000000-0000-0000-0000-000000000000');
    const {data:files,error:fileError}=await filesQuery;
    if(fileError)throw fileError;
    let invoiceIds:string[]=[];
    if(input.kind==='invoice')invoiceIds=[input.id];
    if(input.kind==='project'){
      const {data,error}=await service.from('invoices').select('id').eq('project_id',input.id).eq('workspace_id',input.workspaceId);
      if(error)throw error;
      invoiceIds=(data||[]).map(x=>x.id);
    }
    if(input.kind==='customer'){
      const {data,error}=await service.from('invoices').select('id').eq('customer_id',input.id).eq('workspace_id',input.workspaceId);
      if(error)throw error;
      invoiceIds=(data||[]).map(x=>x.id);
    }
    let docs:Array<{storage_bucket:string;storage_path:string}>=[];
    if(invoiceIds.length){
      const {data,error}=await service.from('invoice_documents').select('storage_bucket,storage_path').in('invoice_id',invoiceIds);
      if(error)throw error;
      docs=data||[];
    }
    const objects=[...(files||[]).map(x=>({storage_bucket:x.storage_bucket,storage_path:x.storage_path})),...docs];
    const blobPaths=[...objects.filter(x=>x.storage_bucket==='vercel-blob').map(x=>x.storage_path),...(files||[]).map(x=>x.preview_blob_path).filter(Boolean)];
    if(input.action==='prepare')return reply({blobPaths:[...new Set(blobPaths)]});
    const buckets=new Map<string,string[]>();
    for(const object of objects)if(object.storage_bucket!=='vercel-blob')buckets.set(object.storage_bucket,[...(buckets.get(object.storage_bucket)||[]),object.storage_path]);
    for(const [bucket,paths] of buckets){
      for(let offset=0;offset<paths.length;offset+=100){const {error}=await service.storage.from(bucket).remove(paths.slice(offset,offset+100));if(error)throw error;}
    }
    const {error:purgeError}=await service.rpc('crm_purge_deleted',{p_workspace_id:input.workspaceId,p_kind:input.kind,p_id:input.id});
    if(purgeError)throw purgeError;
    return reply({ok:true});
  }catch(error){console.error('CRM trash cleanup failed',error);return reply({error:'Cleanup failed'},500);}
});
