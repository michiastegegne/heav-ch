import { createClient } from 'npm:@supabase/supabase-js@2.57.4';
import { assertWorkspaceEmailAllowed } from '../_shared/email.ts';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const response = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const safe = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]!);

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
    const { data:files, error:fileError } = await service.from('customer_files').select('id,workspace_id,customer_id,department_id,project_id,title,kind,published_at').in('id',ids);
    if (fileError) throw fileError;
    const file=files?.[0];
    if (!file || files.length!==ids.length || !Number.isFinite(Date.parse(publishedAt)) || files.some((item)=>
      !item.published_at || Date.parse(item.published_at)!==Date.parse(publishedAt) || item.workspace_id!==file.workspace_id ||
      item.customer_id!==file.customer_id || item.department_id!==file.department_id || item.project_id!==file.project_id)) return response({ error:'Files are not published together' }, 409);
    const { data:allowed, error:allowedError } = await caller.rpc('is_workspace_member', { p_workspace_id:file.workspace_id, p_required:'admin' });
    if (allowedError || allowed !== true) return response({ error:'Admin-Zugriff erforderlich' }, 403);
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
    const html = `<div style="margin:0;padding:32px 20px;background:#101010;color:#f7f7f7;font-family:Arial,sans-serif"><div style="max-width:620px;margin:0 auto;background:#191919;border:1px solid #383838"><div style="padding:24px 28px;background:#090909;color:#ffffff;font-size:25px;font-weight:700;letter-spacing:-1px">${safe(brand)}</div><div style="padding:34px 28px"><p style="font-size:11px;letter-spacing:2px;color:#a5a5a5">KUNDENPORTAL${projectTitle ? ` · ${safe(projectTitle)}` : ''}</p><h1 style="font-size:26px;line-height:1.2;color:#ffffff">Neu in deinem Portal.</h1><p style="font-size:15px;line-height:1.6;color:#d5d5d5">${projectTitle ? `Im Projekt <strong>${safe(projectTitle)}</strong> ${verb} ` : `In deinem Kundenportal ${verb} `}${safe(detail)}.</p><p style="margin:30px 0"><a href="${link}" style="display:inline-block;padding:14px 20px;background:#ffffff;color:#111111;text-decoration:none;font-weight:700;border-radius:6px">Im Portal ansehen →</a></p><p style="color:#a5a5a5;font-size:13px">Liebe Grüsse<br>${safe(settings?.contact_name || brand)}</p></div></div></div>`;
    const sent: string[] = [];
    const failed: string[] = [];
    for (const email of addresses) {
      const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${ids.slice().sort().join(',')}/${publishedAt}/${email}`));
      const idempotencyKey=`portal-publish-${Array.from(new Uint8Array(digest)).map((byte)=>byte.toString(16).padStart(2,'0')).join('')}`;
      const res = await fetch('https://api.resend.com/emails', { method:'POST', headers:{ Authorization:`Bearer ${key}`, 'Content-Type':'application/json', 'Idempotency-Key':idempotencyKey }, body:JSON.stringify({ from, to:[email], reply_to:settings?.email || undefined, subject, html, text }) });
      if (res.ok) sent.push(email);
      else { failed.push(email); console.error('portal-file-notify provider error',res.status,await res.text()); }
    }
    return response({ emailSent:sent.length, recipients:addresses.size, failed:failed.length, ...(failed.length ? { error:'Nicht alle E-Mails konnten versendet werden.' } : {}) },failed.length ? 502 : 200);
  } catch (error) { console.error('portal-file-notify failed',error); return response({ error:'Benachrichtigung konnte nicht versendet werden.' }, 500); }
});
