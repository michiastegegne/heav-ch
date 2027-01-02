import { z } from 'zod';
import { assertWorkspaceAllowed, jsonError, requireHiveDataAccess } from '@/lib/hive/access';

const idSchema = z.string().uuid();
const dateValue = z.union([z.iso.date(), z.literal(''), z.null()]);
const lightroomAlbumUrl = z.string().trim().max(2048).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      ((url.hostname === 'lightroom.adobe.com' && /^\/shares\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) ||
        (url.hostname === 'adobe.ly' && /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)));
  } catch { return false; }
}, 'Bitte einen gültigen Lightroom-Albumlink einfügen.');

const updateSchema = z.object({
  workspaceId: z.string().uuid(),
  title: z.string().trim().min(1).max(180).optional(),
  description: z.string().trim().max(6000).optional(),
  status: z.enum(['planning', 'active', 'completed', 'on_hold']).optional(),
  budgetRappen: z.number().int().min(0).max(9_000_000_000).optional(),
  startDate: dateValue.optional(),
  dueDate: dateValue.optional(),
  lightroomAlbumUrl: lightroomAlbumUrl.optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const projectId = idSchema.parse(id);
    const payload = updateSchema.parse(await request.json());
    const supabase = await requireHiveDataAccess();
    await assertWorkspaceAllowed(payload.workspaceId, supabase);

    if(payload.startDate!==undefined||payload.dueDate!==undefined){
      const {data:existing,error:readError}=await supabase.from('projects').select('start_date,due_date')
        .eq('id',projectId).eq('workspace_id',payload.workspaceId).is('deleted_at',null).single();
      if(readError||!existing)return Response.json({error:'Projekt nicht gefunden.'},{status:404});
      const start=payload.startDate===undefined?existing.start_date:payload.startDate;
      const due=payload.dueDate===undefined?existing.due_date:payload.dueDate;
      if(start&&due&&start>due)return Response.json({error:'Fälligkeit liegt vor dem Startdatum.'},{status:400});
    }
    const updates: Record<string, unknown> = {};
    if (payload.title !== undefined) updates.title = payload.title;
    if (payload.description !== undefined) updates.description = payload.description || null;
    if (payload.status !== undefined) updates.status = payload.status;
    if (payload.budgetRappen !== undefined) updates.budget_rappen = payload.budgetRappen;
    if (payload.startDate !== undefined) updates.start_date = payload.startDate || null;
    if (payload.dueDate !== undefined) updates.due_date = payload.dueDate || null;
    if (payload.lightroomAlbumUrl !== undefined) updates.lightroom_album_url = payload.lightroomAlbumUrl || null;

    const { data, error } = await supabase
      .from('projects')
      .update(updates)
      .is('deleted_at',null)
      .eq('id', projectId)
      .eq('workspace_id', payload.workspaceId)
      .select('id, workspace_id, customer_id, department_id, title, description, status, budget_rappen, start_date, due_date, lightroom_album_url, created_at, updated_at')
      .single();
    if (error) throw error;
    return Response.json({ project: data });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const projectId = idSchema.parse(id);
    const supabase = await requireHiveDataAccess();
    const { data: project, error: projectLookupError } = await supabase
      .from('projects')
      .select('workspace_id')
      .eq('id', projectId)
      .single();
    if (projectLookupError || !project) throw projectLookupError || new Error('Project not found');
    await assertWorkspaceAllowed(project.workspace_id, supabase);
    const { error } = await supabase.rpc('crm_set_deleted', {
      p_id: projectId,
      p_workspace_id: project.workspace_id,
      p_kind: 'project',
      p_restore: false,
    });
    if (error) throw error;
    return new Response(null, { status: 204 });
  } catch (error) {
    return jsonError(error);
  }
}
