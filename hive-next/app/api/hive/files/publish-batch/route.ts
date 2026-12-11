import { z } from 'zod';
import { assertWorkspaceAllowed, getHiveAccessToken, jsonError, requireHiveDataAccess } from '@/lib/hive/access';

const schema=z.object({workspaceId:z.string().uuid(),fileIds:z.array(z.string().uuid()).min(1).max(100),notifyCustomer:z.boolean().default(true)});
export async function POST(request:Request) {
  try {
    const payload=schema.parse(await request.json());
    if(new Set(payload.fileIds).size!==payload.fileIds.length)return Response.json({error:'Dateien mehrfach ausgewählt.'},{status:400});
    const supabase=await requireHiveDataAccess();
    await assertWorkspaceAllowed(payload.workspaceId,supabase);
    const {data:files,error:readError}=await supabase.from('customer_files')
      .select('id,workspace_id,customer_id,department_id,project_id,published_at')
      .eq('workspace_id',payload.workspaceId).in('id',payload.fileIds).is('deleted_at',null);
    if(readError)throw readError;
    if(!files || files.length!==payload.fileIds.length || files.some((file)=>file.published_at ||
      file.customer_id!==files[0].customer_id || file.department_id!==files[0].department_id || file.project_id!==files[0].project_id)) {
      return Response.json({error:'Nur Entwürfe desselben Kundenprojekts gemeinsam veröffentlichen.'},{status:409});
    }
    const publishedAt=new Date().toISOString();
    const {data:published,error:updateError}=await supabase.from('customer_files')
      .update({published_at:publishedAt}).eq('workspace_id',payload.workspaceId)
      .in('id',payload.fileIds).is('deleted_at',null).is('published_at',null).select('id,published_at');
    if(updateError)throw updateError;
    if(published?.length!==payload.fileIds.length)return Response.json({error:'Ein Teil der Dateien wurde freigegeben. Bitte Liste neu laden.'},{status:409});
    let notification:{emailSent:number;recipients:number;failed:number;error?:string}|undefined;
    if(payload.notifyCustomer) {
      const token=await getHiveAccessToken();
      const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
      const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if(!token || !url || !key || process.env.HIVE_ENABLE_EMAIL_SEND!=='true')notification={emailSent:0,recipients:0,failed:0,error:'E-Mail-Versand ist hier nicht aktiviert.'};
      else {
        try {
          const response=await fetch(`${url}/functions/v1/portal-file-notify`,{
            method:'POST',cache:'no-store',headers:{Authorization:`Bearer ${token}`,apikey:key,'Content-Type':'application/json'},
            body:JSON.stringify({fileIds:payload.fileIds,publishedAt:published[0].published_at}),
          });
          const result=await response.json();
          notification={emailSent:Number(result.emailSent||0),recipients:Number(result.recipients||0),failed:Number(result.failed||0),...(response.ok?{}:{error:result.error||'E-Mail-Versand fehlgeschlagen.'})};
        } catch {notification={emailSent:0,recipients:0,failed:0,error:'E-Mail-Versand fehlgeschlagen.'};}
      }
    }
    return Response.json({published:published?.length||0,notification});
  } catch(error) {return jsonError(error);}
}
