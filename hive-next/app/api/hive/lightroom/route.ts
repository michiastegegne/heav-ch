import { z } from 'zod';
import { assertWorkspaceAllowed, jsonError, requireHiveDataAccess } from '@/lib/hive/access';

const schema=z.object({workspaceId:z.string().uuid(),projectId:z.string().uuid()});

async function scope(workspaceId:string,projectId:string){
  const db=await requireHiveDataAccess();
  await assertWorkspaceAllowed(workspaceId,db);
  const {data:admin,error:adminError}=await db.rpc('is_workspace_member',{p_workspace_id:workspaceId,p_required:'admin'});
  if(adminError || !admin)return null;
  const {data:project,error}=await db.from('projects').select('id').eq('id',projectId).eq('workspace_id',workspaceId).is('deleted_at',null).maybeSingle();
  if(error || !project)return null;
  return db;
}
const hex=(bytes:Uint8Array)=>Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');

export async function POST(request:Request){
  try{
    const {workspaceId,projectId}=schema.parse(await request.json());
    const db=await scope(workspaceId,projectId);
    if(!db)return Response.json({error:'Projekt oder Berechtigung fehlt.'},{status:403});
    const token=hex(crypto.getRandomValues(new Uint8Array(32)));
    const digest=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
    const {error}=await db.from('lightroom_sync_tokens').upsert({workspace_id:workspaceId,project_id:projectId,token_hash:digest,revoked_at:null,created_at:new Date().toISOString()},{onConflict:'project_id'});
    if(error)throw error;
    return Response.json({token,projectId,endpoint:`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/lightroom-sync`},{headers:{'Cache-Control':'no-store'}});
  }catch(error){return jsonError(error);}
}

export async function DELETE(request:Request){
  try{
    const input=schema.parse(await request.json());
    const db=await scope(input.workspaceId,input.projectId);
    if(!db)return Response.json({error:'Projekt oder Berechtigung fehlt.'},{status:403});
    const {error}=await db.from('lightroom_sync_tokens').update({revoked_at:new Date().toISOString()}).eq('project_id',input.projectId).eq('workspace_id',input.workspaceId);
    if(error)throw error;
    return Response.json({ok:true});
  }catch(error){return jsonError(error);}
}

export async function GET(request:Request){
  try{
    const u=new URL(request.url);
    const {workspaceId,projectId}=schema.parse({workspaceId:u.searchParams.get('workspaceId'),projectId:u.searchParams.get('projectId')});
    const db=await scope(workspaceId,projectId);
    if(!db)return Response.json({error:'Projekt oder Berechtigung fehlt.'},{status:403});
    const {data:token,error:tokenError}=await db.from('lightroom_sync_tokens').select('created_at,revoked_at').eq('project_id',projectId).maybeSingle();
    if(tokenError)throw tokenError;
    const all:Array<{id:string;title:string;original_filename:string;lightroom_uuid:string|null}>=[];
    for(let offset=0;;offset+=500){
      const {data,error}=await db.from('customer_files').select('id,title,original_filename,lightroom_uuid').eq('project_id',projectId).eq('workspace_id',workspaceId).is('deleted_at',null).not('published_at','is',null).order('id').range(offset,offset+499);
      if(error)throw error;
      all.push(...(data||[]));
      if(!data||data.length<500)break;
    }
    const counts=new Map<string,number>();
    for(let index=0;index<all.length;index+=100){
      const ids=all.slice(index,index+100).map(file=>file.id);
      const {data,error}=await db.from('customer_file_selections').select('file_id').in('file_id',ids);
      if(error)throw error;
      for(const selection of data||[])counts.set(selection.file_id,(counts.get(selection.file_id)||0)+1);
    }
    const selected=all.map(file=>({...file,selections:counts.get(file.id)||0})).filter(file=>file.selections>0);
    if(u.searchParams.get('format')==='csv'){
      const cell=(value:unknown)=>`"${String(value??'').replaceAll('"','""')}"`;
      const lines=[['Titel','Lightroom-ID','Dateiname in HEAV','Suchbegriff in Lightroom','Auswahlen'].map(cell).join(',')];
      for(const file of selected){
        const original=/^heav-[0-9a-f-]{32,36}--(.+)\.(?:jpe?g|png|webp)$/i.exec(file.original_filename)?.[1]||file.original_filename.replace(/\.[^.]+$/,'');
        lines.push([file.title,file.lightroom_uuid,file.original_filename,original,file.selections].map(cell).join(','));
      }
      return new Response('\uFEFF'+lines.join('\r\n')+'\r\n',{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="heav-auswahl-${projectId.slice(0,8)}.csv"`,'Cache-Control':'private, no-store'}});
    }
    return Response.json({connected:Boolean(token&&!token.revoked_at),files:selected},{headers:{'Cache-Control':'private, no-store'}});
  }catch(error){return jsonError(error);}
}
