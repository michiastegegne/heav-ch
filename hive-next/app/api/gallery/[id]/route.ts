import { issueSignedToken, presignUrl } from '@vercel/blob';

export async function POST(request:Request,context:{params:Promise<{id:string}>}) {
  const {id}=await context.params;
  if(!/^[0-9a-f-]{36}$/i.test(id))return Response.json({error:'Galerie nicht gefunden'},{status:404});
  const input=await request.json().catch(()=>null);
  if(typeof input?.password!=='string'||input.password.length>128)return Response.json({error:'Passwort erforderlich'},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return Response.json({error:'Galerie nicht verfügbar'},{status:503});
  try{
    const response=await fetch(`${url}/functions/v1/gallery-share`,{
      method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','apikey':key,'x-forwarded-for':request.headers.get('x-real-ip')||'guest'},
      body:JSON.stringify({action:'open',shareId:id,password:input.password}),
    });
    const result=await response.json();
    if(!response.ok)return Response.json({error:result.error||'Galerie nicht verfügbar'},{status:response.status,headers:{'Cache-Control':'no-store'}});
    const files=[];
    for(const file of result.files||[]){
      const {storagePath,previewPath,...safe}=file;
      if(file.storageBucket==='vercel-blob'){
        if(!storagePath)continue;
        const token=await issueSignedToken({pathname:storagePath,operations:['get'],validUntil:Date.now()+3600_000});
        safe.url=(await presignUrl(token,{operation:'get',pathname:storagePath,access:'private',validUntil:Date.now()+3600_000})).presignedUrl;
      }
      if(previewPath){const previewToken=await issueSignedToken({pathname:previewPath,operations:['get'],validUntil:Date.now()+3600_000});safe.thumbnail=(await presignUrl(previewToken,{operation:'get',pathname:previewPath,access:'private',validUntil:Date.now()+3600_000})).presignedUrl;}
      files.push(safe);
    }
    return Response.json({title:result.title,description:result.description,files},{headers:{'Cache-Control':'private, no-store'}});
  }catch{return Response.json({error:'Galerie derzeit nicht verfügbar'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
