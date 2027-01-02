import './lib/env';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { isDbConfigured, query } from './lib/db';
import { logEvent, requestTelemetry } from './lib/logger';
import {
  createRateLimiter,
  getAllowedOrigins,
  requireAuth,
  securityHeaders,
} from './middleware/security';
import { authRouter } from './modules/auth/auth.routes';
import { benchmarksRouter } from './modules/benchmarks/benchmarks.routes';
import { calibrationRouter } from './modules/calibration/calibration.routes';
import { focusRouter } from './modules/focus/focus.routes';
import { goalsRouter } from './modules/goals/goals.routes';
import { habitsRouter } from './modules/habits/habits.routes';
import { leaderboardRouter } from './modules/leaderboard/leaderboard.routes';
import { profileRouter } from './modules/profile/profile.routes';
import { realtimeRouter } from './modules/realtime/realtime.routes';
import { pillarsRouter, settingsRouter } from './modules/settings/settings.routes';
import { squadRouter } from './modules/squad/squad.routes';
import { storageRouter } from './modules/storage/storage.routes';
import { todosRouter } from './modules/todos/todos.routes';
import { workoutsRouter } from './modules/workouts/workouts.routes';
import { workspaceRouter } from './modules/workspace/workspace.routes';

export const app = express();

app.disable('x-powered-by');
const rawTrustProxyHops = process.env.TRUST_PROXY_HOPS?.trim();
const trustProxyHops =
  rawTrustProxyHops
    ? Number(rawTrustProxyHops)
    : process.env.VERCEL
      ? 1
      : 0;
app.set(
  'trust proxy',
  Number.isInteger(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 0
);
app.use(requestTelemetry);
app.use(securityHeaders);

class CorsOriginError extends Error {
  status = 403;
  constructor() {
    super('Origin not allowed by CORS');
  }
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (getAllowedOrigins().includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new CorsOriginError());
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id'],
  })
);

export function normalizeRequestPath(rawPath: string): string {
  return rawPath.replace(/\/+$/, '') || '/';
}

export function shouldBypassDefaultJsonParser(
  method: string,
  rawPath: string
): boolean {
  return (
    method.toUpperCase() === 'POST' &&
    normalizeRequestPath(rawPath) === '/api/storage/avatar'
  );
}

export function mapUnhandledErrorResponse(err: {
  status?: number;
  type?: string;
}): { status: number; error: string } {
  if (err instanceof CorsOriginError) {
    return { status: 403, error: 'CORS origin rejected.' };
  }
  if (err?.type === 'entity.too.large') {
    return { status: 413, error: 'Payload exceeds allowed size limit.' };
  }
  if (err?.type === 'entity.parse.failed') {
    return { status: 400, error: 'Malformed JSON body.' };
  }
  const safeStatus =
    typeof err?.status === 'number' &&
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status <= 599
      ? err.status
      : 500;
  return {
    status: safeStatus,
    error:
      safeStatus === 503
        ? 'Service temporarily unavailable.'
        : safeStatus >= 400 && safeStatus < 500
          ? 'Request rejected.'
          : 'Internal server error.',
  };
}

// Tighter global body limit; /api/storage/avatar parses up to 4mb only AFTER requireAuth + uploadLimiter
const defaultJsonParser = express.json({ limit: '512kb' });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (shouldBypassDefaultJsonParser(req.method, req.path)) {
    next();
    return;
  }
  defaultJsonParser(req, res, next);
});

const apiGlobalLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  keyPrefix: 'api-global',
  store: 'memory',
});

let lastHealthDb = { checkedAt: 0, connected: false };
let healthCheckInFlight: Promise<boolean> | null = null;

app.get('/api/health', apiGlobalLimiter, async (_req: Request, res: Response) => {
  const now = Date.now();
  if (now - lastHealthDb.checkedAt >= 5000) {
    if (!healthCheckInFlight) {
      healthCheckInFlight = (async () => {
        let dbReachable = false;
        if (isDbConfigured()) {
          try {
            await query('SELECT 1');
            dbReachable = true;
          } catch {
            dbReachable = false;
          }
        }
        lastHealthDb = { checkedAt: Date.now(), connected: dbReachable };
        return dbReachable;
      })().finally(() => {
        healthCheckInFlight = null;
      });
    }
    await healthCheckInFlight;
  }
  res.status(lastHealthDb.connected ? 200 : 503).json({
    ok: lastHealthDb.connected,
    database: {
      connected: lastHealthDb.connected,
    },
    timestamp: new Date().toISOString(),
  });
});

const entityWriteLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  keyPrefix: 'entity-write',
  keyBy: 'user',
  store: 'memory',
});

app.use('/api/auth', authRouter);
app.use('/api/storage', storageRouter);
app.use('/api/realtime', realtimeRouter);
app.use('/api/workspace', workspaceRouter);
app.use('/api/squad', squadRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api/profile', profileRouter);
app.use('/api/todos', requireAuth, entityWriteLimiter, todosRouter);
app.use('/api/habits', requireAuth, entityWriteLimiter, habitsRouter);
app.use('/api/workouts', requireAuth, entityWriteLimiter, workoutsRouter);
app.use('/api/goals', requireAuth, entityWriteLimiter, goalsRouter);
app.use('/api/benchmarks', requireAuth, entityWriteLimiter, benchmarksRouter);
app.use('/api/calibration', requireAuth, entityWriteLimiter, calibrationRouter);
app.use('/api/focus', requireAuth, entityWriteLimiter, focusRouter);
app.use('/api/settings', requireAuth, entityWriteLimiter, settingsRouter);
app.use('/api/pillars', requireAuth, entityWriteLimiter, pillarsRouter);

app.use('/api', apiGlobalLimiter, (_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  const mapped = mapUnhandledErrorResponse(err);
  if (
    !(err instanceof CorsOriginError) &&
    err?.type !== 'entity.too.large' &&
    err?.type !== 'entity.parse.failed'
  ) {
    logEvent('error', 'unhandled_error', {
      requestId: _req.requestId,
      status: mapped.status,
      name: err?.name || 'Error',
    });
  }
  res.status(mapped.status).json({ error: mapped.error });
});

export default app;
