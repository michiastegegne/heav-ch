import { createClient } from '@supabase/supabase-js';
import { issueSignedToken, presignUrl } from '@vercel/blob';

const origin = 'https://heav.ch';
const cors = { 'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Headers':'Authorization, apikey', 'Access-Control-Allow-Methods':'GET, OPTIONS', 'Cache-Control':'private, no-store' };

export function OPTIONS() { return new Response(null, { status:204, headers:cors }); }

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return Response.json({ error:'Anmeldung erforderlich' }, { status:401, headers:cors });
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('Supabase nicht konfiguriert');
    const supabase = createClient(url, key, { global:{ headers:{ Authorization:`Bearer ${token}` } }, auth:{ persistSession:false } });
    const { data:user, error:authError } = await supabase.auth.getUser(token);
    if (authError || !user.user) return Response.json({ error:'Anmeldung ungültig' }, { status:401, headers:cors });
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error:'Datei nicht gefunden' }, { status:404, headers:cors });
    const { data:file, error } = await supabase.from('customer_files')
      .select('storage_bucket,storage_path,preview_blob_path,download_enabled,published_at,expires_at')
      .eq('id', id).is('deleted_at',null).single();
    const params = new URL(request.url).searchParams;
    const isPreview = params.get('preview') === '1' || params.get('thumbnail') === '1';
    if (error || !file || (!file.download_enabled && !isPreview) || !file.published_at || (file.expires_at && new Date(file.expires_at).getTime() <= Date.now())) {
      return Response.json({ error:'Datei nicht freigegeben' }, { status:404, headers:cors });
    }
    const thumbnail = params.get('thumbnail') === '1';
    const pathname = thumbnail ? file.preview_blob_path : file.storage_bucket === 'vercel-blob' ? file.storage_path : null;
    if (!pathname) return Response.json({error:'Vorschau nicht verfügbar'},{status:404,headers:cors});
    const preview = params.get('preview') === '1';
    const signed = await issueSignedToken({ pathname, operations:['get'], validUntil:Date.now() + 7200_000 });
    const { presignedUrl } = await presignUrl(signed, { operation:'get', pathname, access:'private', validUntil:Date.now() + (preview ? 3600_000 : 300_000) });
    return Response.json({ signedUrl:presignedUrl }, { headers:cors });
  } catch {
    return Response.json({ error:'Datei derzeit nicht verfügbar' }, { status:500, headers:cors });
  }
}
