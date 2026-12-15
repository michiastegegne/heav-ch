import { offerPdf } from './offer-pdf.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const service = createClient(supabaseUrl, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth:{persistSession:false} });
const uuid = (value:unknown):value is string => typeof value==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const secret = (value:unknown):value is string => typeof value==='string' && /^[0-9a-f]{64}$/.test(value);
const hex = (bytes:Uint8Array) => Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
async function digest(value:string) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))); }
const reply = (value:unknown,status=200) => Response.json(value,{status,headers:{'Cache-Control':'no-store'}});

async function adminScope(req:Request,input:Record<string,unknown>) {
  if(!uuid(input.workspaceId)||!uuid(input.customerId)||!uuid(input.departmentId))return null;
  const token=req.headers.get('Authorization')?.replace(/^Bearer\s+/i,'');
  if(!token)return null;
  const auth=createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false}});
  const {data:{user},error}=await auth.auth.getUser(token);
  if(error||!user)return null;
  const {data:allowed,error:roleError}=await auth.rpc('is_workspace_member',{p_workspace_id:input.workspaceId,p_required:'admin'});
  if(roleError||!allowed)return null;
  const {data:customer}=await service.from('customers').select('id').eq('id',input.customerId).eq('workspace_id',input.workspaceId).is('deleted_at',null).maybeSingle();
  const {data:department}=await service.from('customer_departments').select('id').eq('id',input.departmentId).eq('customer_id',input.customerId).eq('workspace_id',input.workspaceId).eq('active',true).maybeSingle();
  return customer&&department ? {workspaceId:input.workspaceId,customerId:input.customerId,departmentId:input.departmentId} : null;
}

async function openScope(input:Record<string,unknown>) {
  if(!uuid(input.shareId)||!secret(input.token))return null;
  const tokenHash=await digest(input.token);
  const {data:share}=await service.from('customer_portal_shares').select('*').eq('id',input.shareId).eq('token_hash',tokenHash).eq('enabled',true).gt('expires_at',new Date().toISOString()).maybeSingle();
  if(!share)return null;
  const {data:customer}=await service.from('customers').select('id,company,contact_name,deleted_at').eq('id',share.customer_id).eq('workspace_id',share.workspace_id).is('deleted_at',null).maybeSingle();
  const {data:department}=await service.from('customer_departments').select('id,name').eq('id',share.department_id).eq('customer_id',share.customer_id).eq('active',true).maybeSingle();
  const {data:workspace}=await service.from('workspaces').select('status').eq('id',share.workspace_id).eq('status','active').maybeSingle();
  return customer&&department&&workspace ? {share,customer,department} : null;
}

Deno.serve(async(req)=>{
  if(req.method!=='POST')return reply({error:'Methode nicht erlaubt'},405);
  if(Number(req.headers.get('content-length')||0)>4096)return reply({error:'Ungültige Eingabe'},413);
  const input=await req.json().catch(()=>null);
  if(!input||typeof input!=='object')return reply({error:'Ungültige Eingabe'},400);
  try {
    if(['status','issue','revoke'].includes(input.action)){
      const scope=await adminScope(req,input);
      if(!scope)return reply({error:'Kein Zugriff auf diesen Kunden'},403);
      const filter=service.from('customer_portal_shares').select('id,enabled,expires_at,created_at').eq('customer_id',scope.customerId).eq('department_id',scope.departmentId);
      const {data:existing,error:lookupError}=await filter.maybeSingle();
      if(lookupError)throw lookupError;
      if(input.action==='status')return reply({share:existing});
      if(input.action==='revoke'){
        if(existing){const {error}=await service.from('customer_portal_shares').update({enabled:false,updated_at:new Date().toISOString()}).eq('id',existing.id);if(error)throw error;}
        return reply({share:existing?{...existing,enabled:false}:null});
      }
      const token=hex(crypto.getRandomValues(new Uint8Array(32)));
      const expiresAt=new Date(Date.now()+90*24*60*60_000).toISOString();
      const {data:share,error}=await service.from('customer_portal_shares').upsert({
        workspace_id:scope.workspaceId,customer_id:scope.customerId,department_id:scope.departmentId,
        token_hash:await digest(token),enabled:true,expires_at:expiresAt,updated_at:new Date().toISOString(),
      },{onConflict:'customer_id,department_id'}).select('id,enabled,expires_at,created_at').single();
      if(error)throw error;
      return reply({share,token});
    }
    if(!['open','file','invoice','offer-pdf','accept-offer'].includes(input.action))return reply({error:'Aktion unbekannt'},400);
    const scope=await openScope(input);
    if(!scope)return reply({error:'Link ungültig oder abgelaufen'},404);
    const {share,customer,department}=scope;
    if(input.action==='open'){
      const [projects,invoices,offers,files]=await Promise.all([
        service.from('projects').select('id,title,status,start_date,due_date,lightroom_album_url').eq('workspace_id',share.workspace_id).eq('customer_id',share.customer_id).eq('department_id',share.department_id).is('deleted_at',null).order('created_at',{ascending:false}),
        service.from('invoices').select('id,invoice_number,project_id,status,due_date,total_rappen').eq('workspace_id',share.workspace_id).eq('customer_id',share.customer_id).eq('department_id',share.department_id).is('deleted_at',null).in('status',['sent','paid','overdue']).order('issue_date',{ascending:false}),
        service.from('offers').select('id,offer_number,project_id,title,status,valid_until,accepted_at,total_rappen,notes,terms,offer_items(description,quantity,unit_price_rappen,position)').eq('workspace_id',share.workspace_id).eq('customer_id',share.customer_id).eq('department_id',share.department_id).is('deleted_at',null).in('status',['sent','accepted','expired']).order('issue_date',{ascending:false}),
        service.from('customer_files').select('id,project_id,title,original_filename,kind,mime_type,download_enabled').eq('workspace_id',share.workspace_id).eq('customer_id',share.customer_id).eq('department_id',share.department_id).is('deleted_at',null).not('published_at','is',null).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order('published_at',{ascending:false}),
      ]);
      for(const result of [projects,invoices,offers,files])if(result.error)throw result.error;
      const visibleProjects=new Set((projects.data||[]).map((item)=>item.id));
      const visibleInvoices=(invoices.data||[]).filter((item)=>!item.project_id||visibleProjects.has(item.project_id));
      const visibleOffers=(offers.data||[]).filter((item)=>!item.project_id||visibleProjects.has(item.project_id));
      const visibleFiles=(files.data||[]).filter((item)=>!item.project_id||visibleProjects.has(item.project_id));
      const invoiceIds=visibleInvoices.map((item)=>item.id);
      const documents=invoiceIds.length?await service.from('invoice_documents').select('invoice_id').eq('workspace_id',share.workspace_id).in('invoice_id',invoiceIds):{data:[],error:null};
      if(documents.error)throw documents.error;
      const hasDocument=new Set((documents.data||[]).map((item)=>item.invoice_id));
      return reply({customer:customer.company||customer.contact_name,department:department.name,expiresAt:share.expires_at,
        projects:projects.data||[],invoices:visibleInvoices.map(item=>({...item,hasPdf:hasDocument.has(item.id)})),
        offers:visibleOffers,files:visibleFiles});
    }
    if(input.action==='accept-offer'){
      if(!uuid(input.offerId))return reply({error:'Offerte nicht gefunden'},404);
      const {data:acceptedAt,error}=await service.rpc('accept_shared_customer_offer',{
        p_share_id:share.id,p_token_hash:share.token_hash,p_offer_id:input.offerId,
      });
      if(error)throw error;
      if(!acceptedAt)return reply({error:'Diese Offerte kann nicht mehr angenommen werden.'},409);
      return reply({acceptedAt});
    }
    if(input.action==='offer-pdf'){
      if(!uuid(input.offerId))return reply({error:'Offerte nicht gefunden'},404);
      const {data:offer,error}=await service.from('offers')
        .select('offer_number,title,project_id,issue_date,valid_until,subtotal_rappen,tax_rappen,total_rappen,notes,terms,offer_items(description,quantity,unit_price_rappen,position)')
        .eq('id',input.offerId).eq('workspace_id',share.workspace_id).eq('customer_id',share.customer_id)
        .eq('department_id',share.department_id).is('deleted_at',null).in('status',['sent','accepted','expired']).maybeSingle();
      if(error)throw error;
      if(!offer)return reply({error:'Offerte nicht gefunden'},404);
      if(offer.project_id){
        const {data:project,error:projectError}=await service.from('projects').select('id').eq('id',offer.project_id)
          .eq('workspace_id',share.workspace_id).eq('customer_id',share.customer_id).eq('department_id',share.department_id).is('deleted_at',null).maybeSingle();
        if(projectError)throw projectError;
        if(!project)return reply({error:'Offerte nicht gefunden'},404);
      }
      const {data:settings,error:settingsError}=await service.from('workspace_settings')
        .select('business_name,legal_name,currency').eq('workspace_id',share.workspace_id).maybeSingle();
      if(settingsError)throw settingsError;
      const bytes=await offerPdf(offer,settings?.legal_name||settings?.business_name||'HEAV',
        customer.company||customer.contact_name||'Kunde',settings?.currency||'CHF');
      const filename=offer.offer_number.replace(/[^a-z0-9_-]/gi,'-');
      return new Response(new Uint8Array(bytes),{headers:{
        'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="Offerte-${filename}.pdf"`,
        'Cache-Control':'private, no-store',
      }});
    }
    if(input.action==='invoice'){
      if(!uuid(input.invoiceId))return reply({error:'Rechnung nicht gefunden'},404);
      const {data:invoice}=await service.from('invoices').select('*,invoice_items(*)').eq('id',input.invoiceId).eq('workspace_id',share.workspace_id).eq('customer_id',share.customer_id).eq('department_id',share.department_id).is('deleted_at',null).in('status',['sent','paid','overdue']).maybeSingle();
      if(!invoice)return reply({error:'Rechnung nicht gefunden'},404);
      if(invoice.project_id){const {data:project}=await service.from('projects').select('id').eq('id',invoice.project_id).is('deleted_at',null).maybeSingle();if(!project)return reply({error:'Rechnung nicht gefunden'},404);}
      const {data:document}=await service.from('invoice_documents').select('storage_bucket,storage_path,filename').eq('invoice_id',invoice.id).eq('workspace_id',share.workspace_id).order('version',{ascending:false}).limit(1).maybeSingle();
      if(!document)return reply({error:'PDF noch nicht verfügbar'},404);
      const {data,error}=await service.storage.from(document.storage_bucket).createSignedUrl(document.storage_path,300,{download:document.filename});
      if(error||!data)throw error||new Error('PDF nicht verfügbar');
      return reply({signedUrl:data.signedUrl});
    }
    if(!uuid(input.fileId))return reply({error:'Datei nicht gefunden'},404);
    const {data:file}=await service.from('customer_files').select('project_id,storage_bucket,storage_path,preview_blob_path,original_filename,download_enabled,kind,mime_type').eq('id',input.fileId).eq('workspace_id',share.workspace_id).eq('customer_id',share.customer_id).eq('department_id',share.department_id).is('deleted_at',null).not('published_at','is',null).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).maybeSingle();
    if(!file)return reply({error:'Datei nicht gefunden'},404);
    if(file.project_id){const {data:project}=await service.from('projects').select('id').eq('id',file.project_id).is('deleted_at',null).maybeSingle();if(!project)return reply({error:'Datei nicht gefunden'},404);}
    const variant=input.variant==='thumbnail'?'thumbnail':input.variant==='download'?'download':'display';
    if(variant==='download'&&!file.download_enabled)return reply({error:'Download nicht freigegeben'},403);
    const path=variant==='thumbnail'&&file.preview_blob_path?file.preview_blob_path:file.storage_path;
    if(file.storage_bucket==='vercel-blob'||path===file.preview_blob_path){return reply({storageBucket:'vercel-blob',storagePath:path,filename:file.original_filename});}
    const {data,error}=await service.storage.from(file.storage_bucket).createSignedUrl(path,300,variant==='download'?{download:file.original_filename}:undefined);
    if(error||!data)throw error||new Error('Datei nicht verfügbar');
    return reply({signedUrl:data.signedUrl});
  }catch(error){console.error('customer-portal-share error',error);return reply({error:'Portal derzeit nicht verfügbar'},500);}
});
