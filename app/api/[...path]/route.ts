import { getDatabase } from '../../../server/db/connection';
import { handleApi } from '../../../server/api';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(request: Request): Promise<Response> {
  try {
    return await handleApi(request, await getDatabase());
  } catch (error) {
    console.error('Database unavailable', error instanceof Error ? error.message : error);
    return Response.json(
      { error: 'The database is unavailable. Please try again shortly.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
