import { randomUUID } from 'node:crypto';
import type { Database } from './db/connection';
import { HttpError } from './errors';
import { createWorkspace, DocumentRepository } from './documents/repository';
import {
  EMPTY_DOCUMENT,
  importText,
  MAX_IMPORT_BYTES,
  validateContent,
  validateTitle,
  ValidationError,
} from '../shared/content';
import { USERS, type UserId } from '../shared/types';

const cookieName = 'folio_workspace';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const maxBodyBytes = 2 * 1024 * 1024;

async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  if (!request.headers.get('content-type')?.includes('application/json'))
    throw new HttpError(415, 'Send JSON content.');
  if (Number(request.headers.get('content-length')) > maxBodyBytes)
    throw new HttpError(413, 'This request is too large.');
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, 'This request needs a JSON body.');
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > maxBodyBytes) {
      await reader.cancel();
      throw new HttpError(413, 'This request is too large.');
    }
    chunks.push(value);
  }
  const buffer = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(buffer));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'The request contains invalid JSON.');
  }
}

function response(data: unknown, status = 200, headers: HeadersInit = {}): Response {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

export async function handleApi(request: Request, database: Database): Promise<Response> {
  try {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '');
    const method = request.method;
    if (!['GET', 'HEAD'].includes(method)) {
      const origin = request.headers.get('origin');
      const publicHost = request.headers.get('host') ?? url.host;
      const protocol = request.headers.get('x-forwarded-proto') ?? url.protocol.slice(0, -1);
      if (origin && origin !== `${protocol}://${publicHost}`)
        throw new HttpError(403, 'This request must come from Folio.');
    }
    if (path === '/api/health' && method === 'GET') {
      await database.query('SELECT 1');
      return response({ status: 'ok' });
    }
    if (path === '/api/workspaces' && method === 'POST') {
      const workspaceId = await createWorkspace(database);
      return response({ users: USERS }, 201, {
        'Set-Cookie': `${cookieName}=${workspaceId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${url.protocol === 'https:' ? '; Secure' : ''}`,
      });
    }
    const workspaceId = request.headers
      .get('cookie')
      ?.split(';')
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith(`${cookieName}=`))
      ?.slice(cookieName.length + 1);
    if (!workspaceId || !uuid.test(workspaceId))
      throw new HttpError(401, 'Start a demo workspace to continue.', 'NO_WORKSPACE');
    if (
      !(await database.query('SELECT id FROM workspaces WHERE id = $1', [workspaceId])).rows.length
    )
      throw new HttpError(
        401,
        'This workspace is no longer available. Start a new demo.',
        'NO_WORKSPACE',
      );
    const userId = request.headers.get('x-demo-user') ?? 'maya';
    if (!USERS.some((user) => user.id === userId))
      throw new HttpError(400, 'Choose one of the demo accounts.');
    const repository = new DocumentRepository(database, workspaceId, userId as UserId);
    if (path === '/api/session' && method === 'GET') return response({ users: USERS, userId });
    if (path === '/api/documents') {
      if (method === 'GET') return response({ documents: await repository.list() });
      if (method === 'POST') {
        const body = await jsonBody(request);
        return response(
          {
            document: await repository.create(
              validateTitle(body.title ?? 'Untitled document'),
              validateContent(body.content ?? EMPTY_DOCUMENT),
            ),
          },
          201,
        );
      }
    }
    if (path === '/api/import' && method === 'POST') {
      const body = await jsonBody(request);
      if (typeof body.filename !== 'string' || typeof body.text !== 'string')
        throw new HttpError(422, 'Choose a .txt or .md file.');
      if (new TextEncoder().encode(body.text).length > MAX_IMPORT_BYTES)
        throw new HttpError(413, 'Files must be 256 KB or smaller.');
      const imported = importText(body.filename, body.text);
      return response({ document: await repository.create(imported.title, imported.content) }, 201);
    }
    const match = path.match(/^\/api\/documents\/([^/]+)(?:\/(access)(?:\/([^/]+))?)?$/);
    if (match) {
      const [, id, access, target] = match;
      if (!uuid.test(id)) throw new HttpError(404, 'Document not found.');
      if (!access && method === 'GET') return response({ document: await repository.get(id) });
      if (!access && method === 'PUT') {
        const body = await jsonBody(request);
        if (!Number.isInteger(body.revision) || Number(body.revision) < 1)
          throw new HttpError(422, 'A valid document revision is required.');
        return response({
          document: await repository.update(
            id,
            validateTitle(body.title),
            validateContent(body.content),
            body.revision as number,
          ),
        });
      }
      if (access && !target && method === 'GET') return response(await repository.access(id));
      if (access && !target && method === 'PUT') {
        const body = await jsonBody(request);
        if (
          !USERS.some((user) => user.id === body.userId) ||
          !['editor', 'viewer'].includes(String(body.role))
        )
          throw new HttpError(422, 'Choose a demo user and an editor or viewer role.');
        return response(
          await repository.share(id, body.userId as UserId, body.role as 'editor' | 'viewer'),
        );
      }
      if (access && target && method === 'DELETE') {
        if (!USERS.some((user) => user.id === target))
          throw new HttpError(422, 'Unknown demo user.');
        return response(await repository.revoke(id, target as UserId));
      }
    }
    throw new HttpError(404, 'This action is not available.');
  } catch (error) {
    if (error instanceof HttpError)
      return response({ error: error.message, code: error.code }, error.status);
    if (error instanceof ValidationError) return response({ error: error.message }, 422);
    const requestId = randomUUID();
    console.error('Folio API error', {
      requestId,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    return response(
      { error: 'We could not complete that action. Please try again.', requestId },
      500,
    );
  }
}
