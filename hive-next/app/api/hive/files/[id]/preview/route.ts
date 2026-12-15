import { z } from 'zod';
import { del, issueSignedToken, presignUrl, put } from '@vercel/blob';
import sharp from 'sharp';
import { assertWorkspaceAllowed, jsonError, requireHiveDataAccess } from '@/lib/hive/access';

export async function POST(request:Request, context:{params:Promise<{id:string}>}) {
  let uploadedPath:string|undefined;
  try {
    const id=z.string().uuid().parse((await context.params).id);
    const supabase=await requireHiveDataAccess();
    const {data:file,error}=await supabase.from('customer_files')
      .select('id,workspace_id,customer_id,kind,mime_type,storage_bucket,storage_path,bytes,preview_blob_path').eq('id',id).single();
    if(error || !file) return Response.json({error:'Datei nicht gefunden.'},{status:404});
    await assertWorkspaceAllowed(file.workspace_id,supabase);
    if(file.kind !== 'video' && file.kind !== 'image' && !file.mime_type?.startsWith('image/')) return Response.json({error:'Vorschau nur für Medien.'},{status:400});
    let image:Blob;
    if(request.headers.get('content-type')?.includes('application/json')) {
      const payload=await request.json();
      if(payload?.action!=='generate' || !file.mime_type?.startsWith('image/'))return Response.json({error:'Aktion nicht erlaubt.'},{status:400});
      if(file.preview_blob_path)return Response.json({ok:true,alreadyExists:true});
      if(file.bytes && file.bytes > 52_428_800)return Response.json({error:'Bild zu gross für automatische Vorschau.'},{status:400});
      let sourceUrl:string;
      if(file.storage_bucket==='vercel-blob') {
        const token=await issueSignedToken({pathname:file.storage_path,operations:['get'],validUntil:Date.now()+180000});
        sourceUrl=(await presignUrl(token,{operation:'get',pathname:file.storage_path,access:'private',validUntil:Date.now()+120000})).presignedUrl;
      } else {
        const {data,error:signError}=await supabase.storage.from(file.storage_bucket).createSignedUrl(file.storage_path,120);
        if(signError || !data)throw signError || new Error('Bild konnte nicht gelesen werden.');
        sourceUrl=data.signedUrl;
      }
      const original=await fetch(sourceUrl);
      if(!original.ok || Number(original.headers.get('content-length')||0)>52_428_800)throw new Error('Originalbild konnte nicht gelesen werden.');
      const buffer=Buffer.from(await original.arrayBuffer());
      if(buffer.length>52_428_800)throw new Error('Bild zu gross.');
      image=new Blob([new Uint8Array(await sharp(buffer).rotate().resize({width:960,height:640,fit:'inside',withoutEnlargement:true}).webp({quality:66}).toBuffer())],{type:'image/webp'});
    } else {
      const form=await request.formData();
      const selected=form.get('image');
      if(!(selected instanceof File) || !['image/webp','image/jpeg','image/png'].includes(selected.type) || selected.size < 100 || selected.size > 1_000_000) {
        return Response.json({error:'Vorschaubild als JPG, PNG oder WebP bis 1 MB auswählen.'},{status:400});
      }
      image=selected;
    }
    const extension=image.type === 'image/png' ? 'png' : image.type === 'image/jpeg' ? 'jpg' : 'webp';
    uploadedPath=`previews/${file.customer_id}/${file.id}/${crypto.randomUUID()}.${extension}`;
    await put(uploadedPath,image,{access:'private',contentType:image.type,addRandomSuffix:false});
    const {error:updateError}=await supabase.from('customer_files').update({preview_blob_path:uploadedPath}).eq('id',file.id).eq('workspace_id',file.workspace_id);
    if(updateError) throw updateError;
    if(file.preview_blob_path) await del(file.preview_blob_path).catch(()=>{});
    return Response.json({ok:true,previewBlobPath:uploadedPath});
  } catch(error) {
    if(uploadedPath) await del(uploadedPath).catch(()=>{});
    return jsonError(error);
  }
}

export async function GET(_request:Request,context:{params:Promise<{id:string}>}) {
  try {
    const id=z.string().uuid().parse((await context.params).id);
    const supabase=await requireHiveDataAccess();
    const {data:file,error}=await supabase.from('customer_files').select('workspace_id,preview_blob_path').eq('id',id).single();
    if(error || !file) return Response.json({error:'Datei nicht gefunden.'},{status:404});
    await assertWorkspaceAllowed(file.workspace_id,supabase);
    if(!file.preview_blob_path) return Response.json({error:'Noch kein Vorschaubild.'},{status:404});
    const path=file.preview_blob_path;
    const token=await issueSignedToken({pathname:path,operations:['get'],validUntil:Date.now()+3600_000});
    const {presignedUrl}=await presignUrl(token,{operation:'get',pathname:path,access:'private',validUntil:Date.now()+300_000});
    return Response.json({signedUrl:presignedUrl},{headers:{'Cache-Control':'private, no-store'}});
  } catch(error) { return jsonError(error); }
}
