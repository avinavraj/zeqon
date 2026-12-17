import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const { Pool, Client } = pg;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_PATH = path.resolve(__dirname, '../../sql/schema.sql');

let pool = null;
let schemaReady = false;
let schemaPromise = null;

function formatConnectionString(raw) {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (url.includes('localhost') || url.includes('127.0.0.1')) return url;
  // Use verify-full for Neon Postgres connections to match pg strict verification cleanly.
  return url.includes('sslmode=require')
    ? url.replace('sslmode=require', 'sslmode=verify-full')
    : url;
}

export function isDbConfigured() {
  return Boolean(process.env.DATABASE_URL && process.env.DATABASE_URL.trim());
}

export function getDbName() {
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

export function getPool() {
  if (!isDbConfigured()) {
    const err = new Error(
      'Neon DATABASE_URL is not configured in .env.local or server/.env'
    );
    err.status = 503;
    throw err;
  }
  if (!pool) {
    const connectionString = formatConnectionString(process.env.DATABASE_URL);
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');
    pool = new Pool({
      connectionString,
      ssl: isLocal ? false : undefined,
      max: 10,
      idleTimeoutMillis: 30000,
    });
    // Prevent unhandled idle socket errors when Neon computes scale to zero.
    pool.on('error', (err) => {
      console.error('Postgres pool idle error:', err.message);
    });
  }
  return pool;
}

export async function ensureSchema() {
  if (schemaReady) return;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const sql = fs.readFileSync(SCHEMA_PATH, 'utf8');
      const directRaw =
        process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
      const directUrl = formatConnectionString(directRaw);
      const isLocal =
        directUrl.includes('localhost') || directUrl.includes('127.0.0.1');

      // Run DDL migrations on a direct (non-pooled) connection per neon-postgres guidance.
      const client = new Client({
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

export async function query(text, params = []) {
  await ensureSchema();
  return getPool().query(text, params);
}
