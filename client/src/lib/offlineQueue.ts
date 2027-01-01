export interface QueuedMutation {
  id: string;
  seq?: number;
  path: string;
  method: string;
  body?: unknown;
  createdAt: number;
  userId?: string;
  attempts?: number;
}

export interface FlushResult {
  flushed: number;
  remaining: number;
  dropped: number;
}

const DB_NAME = 'zeqon_offline_db';
const STORE_NAME = 'mutations';
const DB_VERSION = 1;
const MAX_RETRY_ATTEMPTS = 5;
const MAX_QUEUE_SIZE = 200;

const QUEUEABLE_PREFIXES = [
  '/api/habits',
  '/api/todos',
  '/api/workouts',
  '/api/goals',
  '/api/benchmarks',
  '/api/calibration',
  '/api/focus',
];

const NON_QUEUEABLE_PATHS = new Set([
  '/api/habits/copy-month',
  '/api/benchmarks/copy-month',
  '/api/todos/clear-completed',
]);

let cachedDbPromise: Promise<IDBDatabase | null> | null = null;
let flushInFlight: Promise<FlushResult> | null = null;
let activeOfflineUserId: string | null = null;
let localSeq = 0;

export function setOfflineQueueUserId(userId: string | null): void {
  activeOfflineUserId = userId;
}

export function isQueueableMutation(path: string, method: string): boolean {
  const upper = method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(upper)) return false;
  const cleanPath = path.split('?')[0];
  if (NON_QUEUEABLE_PATHS.has(cleanPath)) return false;
  return QUEUEABLE_PREFIXES.some(
    (prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`)
  );
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (cachedDbPromise) return cachedDbPromise;
  cachedDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onclose = () => {
          cachedDbPromise = null;
        };
        db.onversionchange = () => {
          db.close();
          cachedDbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        cachedDbPromise = null;
        resolve(null);
      };
    } catch {
      cachedDbPromise = null;
      resolve(null);
    }
  });
  return cachedDbPromise;
}

export async function enqueueOfflineMutation(
  entry: Omit<QueuedMutation, 'id' | 'createdAt' | 'userId' | 'attempts' | 'seq'>
): Promise<boolean> {
  if (!activeOfflineUserId) return false;
  const existing = await listOfflineMutations();
  if (existing.length >= MAX_QUEUE_SIZE) return false;
  const db = await openDb();
  if (!db) return false;
  const now = Date.now();
  localSeq += 1;
  const item: QueuedMutation = {
    ...entry,
    userId: activeOfflineUserId,
    attempts: 0,
    seq: localSeq,
    id: `${String(now).padStart(15, '0')}-${String(localSeq).padStart(6, '0')}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: now,
  };
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function updateOfflineMutation(item: QueuedMutation): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function listOfflineMutations(): Promise<QueuedMutation[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = (req.result as QueuedMutation[]) ?? [];
        rows.sort(
          (a, b) =>
            a.createdAt - b.createdAt ||
            (a.seq ?? 0) - (b.seq ?? 0) ||
            a.id.localeCompare(b.id)
        );
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

export async function removeOfflineMutation(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearOfflineMutations(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function runFlush(
  replay: (item: QueuedMutation) => Promise<void>
): Promise<FlushResult> {
  const flushUserId = activeOfflineUserId;
  // Never replay queued mutations while logged out / unauthenticated
  if (!flushUserId) {
    const rest = await listOfflineMutations();
    return { flushed: 0, remaining: rest.length, dropped: 0 };
  }
  const items = await listOfflineMutations();
  let flushed = 0;
  let dropped = 0;
  for (const item of items) {
    // Stop immediately if the user signed out or switched accounts mid-flush
    if (activeOfflineUserId !== flushUserId) {
      break;
    }
    // Drop foreign-user AND untagged mutations if another account is signed in
    if (!item.userId || item.userId !== flushUserId) {
      await removeOfflineMutation(item.id);
      continue;
    }
    try {
      await replay(item);
      await removeOfflineMutation(item.id);
      flushed += 1;
    } catch (err) {
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status: unknown }).status)
          : 0;
      // Preserve queued mutations on network, auth/CSRF, timeout, and rate-limit responses
      if (
        status === 0 ||
        status === 401 ||
        status === 403 ||
        status === 408 ||
        status === 429
      ) {
        break;
      }
      if (status >= 500) {
        const nextAttempts = (item.attempts ?? 0) + 1;
        if (nextAttempts >= MAX_RETRY_ATTEMPTS) {
          await removeOfflineMutation(item.id);
          dropped += 1;
          continue;
        }
        await updateOfflineMutation({ ...item, attempts: nextAttempts });
        // Continue to next item so one failing request doesn't head-of-line block unrelated writes
        continue;
      }
      // Drop non-retryable 4xx validation / conflict errors and report to caller
      await removeOfflineMutation(item.id);
      dropped += 1;
    }
  }
  const rest = await listOfflineMutations();
  return { flushed, remaining: rest.length, dropped };
}

export function flushOfflineMutations(
  replay: (item: QueuedMutation) => Promise<void>
): Promise<FlushResult> {
  if (flushInFlight) return flushInFlight;
  const run = async (): Promise<FlushResult> => {
    // Coordinate across multiple browser tabs via Web Locks when available
    if (
      typeof navigator !== 'undefined' &&
      'locks' in navigator &&
      typeof navigator.locks?.request === 'function'
    ) {
      return navigator.locks.request(
        'zeqon_offline_flush',
        { ifAvailable: true },
        async (lock) => {
          if (!lock) {
            const rest = await listOfflineMutations();
            return { flushed: 0, remaining: rest.length, dropped: 0 };
          }
          return runFlush(replay);
        }
      );
    }
    return runFlush(replay);
  };
  flushInFlight = run().finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}
