import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.57.0';

const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
const noStore={'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'};
const respond=(message:string,status=200)=>new Response(message,{status,headers:noStore});
const hex=(bytes:Uint8Array)=>Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');

Deno.serve(async(request)=>{
  if(request.method!=='GET')return respond('Method not allowed',405);
  const token=request.headers.get('Authorization')?.replace(/^Bearer /i,'')||'';
  if(!/^[a-f0-9]{64}$/i.test(token))return respond('Invalid token',401);
  try{
    const hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))));
    const {data:connection,error:connectionError}=await db.from('lightroom_sync_tokens').select('project_id,workspace_id,revoked_at').eq('token_hash',hash).maybeSingle();
    if(connectionError||!connection||connection.revoked_at)return respond('Connection revoked or invalid',401);
    const {data:project}=await db.from('projects').select('id,customer_id,deleted_at,customers!inner(deleted_at)').eq('id',connection.project_id).eq('workspace_id',connection.workspace_id).is('deleted_at',null).is('customers.deleted_at',null).maybeSingle();
    if(!project)return respond('Project unavailable',404);
    const rows:string[]=[`HEAV-LIGHTROOM-1\t${project.id}`];
    for(let offset=0;;offset+=500){
      const {data:files,error}=await db.from('customer_files').select('id,lightroom_uuid,original_filename').eq('workspace_id',connection.workspace_id).eq('customer_id',project.customer_id).eq('project_id',project.id).is('deleted_at',null).not('published_at','is',null).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order('id').range(offset,offset+499);
      if(error)throw error;
      if(!files?.length)break;
      for(let index=0;index<files.length;index+=100){
        const batch=files.slice(index,index+100);
        const {data:selections,error:selectionError}=await db.from('customer_file_selections').select('file_id').in('file_id',batch.map(file=>file.id));
        if(selectionError)throw selectionError;
        const counts=new Map<string,number>();
        for(const selection of selections||[])counts.set(selection.file_id,(counts.get(selection.file_id)||0)+1);
        for(const file of batch){
          const count=counts.get(file.id)||0;
          if(count)rows.push([file.lightroom_uuid||'',file.original_filename.replace(/[\t\r\n]/g,' '),String(count)].join('\t'));
        }
      }
      if(files.length<500)break;
    }
    return respond(rows.join('\n')+'\n');
  }catch(error){console.error('lightroom-sync',error);return respond('Sync unavailable',503);}
});
