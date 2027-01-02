import { attachDatabasePool } from '@vercel/functions';
import pg, { type Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';
import { logEvent } from './logger';
import { applyPendingMigrations, isSchemaAtLatest } from './migrator';

const { Pool: PgPool, Client: PgClient } = pg;

let pool: Pool | null = null;
let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

const LOCAL_DB_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isLocalDbUrl(raw: string | undefined): boolean {
  const url = String(raw || '').trim();
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return LOCAL_DB_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function formatConnectionString(raw: string | undefined): string {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (isLocalDbUrl(url)) return url;
  try {
    const parsed = new URL(url);
    const mode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
    // Enforce full TLS verification for remote Postgres connections
    if (!mode || mode === 'require' || mode === 'prefer' || mode === 'allow' || mode === 'disable' || mode === 'no-verify') {
      parsed.searchParams.set('sslmode', 'verify-full');
    }
    return parsed.toString();
  } catch {
    throw new Error('Invalid remote DATABASE_URL format.');
  }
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
    const isLocal = isLocalDbUrl(connectionString);
    pool = new PgPool({
      connectionString,
      ssl: isLocal ? false : { rejectUnauthorized: true },
      max: 10,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
    });
    pool.on('error', (err: Error) => {
      logEvent('error', 'pg_pool_idle_error', { message: err.message });
    });
    if (process.env.VERCEL) {
      attachDatabasePool(pool);
    }
  }
  return pool;
}

export async function ensureSchema(): Promise<void> {
  if (process.env.AUTO_MIGRATE_ON_BOOT !== 'true') return;
  if (schemaReady) return;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      try {
        if (await isSchemaAtLatest(getPool())) {
          schemaReady = true;
          return;
        }
      } catch (err) {
        // Only fall through to DDL migrations on missing-relation errors
        const code = (err as { code?: string })?.code;
        if (code !== '42P01') {
          throw err;
        }
      }

      const directRaw =
        process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
      const directUrl = formatConnectionString(directRaw);
      const isLocal = isLocalDbUrl(directUrl);

      const client = new PgClient({
        connectionString: directUrl,
        ssl: isLocal ? false : { rejectUnauthorized: true },
        connectionTimeoutMillis: 15000,
      });
      await client.connect();
      try {
        await applyPendingMigrations(client);
        schemaReady = true;
      } finally {
        await client.end().catch(() => {});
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
  if (process.env.AUTO_MIGRATE_ON_BOOT === 'true') {
    await ensureSchema();
  }
  try {
    return await getPool().query<R>(text, params);
  } catch (err) {
    const isReadQuery =
      /^\s*SELECT\b/i.test(text) &&
      !/\b(nextval|setval|pg_advisory_lock|pg_advisory_xact_lock|pg_advisory_unlock)\b/i.test(
        text
      );
    if (isReadQuery && isTransientDbError(err)) {
      return await getPool().query<R>(text, params);
    }
    throw err;
  }
}

/**
 * Safe transaction wrapper: guarantees BEGIN, COMMIT, ROLLBACK (never masking
 * the original error), and pool client release on every exit path.
 */
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
  opts?: { isolation?: 'REPEATABLE READ READ ONLY' }
): Promise<T> {
  if (process.env.AUTO_MIGRATE_ON_BOOT === 'true') {
    await ensureSchema();
  }
  const client = await getPool().connect();
  let destroyClient = false;
  try {
    if (opts?.isolation === 'REPEATABLE READ READ ONLY') {
      await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    } else {
      await client.query('BEGIN');
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {
      destroyClient = true;
    });
    throw err;
  } finally {
    client.release(destroyClient);
  }
}

/**
 * Transaction wrapper scoped to a specific user via Postgres session GUC
 * (`app.current_user_id`, transaction-local). Used with Row Level Security
 * policies on all user-owned tables so non-owner / least-privilege DB roles
 * are strictly isolated to a single tenant per transaction.
 */
export async function withRlsUser<T>(
  userId: string,
  fn: (client: PoolClient) => Promise<T>,
  opts?: { isolation?: 'REPEATABLE READ READ ONLY' }
): Promise<T> {
  return withTransaction(async (client) => {
    await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [
      userId,
    ]);
    return fn(client);
  }, opts);
}
