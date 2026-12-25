import '../lib/env';
import pg from 'pg';
import { applyPendingMigrations, MIGRATIONS } from '../lib/migrator';
import { formatConnectionString } from '../lib/db';

const { Client } = pg;

async function main() {
  const directRaw =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  const connectionString = formatConnectionString(directRaw);
  if (!connectionString) {
    throw new Error('DATABASE_URL or DATABASE_URL_UNPOOLED is required.');
  }

  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');

  const client = new Client({
    connectionString,
    ssl: isLocal ? false : undefined,
  });

  await client.connect();
  try {
    const applied = await applyPendingMigrations(client);
    const totalRes = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM schema_migrations`
    );
    console.log(
      JSON.stringify({
        ok: true,
        newlyApplied: applied,
        totalApplied: Number(totalRes.rows[0]?.count ?? 0),
        definedMigrations: MIGRATIONS.length,
      })
    );
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
