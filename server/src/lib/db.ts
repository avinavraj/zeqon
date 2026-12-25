import { attachDatabasePool } from '@vercel/functions';
import pg, { type Pool, type QueryResult, type QueryResultRow } from 'pg';
import { applyPendingMigrations, isSchemaAtLatest } from './migrator';

const { Pool: PgPool, Client: PgClient } = pg;

let pool: Pool | null = null;
let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

export function formatConnectionString(raw: string | undefined): string {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (url.includes('localhost') || url.includes('127.0.0.1')) return url;
  return url.includes('sslmode=require')
    ? url.replace('sslmode=require', 'sslmode=verify-full')
    : url;
}

export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getDbName(): string {
  const raw = process.env.DATABASE_URL?.trim();
  if (!raw) return 'neondb';
  try {
    const parsed = new URL(raw);
    const name = parsed.pathname.replace(/^\/+/, '');
    return name || 'neondb';
  } catch {
    return 'neondb';
  }
}

export function getPool(): Pool {
  if (!isDbConfigured()) {
    const err = new Error('Database service is not configured.') as Error & {
      status?: number;
    };
    err.status = 503;
    throw err;
  }
  if (!pool) {
    const connectionString = formatConnectionString(process.env.DATABASE_URL);
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');
    pool = new PgPool({
      connectionString,
      ssl: isLocal ? false : undefined,
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
    });
    pool.on('error', (err: Error) => {
      console.error('Postgres pool idle error:', err.message);
    });
    if (process.env.VERCEL) {
      attachDatabasePool(pool);
    }
  }
  return pool;
}

export async function ensureSchema(): Promise<void> {
  if (schemaReady) return;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      try {
        if (await isSchemaAtLatest(getPool())) {
          schemaReady = true;
          return;
        }
      } catch {
        // Fall through to ordered migrations if fast check cannot run
      }

      const directRaw =
        process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
      const directUrl = formatConnectionString(directRaw);
      const isLocal =
        directUrl.includes('localhost') || directUrl.includes('127.0.0.1');

      const client = new PgClient({
        connectionString: directUrl,
        ssl: isLocal ? false : undefined,
      });
      await client.connect();
      try {
        await applyPendingMigrations(client);
        schemaReady = true;
      } finally {
        await client.end();
      }
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  const msg = String(e.message || '');
  return (
    e.code === 'ECONNRESET' ||
    e.code === 'ETIMEDOUT' ||
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes('socket disconnected')
  );
}

export async function query<R extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<R>> {
  await ensureSchema();
  try {
    return await getPool().query<R>(text, params);
  } catch (err) {
    const isReadQuery = /^\s*SELECT\b/i.test(text);
    if (isReadQuery && isTransientDbError(err)) {
      return await getPool().query<R>(text, params);
    }
    throw err;
  }
}
