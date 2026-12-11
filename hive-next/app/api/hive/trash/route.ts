import { z } from 'zod';
import { del } from '@vercel/blob';
import { assertWorkspaceAllowed, getHiveAccessToken, jsonError, requireHiveDataAccess } from '@/lib/hive/access';

const kind = z.enum(['customer','project','invoice','offer','file']);
const workspace = z.string().uuid();
const action = z.object({workspaceId:workspace,kind,id:z.string().uuid(),action:z.enum(['restore','purge'])});

export async function GET(request:Request) {
  try {
    const workspaceId=workspace.parse(new URL(request.url).searchParams.get('workspace'));
    const db=await requireHiveDataAccess();
    await assertWorkspaceAllowed(workspaceId,db);
    const {data:admin,error:adminError}=await db.rpc('is_workspace_member',{p_workspace_id:workspaceId,p_required:'admin'});
    if(adminError)throw adminError;
    if(!admin)return Response.json({error:'Nur Business-Admins können den Papierkorb öffnen.'},{status:403});
    const [customers,projects,invoices,offers,files]=await Promise.all([
      db.from('customers').select('id,company,contact_name,deleted_at').eq('workspace_id',workspaceId).not('deleted_at','is',null),
      db.from('projects').select('id,title,deleted_at').eq('workspace_id',workspaceId).not('deleted_at','is',null),
      db.from('invoices').select('id,invoice_number,deleted_at').eq('workspace_id',workspaceId).not('deleted_at','is',null),
      db.from('offers').select('id,offer_number,title,deleted_at').eq('workspace_id',workspaceId).not('deleted_at','is',null),
      db.from('customer_files').select('id,title,deleted_at').eq('workspace_id',workspaceId).not('deleted_at','is',null),
    ]);
    for(const result of [customers,projects,invoices,offers,files]) if(result.error) throw result.error;
    const items=[
      ...(customers.data??[]).map(x=>({kind:'customer',id:x.id,label:x.company||x.contact_name||'Kunde',deletedAt:x.deleted_at})),
      ...(projects.data??[]).map(x=>({kind:'project',id:x.id,label:x.title,deletedAt:x.deleted_at})),
      ...(invoices.data??[]).map(x=>({kind:'invoice',id:x.id,label:x.invoice_number,deletedAt:x.deleted_at})),
      ...(offers.data??[]).map(x=>({kind:'offer',id:x.id,label:`${x.offer_number} · ${x.title}`,deletedAt:x.deleted_at})),
      ...(files.data??[]).map(x=>({kind:'file',id:x.id,label:x.title,deletedAt:x.deleted_at})),
    ].sort((a,b)=>new Date(b.deletedAt).getTime()-new Date(a.deletedAt).getTime());
    return Response.json({items},{headers:{'Cache-Control':'private, no-store'}});
  }catch(error){return jsonError(error);}
}

async function cleanup(workspaceId:string,recordKind:z.infer<typeof kind>,id:string) {
  const token=await getHiveAccessToken();
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apikey=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!token||!base||!apikey)throw new Error('Anmeldung für endgültiges Löschen fehlt.');
  const call=async (step:'prepare'|'purge')=>{
    const response=await fetch(`${base}/functions/v1/crm-trash-cleanup`,{
      method:'POST',headers:{Authorization:`Bearer ${token}`,apikey,'Content-Type':'application/json'},
      body:JSON.stringify({action:step,workspaceId,kind:recordKind,id}),cache:'no-store',
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(typeof data.error==='string'?data.error:'Endgültiges Löschen fehlgeschlagen.');
    return data as {blobPaths?:string[]};
  };
  const prepared=await call('prepare');
  if(prepared.blobPaths?.length)await del(prepared.blobPaths);
  await call('purge');
}

export async function POST(request:Request) {
  try{
    const input=action.parse(await request.json());
    const db=await requireHiveDataAccess();
    await assertWorkspaceAllowed(input.workspaceId,db);
    const {data:adminAccess,error:accessError}=await db.rpc('is_workspace_member',{p_workspace_id:input.workspaceId,p_required:'admin'});
    if(accessError)throw accessError;
    if(!adminAccess)return Response.json({error:'Nur Business-Admins können den Papierkorb verwalten.'},{status:403});
    if(input.action==='restore'){
      const {error}=await db.rpc('crm_set_deleted',{p_workspace_id:input.workspaceId,p_kind:input.kind,p_id:input.id,p_restore:true});
      if(error) throw error;
    }else{
      // The RPC checks admin rights and the trash state before deleting; do the same before touching storage.
      const table={customer:'customers',project:'projects',invoice:'invoices',offer:'offers',file:'customer_files'}[input.kind];
      const {data,error}=await db.from(table).select('id').eq('workspace_id',input.workspaceId).eq('id',input.id).not('deleted_at','is',null).maybeSingle();
      if(error) throw error;
      if(!data) return Response.json({error:'Eintrag ist nicht im Papierkorb.'},{status:409});
      const {data:admin,error:adminError}=await db.rpc('is_workspace_member',{p_workspace_id:input.workspaceId,p_required:'admin'});
      if(adminError) throw adminError;
      if(!admin) return Response.json({error:'Nur Business-Admins können endgültig löschen.'},{status:403});
      await cleanup(input.workspaceId,input.kind,input.id);
    }
    return Response.json({ok:true});
  }catch(error){return jsonError(error);}
}
