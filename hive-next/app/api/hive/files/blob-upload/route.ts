import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { assertWorkspaceAllowed, jsonError, requireHiveDataAccess } from '@/lib/hive/access';

export async function POST(request: Request) {
  try {
    const body = await request.json() as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const scope = JSON.parse(clientPayload || '{}') as { workspaceId?: string; customerId?: string };
        if (!scope.workspaceId || !scope.customerId || !pathname.startsWith(`customers/${scope.customerId}/`) || pathname.includes('..')) {
          throw new Error('Ungültige Datei-Zuordnung');
        }
        const supabase = await requireHiveDataAccess();
        await assertWorkspaceAllowed(scope.workspaceId, supabase);
        const { data, error } = await supabase.from('customers').select('id')
          .eq('id', scope.customerId).eq('workspace_id', scope.workspaceId).single();
        if (error || !data) throw new Error('Kunde nicht gefunden');
        return { allowedContentTypes: ['video/mp4', 'video/quicktime', 'video/webm', 'application/octet-stream'],
          maximumSizeInBytes: 5_000_000_000, addRandomSuffix: false };
      },
      onUploadCompleted: async () => {},
    });
    return Response.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
