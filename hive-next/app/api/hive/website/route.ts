import { canReadPortfolio } from '@/lib/hive/website-access';
import { assertWorkspaceAllowed, HiveAccessError, jsonError, requireHiveDataAccess } from '@/lib/hive/access';
import { portfolioWorkspace, ranges } from '@/lib/hive/website';
import { readDashboard } from '@/lib/hive/website-reports';
import { previewNoLogin } from '@/lib/hive/preview-mode';

export const dynamic='force-dynamic';
export async function GET(request:Request) {
  const query=new URL(request.url).searchParams;
  const days=ranges.find(n=>String(n)===query.get('days'));
  const headers={'Cache-Control':'private, no-store'};
  if(!days)return Response.json({error:'Ungültiger Zeitraum.'},{status:400,headers});
  try {
    const denied=new HiveAccessError(403,'Für dieses Business nicht verfügbar.');
    if(previewNoLogin() || query.get('workspace')!==portfolioWorkspace)throw denied;
    const db=await requireHiveDataAccess();
    await assertWorkspaceAllowed(portfolioWorkspace,db);
    const actor=await db.rpc('current_app_user_id');
    if(actor.error || !actor.data)throw denied;
    const membership=await db.from('workspace_memberships').select('role')
      .eq('workspace_id',portfolioWorkspace).eq('user_id',actor.data).maybeSingle();
    if(membership.error || !canReadPortfolio(portfolioWorkspace,actor.data,membership.data?.role))throw denied;
  } catch(error) { return jsonError(error); }
  try {
    return Response.json(await readDashboard(days),{headers});
  } catch (error) {
    const status=(error as {response?:{status?:number}})?.response?.status;
    const code=status===403?'access_pending':'unavailable';
    if(status===403 && process.env.HIVE_GA4_SNAPSHOT) {
      try {
        const snapshot=JSON.parse(process.env.HIVE_GA4_SNAPSHOT);
        return Response.json({code,snapshot},{headers});
      } catch { /* An unavailable import must not mask the access status. */ }
    }
    return Response.json({code},{status:503,headers});
  }
}
