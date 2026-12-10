import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { assertWorkspaceEmailAllowed } from '../_shared/email.ts';
import { heavEmailAssets, heavEmailButton, htmlFromText, renderHeavEmail } from '../_shared/email-brand.ts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const response = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

Deno.serve(async (request) => {
  if (request.method !== 'POST') return response({ error:'Method not allowed' }, 405);
  try {
    const authorization = request.headers.get('authorization') || '';
    if (!authorization.startsWith('Bearer ')) return response({ error:'Authentication required' }, 401);
    const { fileId, fileIds, publishedAt } = await request.json();
    const ids=Array.isArray(fileIds) ? fileIds : [fileId];
    if (!ids.length || ids.length>100 || new Set(ids).size!==ids.length || ids.some((id)=>typeof id!=='string' || !uuid.test(id)) || typeof publishedAt !== 'string') return response({ error:'Invalid file' }, 400);
    const url = Deno.env.get('SUPABASE_URL')!;
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global:{ headers:{ Authorization:authorization } }, auth:{ persistSession:false } });
    const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth:{ persistSession:false } });
    const { data:actor, error:actorError } = await caller.rpc('current_app_user_id');
    if (actorError || !actor) return response({ error:'Authentication required' }, 401);
    const { data:files, error:fileError } = await service.from('customer_files').select('id,workspace_id,customer_id,department_id,project_id,title,kind,published_at').in('id',ids).is('deleted_at',null);
    if (fileError) throw fileError;
    const file=files?.[0];
    if (!file || files.length!==ids.length || !Number.isFinite(Date.parse(publishedAt)) || files.some((item)=>
      !item.published_at || Date.parse(item.published_at)!==Date.parse(publishedAt) || item.workspace_id!==file.workspace_id ||
      item.customer_id!==file.customer_id || item.department_id!==file.department_id || item.project_id!==file.project_id)) return response({ error:'Files are not published together' }, 409);
    const { data:allowed, error:allowedError } = await caller.rpc('is_workspace_member', { p_workspace_id:file.workspace_id, p_required:'admin' });
    if (allowedError || allowed !== true) return response({ error:'Admin-Zugriff erforderlich' }, 403);
    const {data:customer}=await service.from('customers').select('id').eq('id',file.customer_id).is('deleted_at',null).maybeSingle();
    if(!customer)return response({error:'Kunde ist im Papierkorb'},409);
    if(file.project_id){const {data:activeProject}=await service.from('projects').select('id').eq('id',file.project_id).is('deleted_at',null).maybeSingle();if(!activeProject)return response({error:'Projekt ist im Papierkorb'},409);}
    await assertWorkspaceEmailAllowed(service,file.workspace_id);
    const key = Deno.env.get('RESEND_API_KEY');
    const from = Deno.env.get('RESEND_FROM_EMAIL');
    if (!key || !from) return response({ error:'E-Mail-Versand ist nicht konfiguriert.' }, 503);
    let projectTitle = '';
    if (file.project_id) {
      const { data:project, error } = await service.from('projects').select('title').eq('id',file.project_id).eq('customer_id',file.customer_id).maybeSingle();
      if (error) throw error;
      projectTitle = project?.title || '';
    }
    const {data:settings,error:settingsError}=await service.from('workspace_settings').select('business_name,contact_name,email').eq('workspace_id',file.workspace_id).maybeSingle();
    if(settingsError) throw settingsError;
    const brand=settings?.business_name || 'HEAV';
    const { data:members, error:membersError } = await service.from('customer_portal_memberships').select('user_id').eq('customer_id',file.customer_id).eq('department_id',file.department_id).eq('workspace_id',file.workspace_id).eq('status','active');
    if (membersError) throw membersError;
    const addresses = new Set<string>();
    for (const member of members || []) {
      const { data, error } = await service.auth.admin.getUserById(member.user_id);
      if (error) throw error;
      if (data.user?.email) addresses.add(data.user.email.toLowerCase());
    }
    const label = files.length>1 ? `${files.length} neue Dateien` : file.kind === 'video' ? 'ein neues Video' : file.kind === 'image' ? 'ein neues Foto' : file.kind === 'gallery' ? 'eine neue Galerie' : 'ein neues Dokument';
    const detail = files.length>1 ? `${label} veröffentlicht: ${files.map((item)=>item.title).slice(0,3).join(', ')}${files.length>3 ? ' …' : ''}` : `${label} veröffentlicht: ${file.title}`;
    const link = 'https://heav.ch/client/';
    const subject = `Neu in deinem ${brand} Portal: ${files.length>1 ? `${files.length} Dateien` : file.title}`;
    const verb=files.length>1 ? 'wurden' : 'wurde';
    const text = `Hallo\n\n${projectTitle ? `Im Projekt ${projectTitle} ${verb} ` : `In deinem Kundenportal ${verb} `}${detail}.\n\nHier gelangst du zu deinem Portal:\n${link}\n\nLiebe Grüsse\n${settings?.contact_name || brand}`;
    const html = renderHeavEmail(htmlFromText(text) + heavEmailButton('Im Portal ansehen',link));
    const sent: string[] = [];
    const failed: string[] = [];
    for (const email of addresses) {
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${ids.slice().sort().join(',')}/${publishedAt}/${email}`));
      const idempotencyKey=`portal-publish-${Array.from(new Uint8Array(digest)).map((byte)=>byte.toString(16).padStart(2,'0')).join('')}`;
      const res = await fetch('https://api.resend.com/emails', { method:'POST', headers:{ Authorization:`Bearer ${key}`, 'Content-Type':'application/json', 'Idempotency-Key':idempotencyKey }, body:JSON.stringify({ from, to:[email], reply_to:settings?.email || undefined, subject, html, text, attachments:heavEmailAssets }) });
      if (res.ok) sent.push(email);
      else { failed.push(email); console.error('portal-file-notify provider error',res.status,await res.text()); }
    }
    return response({ emailSent:sent.length, recipients:addresses.size, failed:failed.length, ...(failed.length ? { error:'Nicht alle E-Mails konnten versendet werden.' } : {}) },failed.length ? 502 : 200);
  } catch (error) { console.error('portal-file-notify failed',error); return response({ error:'Benachrichtigung konnte nicht versendet werden.' }, 500); }
});
