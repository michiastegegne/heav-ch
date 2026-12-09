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
    const { fileId, publishedAt } = await request.json();
    if (typeof fileId !== 'string' || !uuid.test(fileId) || typeof publishedAt !== 'string') return response({ error:'Invalid file' }, 400);
    const url = Deno.env.get('SUPABASE_URL')!;
    const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global:{ headers:{ Authorization:authorization } }, auth:{ persistSession:false } });
    const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth:{ persistSession:false } });
    const { data:actor, error:actorError } = await caller.rpc('current_app_user_id');
    if (actorError || !actor) return response({ error:'Authentication required' }, 401);
    const { data:file, error:fileError } = await service.from('customer_files').select('id,workspace_id,customer_id,department_id,project_id,title,kind,published_at').eq('id',fileId).maybeSingle();
    if (fileError) throw fileError;
    if (!file || !file.published_at || !Number.isFinite(Date.parse(publishedAt)) || Date.parse(file.published_at) !== Date.parse(publishedAt)) return response({ error:'File is not published' }, 409);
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
    const { data:members, error:membersError } = await service.from('customer_portal_memberships').select('user_id').eq('customer_id',file.customer_id).eq('department_id',file.department_id).eq('workspace_id',file.workspace_id).eq('status','active');
    if (membersError) throw membersError;
    const addresses = new Set<string>();
    for (const member of members || []) {
      const { data, error } = await service.auth.admin.getUserById(member.user_id);
      if (error) throw error;
      if (data.user?.email) addresses.add(data.user.email.toLowerCase());
    }
    const label = file.kind === 'video' ? 'Video' : file.kind === 'image' ? 'Foto' : file.kind === 'gallery' ? 'Galerie' : 'Dokument';
    const link = 'https://heav.ch/client/';
    const subject = `Neu in deinem HEAV Portal: ${file.title}`;
    const text = `Hallo\n\n${projectTitle ? `Im Projekt ${projectTitle} wurde ` : 'In deinem Kundenportal wurde '}ein neues ${label} veröffentlicht: ${file.title}.\n\nHier gelangst du zu deinem Portal:\n${link}\n\nLiebe Grüsse\nHEAV`;
    const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#20241e"><p>HEAV KUNDENPORTAL</p><h1>Neu in deinem Portal</h1><p>${projectTitle ? `Im Projekt <strong>${safe(projectTitle)}</strong> wurde ` : 'In deinem Kundenportal wurde '}ein neues ${safe(label)} veröffentlicht: <strong>${safe(file.title)}</strong>.</p><p><a href="${link}" style="display:inline-block;background:#34442a;color:#fff;padding:14px 20px;border-radius:8px;text-decoration:none">Zum Kundenportal</a></p><p>Liebe Grüsse<br>HEAV</p></div>`;
    const sent: string[] = [];
    const failed: string[] = [];
    for (const email of addresses) {
      const idempotencyKey = `portal-file/${file.id}/${file.published_at}/${email}`;
      const res = await fetch('https://api.resend.com/emails', { method:'POST', headers:{ Authorization:`Bearer ${key}`, 'Content-Type':'application/json', 'Idempotency-Key':idempotencyKey }, body:JSON.stringify({ from, to:[email], subject, html, text }) });
      if (res.ok) sent.push(email);
      else { failed.push(email); console.error('portal-file-notify provider error',res.status,await res.text()); }
    }
    return response({ emailSent:sent.length, recipients:addresses.size, failed:failed.length, ...(failed.length ? { error:'Nicht alle E-Mails konnten versendet werden.' } : {}) },failed.length ? 502 : 200);
  } catch (error) { console.error('portal-file-notify failed',error); return response({ error:'Benachrichtigung konnte nicht versendet werden.' }, 500); }
});
