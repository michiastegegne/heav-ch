import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.0';

const url=Deno.env.get('SUPABASE_URL')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const service=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
const origins=new Set(['https://heav.ch','https://www.heav.ch','https://os.michiastegegne.com']);
const enc=new TextEncoder();
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const b64=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes));
const bytes=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function derive(password:string,salt:Uint8Array){const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new Uint8Array(salt).buffer as ArrayBuffer,iterations:210000,hash:'SHA-256'},key,256));}
function equal(a:Uint8Array,b:Uint8Array){if(a.length!==b.length)return false;let value=0;for(let i=0;i<a.length;i++)value|=a[i]^b[i];return value===0;}
function reply(value:unknown,status=200,origin=''){return Response.json(value,{status,headers:{'Cache-Control':'no-store','Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, apikey, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}});}
Deno.serve(async(req)=>{
  const origin=req.headers.get('origin')||'';
  const allowed=origins.has(origin)?origin:'';
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{'Access-Control-Allow-Origin':allowed,'Access-Control-Allow-Headers':'Authorization, apikey, Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'}});
  if(req.method!=='POST')return reply({error:'Methode nicht erlaubt'},405,allowed);
  if(origin&&!allowed)return reply({error:'Origin nicht erlaubt'},403,allowed);
  let input:Record<string,unknown>;
  try{input=await req.json();}catch{return reply({error:'Ungültige Eingabe'},400,allowed);}
  const action=input.action;
  if(!uuid(input.projectId)&&action!=='open')return reply({error:'Projekt fehlt'},400,allowed);
  try{
    if(action==='status'||action==='save'||action==='disable'){
      const token=req.headers.get('Authorization')?.replace(/^Bearer /i,'');
      if(!token)return reply({error:'Anmeldung erforderlich'},401,allowed);
      const auth=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false}});
      const {data:{user}}=await auth.auth.getUser(token);
      if(!user)return reply({error:'Anmeldung ungültig'},401,allowed);
      const {data:project}=await service.from('projects').select('id,customer_id,department_id,owner_id,title,customers!inner(deleted_at)').eq('id',input.projectId).is('deleted_at',null).is('customers.deleted_at',null).maybeSingle();
      if(!project)return reply({error:'Projekt nicht gefunden'},404,allowed);
      const {data:membership}=await service.from('customer_portal_memberships').select('id').eq('user_id',user.id).eq('customer_id',project.customer_id).eq('department_id',project.department_id).eq('status','active').maybeSingle();
      if(!membership)return reply({error:'Kein Zugriff auf dieses Projekt'},403,allowed);
      const {data:share}=await service.from('gallery_shares').select('id,enabled').eq('project_id',project.id).maybeSingle();
      if(action==='status')return reply({shareId:share?.id||null,enabled:Boolean(share?.enabled),title:project.title},200,allowed);
      if(action==='disable'){
        if(share)await service.from('gallery_shares').update({enabled:false,updated_at:new Date().toISOString()}).eq('id',share.id);
        return reply({shareId:share?.id||null,enabled:false},200,allowed);
      }
      const password=typeof input.password==='string'?input.password:'';
      if(password.length<8||password.length>128)return reply({error:'Passwort muss 8 bis 128 Zeichen haben.'},400,allowed);
      const salt=crypto.getRandomValues(new Uint8Array(24));
      const hash=await derive(password,salt);
      const payload={project_id:project.id,customer_id:project.customer_id,department_id:project.department_id,owner_id:project.owner_id,password_salt:b64(salt),password_hash:b64(hash),enabled:true,updated_at:new Date().toISOString()};
      const {data,error}=await service.from('gallery_shares').upsert(payload,{onConflict:'project_id'}).select('id,enabled').single();
      if(error)throw error;
      return reply({shareId:data.id,enabled:true},200,allowed);
    }
    if(action==='open'){
      if(!uuid(input.shareId))return reply({error:'Galerie nicht gefunden'},404,allowed);
      const {data:share}=await service.from('gallery_shares').select('*').eq('id',input.shareId).eq('enabled',true).maybeSingle();
      if(!share)return reply({error:'Galerie nicht gefunden'},404,allowed);
      const ipHash='gallery'; // Share-wide limit cannot be bypassed with a spoofed forwarding header.
      const {data:attempt}=await service.from('gallery_share_attempts').select('attempts,window_start').eq('share_id',share.id).eq('client_key',ipHash).maybeSingle();
      const recent=attempt&&Date.now()-new Date(attempt.window_start).getTime()<15*60_000;
      if(recent&&attempt.attempts>=20)return reply({error:'Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.'},429,allowed);
      const password=typeof input.password==='string'?input.password:'';
      const valid=password.length<=128&&equal(await derive(password,bytes(share.password_salt)),bytes(share.password_hash));
      if(!valid){await service.from('gallery_share_attempts').upsert({share_id:share.id,client_key:ipHash,attempts:recent?attempt.attempts+1:1,window_start:recent?attempt.window_start:new Date().toISOString()});return reply({error:'Passwort stimmt nicht.'},401,allowed);}
      if(attempt)await service.from('gallery_share_attempts').delete().eq('share_id',share.id).eq('client_key',ipHash);
      const {data:project}=await service.from('projects').select('id,title,description,customer_id,department_id,customers!inner(deleted_at)').eq('id',share.project_id).is('deleted_at',null).is('customers.deleted_at',null).maybeSingle();
      if(!project||project.customer_id!==share.customer_id||project.department_id!==share.department_id)return reply({error:'Galerie nicht gefunden'},404,allowed);
      const {data:files,error}=await service.from('customer_files').select('id,title,original_filename,kind,mime_type,storage_bucket,storage_path,preview_blob_path,download_enabled').eq('project_id',share.project_id).eq('customer_id',share.customer_id).eq('department_id',share.department_id).is('deleted_at',null).not('published_at','is',null).or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`).order('created_at',{ascending:true});
      if(error)throw error;
      const media=[];
      for(const file of files||[]){
        if(!['image','video'].includes(file.kind) && !file.mime_type?.startsWith('image/')&&!file.mime_type?.startsWith('video/'))continue;
        const entry:Record<string,unknown>={id:file.id,title:file.title,kind:file.kind,mimeType:file.mime_type,downloadEnabled:file.download_enabled,storageBucket:file.storage_bucket};
        if(file.preview_blob_path)entry.previewPath=file.preview_blob_path;
        if(file.storage_bucket==='vercel-blob'){entry.storagePath=file.storage_path;}
        else{const signed=await service.storage.from(file.storage_bucket).createSignedUrl(file.storage_path,3600);if(!signed.data)continue;entry.url=signed.data.signedUrl;}
        media.push(entry);
      }
      return reply({title:project.title,description:project.description||'',files:media},200,allowed);
    }
    return reply({error:'Aktion unbekannt'},400,allowed);
  }catch(error){console.error('gallery-share failed',error);return reply({error:'Galerie derzeit nicht verfügbar'},500,allowed);}
});
