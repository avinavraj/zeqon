import '../lib/env';
import pg from 'pg';
import { applyPendingMigrations, MIGRATIONS } from '../lib/migrator';
import { formatConnectionString, isLocalDbUrl } from '../lib/db';
import { logEvent } from '../lib/logger';

const { Client } = pg;

async function main() {
  const directRaw =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  const connectionString = formatConnectionString(directRaw);
  if (!connectionString) {
    throw new Error('DATABASE_URL or DATABASE_URL_UNPOOLED is required.');
  }

  const isLocal = isLocalDbUrl(connectionString);

  const client = new Client({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: true },
    connectionTimeoutMillis: 15000,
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
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  logEvent('error', 'migration_failed', {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
