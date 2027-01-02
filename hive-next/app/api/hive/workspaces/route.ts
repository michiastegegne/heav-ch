import { canReadPortfolio } from '@/lib/hive/website-access';
import { previewNoLogin } from '@/lib/hive/preview-mode';
import { z } from 'zod';
import { NextResponse } from 'next/server';
import {
  allowedWorkspaceIds,
  jsonError,
  requireHiveDataAccess,
} from '@/lib/hive/access';

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  invoicePrefix: z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,12}$/).default('HIVE'),
});

export async function GET() {
  try {
    const supabase = await requireHiveDataAccess();
    const configured = allowedWorkspaceIds();
    const { data: actorId, error: actorError } = await supabase.rpc('current_app_user_id');
    if (actorError || !actorId) throw actorError || new Error('Authentication required');

    const { data, error } = await supabase
      .from('workspace_memberships')
      .select('workspace_id, role, workspaces(id, name, slug, status)')
      .eq('user_id', actorId)
      .order('created_at');

    if (error) throw error;

    const workspaces = (data ?? []).flatMap((membership) => {
      const raw = membership.workspaces;
      const workspace = Array.isArray(raw) ? raw[0] : raw;
      if (!workspace || workspace.status !== 'active') return [];
      if (process.env.VERCEL_ENV === 'production') {
        if (workspace.slug.startsWith('hive-dev-') || !configured.has(workspace.id)) return [];
      } else if ((previewNoLogin() || !configured.has(workspace.id)) && !workspace.slug.startsWith('hive-dev-')) {
        return [];
      }

      return [{
        id: workspace.id,
        name: workspace.name,
        slug: workspace.slug,
        status: workspace.status,
        role: membership.role,
        emailEnabled: !previewNoLogin() && process.env.HIVE_ENABLE_EMAIL_SEND==='true' && !workspace.slug.startsWith('hive-dev-'),
        canReadWebsite: !previewNoLogin() && canReadPortfolio(workspace.id, actorId, membership.role),
      }];
    });

    return NextResponse.json(
      { workspaces, canCreateBusiness:process.env.VERCEL_ENV!=='production' },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    if(process.env.VERCEL_ENV==='production')return NextResponse.json({error:'Die Erstellung von Testbetrieben ist hier deaktiviert.'},{status:403});
    const payload = createSchema.parse(await request.json());
    const supabase = await requireHiveDataAccess();

    const { data: workspaceId, error } = await supabase.rpc(
      'create_hive_preview_workspace',
      {
        p_name: payload.name,
        p_invoice_prefix: payload.invoicePrefix,
      },
    );
    if (error) throw error;
    if (!workspaceId) throw new Error('Workspace creation returned no id');

    const { data: workspace, error: lookupError } = await supabase
      .from('workspaces')
      .select('id, name, slug, status')
      .eq('id', workspaceId)
      .single();
    if (lookupError || !workspace) {
      throw lookupError || new Error('Workspace not found after creation');
    }

    return NextResponse.json({
      workspace: {
        ...workspace,
        role: 'owner',
      },
    }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
