import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openDatabase } from '../server/db/connection.ts';
import { existsSync } from 'node:fs';

for (const filename of ['.env.local', '.env']) {
  if (existsSync(filename)) process.loadEnvFile(filename);
}

const database = await openDatabase();
try {
  await database.query(
    'CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)',
  );
  const directory = join(process.cwd(), 'server/db/migrations');
  for (const filename of (await readdir(directory))
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    if (
      (await database.query('SELECT name FROM migrations WHERE name = $1', [filename])).rows.length
    )
      continue;
    const sql = await readFile(join(directory, filename), 'utf8');
    await database.transaction(async (transaction) => {
      for (const statement of sql
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean))
        await transaction.query(statement);
      await transaction.query('INSERT INTO migrations (name, applied_at) VALUES ($1, $2)', [
        filename,
        new Date().toISOString(),
      ]);
      console.log(`Applied ${filename}`);
    });
  }
  console.log('Database is up to date.');
} finally {
  await database.close();
}
