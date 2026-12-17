import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg, { type Pool, type QueryResult, type QueryResultRow } from 'pg';

const { Pool: PgPool, Client: PgClient } = pg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, '../../sql/schema.sql');

let pool: Pool | null = null;
let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

function formatConnectionString(raw: string | undefined): string {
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
      idleTimeoutMillis: 30000,
    });
    pool.on('error', (err: Error) => {
      console.error('Postgres pool idle error:', err.message);
    });
  }
  return pool;
}

export async function ensureSchema(): Promise<void> {
  if (schemaReady) return;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = fs.readFileSync(SCHEMA_PATH, 'utf8');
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
        await client.query(sql);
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

export async function query<R extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<R>> {
  await ensureSchema();
  return getPool().query<R>(text, params);
}
