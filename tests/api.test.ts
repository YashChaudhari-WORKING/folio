import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { handleApi } from '../server/api';
import { testDatabase } from './helpers/database';
import type { Database } from '../server/db/connection';
import type { Document } from '../shared/types';

let database: Database;
let cookie: string;
const content = {
  type: 'doc',
  content: [
    {
      type: 'heading',
      attrs: { level: 2 },
      content: [{ type: 'text', text: 'A real integration test', marks: [{ type: 'bold' }] }],
    },
  ],
};

async function request(
  path: string,
  {
    method = 'GET',
    user = 'maya',
    body,
    session = cookie,
    headers = {},
  }: {
    method?: string;
    user?: string;
    body?: unknown;
    session?: string;
    headers?: Record<string, string>;
  } = {},
) {
  return handleApi(
    new Request(`http://localhost/api${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Demo-User': user,
        ...(session ? { Cookie: session } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),
    database,
  );
}
async function create(): Promise<Document> {
  const response = await request('/documents', {
    method: 'POST',
    body: { title: 'Test document', content },
  });
  assert.equal(response.status, 201);
  return (await response.json()).document;
}

before(async () => {
  database = await testDatabase();
  const response = await request('/workspaces', { method: 'POST' });
  assert.equal(response.status, 201);
  cookie = response.headers.get('set-cookie')!.split(';')[0];
});
after(async () => {
  await database?.close();
});

describe('documents and persistence', () => {
  it('creates, renames, and reopens a structured document without losing formatting', async () => {
    const document = await create();
    const saved = await request(`/documents/${document.id}`, {
      method: 'PUT',
      body: { title: 'Renamed document', content, revision: document.revision },
    });
    assert.equal(saved.status, 200);
    const reopened = (await (await request(`/documents/${document.id}`)).json()).document;
    assert.equal(reopened.title, 'Renamed document');
    assert.deepEqual(reopened.content, content);
    assert.equal(reopened.revision, 2);
  });
  it('rejects a stale save and preserves the newer version', async () => {
    const document = await create();
    const update = { title: 'First writer', content, revision: document.revision };
    assert.equal(
      (await request(`/documents/${document.id}`, { method: 'PUT', body: update })).status,
      200,
    );
    const stale = await request(`/documents/${document.id}`, {
      method: 'PUT',
      body: { ...update, title: 'Stale writer' },
    });
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).code, 'REVISION_CONFLICT');
    assert.equal(
      (await (await request(`/documents/${document.id}`)).json()).document.title,
      'First writer',
    );
  });
  it('allows exactly one of two competing writes to the same revision', async () => {
    const document = await create();
    const statuses = await Promise.all(
      ['Writer one', 'Writer two'].map((title) =>
        request(`/documents/${document.id}`, {
          method: 'PUT',
          body: { title, content, revision: 1 },
        }).then((response) => response.status),
      ),
    );
    assert.deepEqual(statuses.sort(), [200, 409]);
  });
  it('does not expose documents across reviewer workspaces', async () => {
    const document = await create();
    const other = await request('/workspaces', { method: 'POST' });
    const otherCookie = other.headers.get('set-cookie')!.split(';')[0];
    assert.equal(
      (await request(`/documents/${document.id}`, { session: otherCookie })).status,
      404,
    );
  });
});

describe('sharing is enforced on the server', () => {
  it('requires an explicit grant before another teammate can read a document', async () => {
    const document = await create();
    assert.equal((await request(`/documents/${document.id}`, { user: 'leo' })).status, 404);
    assert.equal(
      (
        await request(`/documents/${document.id}/access`, {
          method: 'PUT',
          body: { userId: 'leo', role: 'editor' },
        })
      ).status,
      200,
    );
    const shared = (await (await request(`/documents/${document.id}`, { user: 'leo' })).json())
      .document;
    assert.equal(shared.role, 'editor');
    const list = (await (await request('/documents', { user: 'leo' })).json())
      .documents as Document[];
    assert.ok(list.some((item) => item.id === document.id && item.role === 'editor'));
    assert.equal(
      (
        await request(`/documents/${document.id}`, {
          method: 'PUT',
          user: 'leo',
          body: { title: 'Edited by Leo', content, revision: 1 },
        })
      ).status,
      200,
    );
  });
  it('lets viewers read but rejects direct write requests', async () => {
    const document = await create();
    await request(`/documents/${document.id}/access`, {
      method: 'PUT',
      body: { userId: 'nina', role: 'viewer' },
    });
    assert.equal((await request(`/documents/${document.id}`, { user: 'nina' })).status, 200);
    assert.equal(
      (
        await request(`/documents/${document.id}`, {
          method: 'PUT',
          user: 'nina',
          body: { title: 'Forbidden change', content, revision: 1 },
        })
      ).status,
      403,
    );
  });
  it('prevents editors from granting, escalating, or revoking access', async () => {
    const document = await create();
    await request(`/documents/${document.id}/access`, {
      method: 'PUT',
      body: { userId: 'leo', role: 'editor' },
    });
    assert.equal(
      (
        await request(`/documents/${document.id}/access`, {
          method: 'PUT',
          user: 'leo',
          body: { userId: 'nina', role: 'editor' },
        })
      ).status,
      403,
    );
    assert.equal(
      (await request(`/documents/${document.id}/access/leo`, { method: 'DELETE', user: 'leo' }))
        .status,
      403,
    );
  });
  it('enforces a downgrade and a revocation immediately', async () => {
    const document = await create();
    for (const role of ['editor', 'viewer'])
      await request(`/documents/${document.id}/access`, {
        method: 'PUT',
        body: { userId: 'leo', role },
      });
    assert.equal(
      (
        await request(`/documents/${document.id}`, {
          method: 'PUT',
          user: 'leo',
          body: { title: 'Cannot save', content, revision: 1 },
        })
      ).status,
      403,
    );
    assert.equal(
      (await request(`/documents/${document.id}/access/leo`, { method: 'DELETE' })).status,
      200,
    );
    assert.equal((await request(`/documents/${document.id}`, { user: 'leo' })).status, 404);
  });
});

describe('validation and file import', () => {
  it('requires a valid workspace and a recognized persona', async () => {
    assert.equal((await request('/documents', { session: '' })).status, 401);
    assert.equal((await request('/documents', { user: 'unknown' })).status, 400);
  });
  it('rejects empty titles and unsafe document nodes', async () => {
    assert.equal(
      (await request('/documents', { method: 'POST', body: { title: ' ' } })).status,
      422,
    );
    assert.equal(
      (
        await request('/documents', {
          method: 'POST',
          body: {
            title: 'Unsafe',
            content: { type: 'doc', content: [{ type: 'script', text: 'alert(1)' }] },
          },
        })
      ).status,
      422,
    );
  });
  it('imports Markdown as editable structured content', async () => {
    const response = await request('/import', {
      method: 'POST',
      body: { filename: 'Launch.md', text: '# Launch\n\n- **Build**\n- Ship' },
    });
    assert.equal(response.status, 201);
    const document = (await response.json()).document;
    assert.equal(document.title, 'Launch');
    assert.equal(document.content.content[0].type, 'heading');
    assert.equal(document.content.content[2].type, 'bulletList');
    assert.deepEqual(document.content.content[2].content[0].content[0].content[0].marks, [
      { type: 'bold' },
    ]);
  });
  it('rejects unsupported and oversized imports', async () => {
    assert.equal(
      (
        await request('/import', {
          method: 'POST',
          body: { filename: 'file.exe', text: 'content' },
        })
      ).status,
      422,
    );
    assert.equal(
      (
        await request('/import', {
          method: 'POST',
          body: { filename: 'file.txt', text: 'x'.repeat(256 * 1024 + 1) },
        })
      ).status,
      413,
    );
  });
  it('rejects cross-origin writes', async () => {
    assert.equal(
      (
        await request('/documents', {
          method: 'POST',
          body: { title: 'Cross-origin' },
          headers: { origin: 'https://other.example' },
        })
      ).status,
      403,
    );
  });
  it('accepts same-origin writes when Next uses an internal request URL', async () => {
    const response = await request('/documents', {
      method: 'POST',
      body: { title: 'Behind a proxy' },
      headers: {
        origin: 'https://folio.example',
        host: 'folio.example',
        'x-forwarded-proto': 'https',
      },
    });
    assert.equal(response.status, 201);
  });
  it('returns a helpful error for malformed JSON', async () => {
    const response = await handleApi(
      new Request('http://localhost/api/documents', {
        method: 'POST',
        headers: { Cookie: cookie, 'Content-Type': 'application/json' },
        body: '{broken',
      }),
      database,
    );
    assert.equal(response.status, 400);
  });
});
