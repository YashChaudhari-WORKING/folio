import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import type { Database } from '../../server/db/connection';

export async function testDatabase(path?: string): Promise<Database> {
  const client = new PGlite(path);
  await client.waitReady;
  const database: Database = {
    query: (sql, parameters) => client.query(sql, parameters),
    close: () => client.close(),
    transaction: (operation) =>
      client.transaction((transaction) =>
        operation({ ...database, query: (sql, parameters) => transaction.query(sql, parameters) }),
      ),
  };
  await client.exec(
    await readFile(
      new URL('../../server/db/migrations/001_documents.sql', import.meta.url),
      'utf8',
    ),
  );
  return database;
}
