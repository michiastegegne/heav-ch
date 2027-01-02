import { z } from 'zod';
import { issueSignedToken, presignUrl } from '@vercel/blob';

const uuid=z.string().uuid();
const schema=z.object({
  action:z.enum(['open','file','invoice','offer-pdf','accept-offer']),
  token:z.string().regex(/^[0-9a-f]{64}$/),
  fileId:z.string().uuid().optional(),invoiceId:z.string().uuid().optional(),
  offerId:z.string().uuid().optional(),
  variant:z.enum(['thumbnail','display','download']).optional(),
});
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'};

export async function POST(request:Request,context:{params:Promise<{id:string}>}){
  const {id}=await context.params;
  if(!uuid.safeParse(id).success)return Response.json({error:'Link nicht gefunden'},{status:404,headers});
  const input=schema.safeParse(await request.json().catch(()=>null));
  if(!input.success)return Response.json({error:'Ungültige Eingabe'},{status:400,headers});
  if(input.data.action==='file'&&!input.data.fileId||input.data.action==='invoice'&&!input.data.invoiceId)
    return Response.json({error:'Datei nicht gefunden'},{status:400,headers});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key)return Response.json({error:'Portal nicht verfügbar'},{status:503,headers});
  try{
    const response=await fetch(`${url}/functions/v1/customer-portal-share`,{
      method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',apikey:key},
      body:JSON.stringify({...input.data,shareId:id}),
    });
    if(response.ok&&input.data.action==='offer-pdf'){
      return new Response(response.body,{headers:{...headers,
        'Content-Type':'application/pdf',
        'Content-Disposition':response.headers.get('Content-Disposition')||'attachment; filename="Offerte.pdf"',
        'X-Content-Type-Options':'nosniff',
      }});
    }
    const result=await response.json().catch(()=>({error:'Portal nicht verfügbar'}));
    if(!response.ok)return Response.json({error:result.error||'Portal nicht verfügbar'},{status:response.status,headers});
    if(input.data.action==='file'&&result.storageBucket==='vercel-blob'){
      const path=result.storagePath;
      if(typeof path!=='string'||!path)return Response.json({error:'Datei nicht verfügbar'},{status:404,headers});
      const validUntil=Date.now()+300_000;
      const token=await issueSignedToken({pathname:path,operations:['get'],validUntil});
      result.signedUrl=(await presignUrl(token,{operation:'get',pathname:path,access:'private',validUntil})).presignedUrl;
      delete result.storagePath;delete result.storageBucket;
    }
    return Response.json(result,{headers});
  }catch{return Response.json({error:'Portal derzeit nicht verfügbar'},{status:503,headers});}
}
