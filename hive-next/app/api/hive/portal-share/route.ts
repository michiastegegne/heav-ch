import { z } from 'zod';
import { assertWorkspaceAllowed, jsonError, requireHiveDataAccess } from '@/lib/hive/access';
import { createSessionSupabaseClient } from '@/lib/supabase/session-server';

const schema=z.object({
  action:z.enum(['status','issue','revoke']),
  workspaceId:z.string().uuid(),customerId:z.string().uuid(),departmentId:z.string().uuid(),
});

export async function POST(request:Request){
  try{
    const input=schema.parse(await request.json());
    const db=await requireHiveDataAccess();
    await assertWorkspaceAllowed(input.workspaceId,db);
    const {data:admin,error:roleError}=await db.rpc('is_workspace_member',{p_workspace_id:input.workspaceId,p_required:'admin'});
    if(roleError||!admin)return Response.json({error:'Admin-Zugriff erforderlich.'},{status:403});
    const sessionClient=await createSessionSupabaseClient();
    const {data:{session}}=await sessionClient.auth.getSession();
    if(!session)return Response.json({error:'Bitte melde dich erneut an.'},{status:401});
    const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if(!url||!key)return Response.json({error:'Portal derzeit nicht verfügbar.'},{status:503});
    // A shared portal cannot render invoices in the holder's browser. Persist
    // missing immutable PDFs while an authorized admin is creating its link.
    if(input.action==='issue'){
      const {data:invoices,error:invoiceError}=await db.from('invoices')
        .select('id').eq('workspace_id',input.workspaceId).eq('customer_id',input.customerId)
        .eq('department_id',input.departmentId).is('deleted_at',null)
        .eq('is_legacy',false).eq('number_finalized',true)
        .in('status',['sent','paid','overdue']).limit(100);
      if(invoiceError)throw invoiceError;
      const invoiceIds=(invoices||[]).map(invoice=>invoice.id);
      if(invoiceIds.length){
        const {data:documents,error:documentError}=await db.from('invoice_documents')
          .select('invoice_id').eq('workspace_id',input.workspaceId).in('invoice_id',invoiceIds);
        if(documentError)throw documentError;
        const persisted=new Set((documents||[]).map(document=>document.invoice_id));
        const missing=invoiceIds.filter(id=>!persisted.has(id));
        for(let offset=0;offset<missing.length;offset+=3){
          await Promise.allSettled(missing.slice(offset,offset+3).map(async invoiceId=>{
            const response=await fetch(`${url}/functions/v1/invoice-document`,{
              method:'POST',cache:'no-store',
              headers:{'Content-Type':'application/json',apikey:key,Authorization:`Bearer ${session.access_token}`},
              body:JSON.stringify({invoiceId,action:'download'}),
            });
            if(!response.ok)throw new Error(`PDF für Rechnung ${invoiceId} nicht verfügbar`);
            await response.arrayBuffer();
          }));
        }
      }
    }
    const response=await fetch(`${url}/functions/v1/customer-portal-share`,{
      method:'POST',cache:'no-store',
      headers:{'Content-Type':'application/json',apikey:key,Authorization:`Bearer ${session.access_token}`},
      body:JSON.stringify(input),
    });
    const result=await response.json().catch(()=>({error:'Portal derzeit nicht verfügbar.'}));
    return Response.json(result,{status:response.status,headers:{'Cache-Control':'private, no-store'}});
  }catch(error){return jsonError(error);}
}
