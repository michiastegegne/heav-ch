import { z } from 'zod';
import { assertWorkspaceAllowed, jsonError, requireHiveDataAccess } from '@/lib/hive/access';

export async function GET(request: Request) {
  try {
    const workspaceId = z.string().uuid().parse(new URL(request.url).searchParams.get('workspace'));
    const supabase = await requireHiveDataAccess();
    await assertWorkspaceAllowed(workspaceId, supabase);

    const bytes = { photos: 0, videos: 0, other: 0, archived: 0 };
    let unknownSizes = 0;
    const pageSize = 500;
    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabase.from('customer_files')
        .select('kind,mime_type,bytes,deleted_at')
        .eq('workspace_id', workspaceId).order('id')
        .range(offset, offset + pageSize - 1);
      if (error) throw error;
      for (const file of data) {
        if (file.bytes == null) {
          unknownSizes++;
          continue;
        }
        const category = file.mime_type?.startsWith('video/') || file.kind === 'video' ? 'videos'
          : file.mime_type?.startsWith('image/') || file.kind === 'image' ? 'photos' : 'other';
        bytes[category] += Number(file.bytes);
        if (file.deleted_at) bytes.archived += Number(file.bytes);
      }
      if (data.length < pageSize) break;
    }

    return Response.json({ bytes, unknownSizes, budgetBytes: 5_000_000_000 }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    return jsonError(error);
  }
}
