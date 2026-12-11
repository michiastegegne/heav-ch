import { del } from '@vercel/blob';

export const maxDuration=60;

export async function GET(request:Request){
  const secret=process.env.CRON_SECRET;
  if(!secret||request.headers.get('authorization')!==`Bearer ${secret}`)return Response.json({error:'Unauthorized'},{status:401});
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apikey=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!base||!apikey)return Response.json({error:'Cleanup not configured'},{status:503});
  const call=async (body:Record<string,string>)=>{
    const response=await fetch(`${base}/functions/v1/crm-trash-cleanup`,{
      method:'POST',headers:{Authorization:`Bearer ${apikey}`,apikey,'x-crm-trash-cron':secret,'Content-Type':'application/json'},
      body:JSON.stringify(body),cache:'no-store',
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(typeof data.error==='string'?data.error:'Cleanup failed');
    return data;
  };
  try{
    const {items}=await call({action:'list'}) as {items:Array<{workspaceId:string;kind:string;id:string}>};
    let purged=0,failed=0;
    for(const item of items.slice(0,20)){
      try{
        const prepared=await call({action:'prepare',...item}) as {blobPaths:string[]};
        if(prepared.blobPaths?.length)await del(prepared.blobPaths);
        await call({action:'purge',...item});
        purged++;
      }catch(error){
        if(error instanceof Error && error.message==='Record not in trash')continue;
        failed++;console.error('Trash cleanup item failed',item.kind,item.id,error);
      }
    }
    return Response.json({ok:failed===0,purged,failed},{status:failed?207:200});
  }catch(error){console.error('Trash cleanup failed',error);return Response.json({error:'Cleanup failed'},{status:500});}
}
