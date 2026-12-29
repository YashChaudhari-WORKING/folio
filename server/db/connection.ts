export interface Database {
  query<T extends Record<string, unknown> = Record<string, unknown>>(
    sql: string,
    parameters?: unknown[],
  ): Promise<{ rows: T[] }>;
  close(): Promise<void>;
  transaction<T>(operation: (database: Database) => Promise<T>): Promise<T>;
}

declare global {
  var folioDatabase: Promise<Database> | undefined;
}

export async function openDatabase(): Promise<Database> {
  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import('postgres');
    const client = postgres(process.env.DATABASE_URL, {
      max: 3,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false,
    });
    const wrap = (connection: Pick<typeof client, 'unsafe'>): Database => ({
      async query<T extends Record<string, unknown>>(sql: string, parameters: unknown[] = []) {
        const rows = await connection.unsafe(
          sql,
          parameters as Parameters<typeof client.unsafe>[1],
        );
        return { rows: Array.from(rows) as unknown as T[] };
      },
      close: () => client.end(),
      transaction: (operation) =>
        client.begin((transaction) => operation(wrap(transaction))) as Promise<
          Awaited<ReturnType<typeof operation>>
        >,
    });
    return wrap(client);
  }
  if (process.env.RENDER || process.env.VERCEL)
    throw new Error('DATABASE_URL is required for hosted deployments. Configure Postgres first.');
  const { PGlite } = await import('@electric-sql/pglite');
  const { mkdir } = await import('node:fs/promises');
  await mkdir('.data', { recursive: true });
  const client = new PGlite('.data/postgres');
  await client.waitReady;
  const local: Database = {
    query: (sql, parameters) => client.query(sql, parameters),
    close: () => client.close(),
    transaction: (operation) =>
      client.transaction((transaction) =>
        operation({ ...local, query: (sql, parameters) => transaction.query(sql, parameters) }),
      ),
  };
  return local;
}

export function getDatabase(): Promise<Database> {
  globalThis.folioDatabase ??= openDatabase();
  return globalThis.folioDatabase;
}
