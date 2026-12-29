import { randomUUID } from 'node:crypto';
import type { Database } from '../db/connection';
import { HttpError } from '../errors';
import { SEED_DOCUMENTS } from './seed';
import { plainText, wordCount } from '../../shared/content';
import type { Access, Document, DocumentSummary, RichNode, Role, UserId } from '../../shared/types';

type Row = Record<string, unknown>;
function summary(row: Row): DocumentSummary {
  return {
    id: String(row.id),
    title: String(row.title),
    ownerId: row.owner_id as UserId,
    role: row.role as Role,
    preview: String(row.preview),
    revision: Number(row.revision),
    wordCount: Number(row.word_count),
    memberCount: Number(row.member_count),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const selection = (
  includeContent = false,
) => `SELECT d.id, d.title, d.owner_id, d.preview, d.word_count,
  d.revision, d.created_at, d.updated_at, ${includeContent ? 'd.content,' : ''}
  CASE WHEN d.owner_id = $2 THEN 'owner' ELSE s.role END AS role,
  (SELECT COUNT(*) FROM shares WHERE document_id = d.id) + 1 AS member_count
  FROM documents d LEFT JOIN shares s ON s.document_id = d.id AND s.user_id = $2
  WHERE d.workspace_id = $1 AND (d.owner_id = $2 OR s.user_id = $2)`;

export class DocumentRepository {
  constructor(
    private database: Database,
    private workspaceId: string,
    private userId: UserId,
  ) {}
  async list(): Promise<DocumentSummary[]> {
    return (
      await this.database.query(`${selection()} ORDER BY d.updated_at DESC`, [
        this.workspaceId,
        this.userId,
      ])
    ).rows.map(summary);
  }
  async get(id: string): Promise<Document> {
    const { rows } = await this.database.query(`${selection(true)} AND d.id = $3`, [
      this.workspaceId,
      this.userId,
      id,
    ]);
    if (!rows[0])
      throw new HttpError(404, 'This document is unavailable or has not been shared with you.');
    return { ...summary(rows[0]), content: rows[0].content as RichNode };
  }
  async create(title: string, content: RichNode): Promise<Document> {
    const { rows } = await this.database.query(
      'SELECT COUNT(*) AS count FROM documents WHERE workspace_id = $1',
      [this.workspaceId],
    );
    if (Number(rows[0].count) >= 100)
      throw new HttpError(
        422,
        'This demo workspace has reached its 100-document limit. Start a fresh workspace to keep exploring.',
      );
    const id = randomUUID();
    const now = new Date().toISOString();
    // A text parameter avoids driver-specific JSONB string encoding.
    await this.database.query(
      `INSERT INTO documents (id, workspace_id, owner_id, title, content, preview, word_count, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5::text::jsonb, $6, $7, $8, $8)`,
      [
        id,
        this.workspaceId,
        this.userId,
        title,
        JSON.stringify(content),
        plainText(content).slice(0, 240),
        wordCount(content),
        now,
      ],
    );
    return this.get(id);
  }
  async update(id: string, title: string, content: RichNode, revision: number): Promise<Document> {
    if ((await this.get(id)).role === 'viewer')
      throw new HttpError(403, 'You have view-only access to this document.');
    // Authorize in the write too: a permission change between read and write must take effect.
    const { rows } = await this.database.query(
      `UPDATE documents d SET title = $1, content = $2::text::jsonb, preview = $3,
      word_count = $4, revision = revision + 1, updated_at = $5
      WHERE id = $6 AND workspace_id = $7 AND revision = $8
      AND (owner_id = $9 OR EXISTS (SELECT 1 FROM shares s WHERE s.document_id = d.id AND s.user_id = $9 AND s.role = 'editor'))
      RETURNING id`,
      [
        title,
        JSON.stringify(content),
        plainText(content).slice(0, 240),
        wordCount(content),
        new Date().toISOString(),
        id,
        this.workspaceId,
        revision,
        this.userId,
      ],
    );
    if (!rows.length) {
      if ((await this.get(id)).role === 'viewer')
        throw new HttpError(
          403,
          'Your access changed to view-only. Your draft is still available to download.',
        );
      throw new HttpError(
        409,
        'Someone saved a newer version. Download your draft or load the latest version before continuing.',
        'REVISION_CONFLICT',
      );
    }
    return this.get(id);
  }
  async access(id: string): Promise<Access> {
    const document = await this.get(id);
    const { rows } = await this.database.query(
      'SELECT user_id, role FROM shares WHERE document_id = $1 ORDER BY user_id',
      [id],
    );
    return {
      ownerId: document.ownerId,
      shares: rows.map((row) => ({
        userId: row.user_id as UserId,
        role: row.role as 'editor' | 'viewer',
      })),
    };
  }
  async share(id: string, userId: UserId, role: 'editor' | 'viewer'): Promise<Access> {
    const document = await this.get(id);
    if (document.role !== 'owner')
      throw new HttpError(403, 'Only the owner can change sharing access.');
    if (userId === document.ownerId)
      throw new HttpError(422, 'The document owner already has full access.');
    await this.database.query(
      `INSERT INTO shares (document_id, user_id, role) VALUES ($1, $2, $3)
      ON CONFLICT (document_id, user_id) DO UPDATE SET role = EXCLUDED.role`,
      [id, userId, role],
    );
    return this.access(id);
  }
  async revoke(id: string, userId: UserId): Promise<Access> {
    if ((await this.get(id)).role !== 'owner')
      throw new HttpError(403, 'Only the owner can change sharing access.');
    await this.database.query('DELETE FROM shares WHERE document_id = $1 AND user_id = $2', [
      id,
      userId,
    ]);
    return this.access(id);
  }
}

export async function createWorkspace(database: Database): Promise<string> {
  return database.transaction(async (transaction) => {
    const workspaceId = randomUUID();
    await transaction.query('INSERT INTO workspaces (id, created_at) VALUES ($1, $2)', [
      workspaceId,
      new Date().toISOString(),
    ]);
    for (const seed of SEED_DOCUMENTS) {
      const repository = new DocumentRepository(transaction, workspaceId, seed.ownerId);
      const document = await repository.create(seed.title, seed.content);
      if (seed.shareWith) await repository.share(document.id, seed.shareWith, 'editor');
    }
    return workspaceId;
  });
}
