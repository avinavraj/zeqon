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
const trustProxyHops =
  process.env.TRUST_PROXY_HOPS !== undefined
    ? Number(process.env.TRUST_PROXY_HOPS)
    : process.env.VERCEL
      ? 1
      : 0;
app.set(
  'trust proxy',
  Number.isInteger(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 0
);
app.use(requestTelemetry);
app.use(securityHeaders);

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
      callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Request-Id'],
  })
);

// Tighter global body limit; allow up to 4mb only on avatar upload endpoint
app.use('/api/storage/avatar', express.json({ limit: '4mb' }));
app.use(express.json({ limit: '512kb' }));

const apiGlobalLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  keyPrefix: 'api-global',
  store: 'memory',
});

let lastHealthDb = { checkedAt: 0, connected: false };

app.get('/api/health', apiGlobalLimiter, async (_req: Request, res: Response) => {
  const now = Date.now();
  if (now - lastHealthDb.checkedAt >= 5000) {
    let dbReachable = false;
    if (isDbConfigured()) {
      try {
        await query('SELECT 1');
        dbReachable = true;
      } catch {
        dbReachable = false;
      }
    }
    lastHealthDb = { checkedAt: now, connected: dbReachable };
  }
  res.json({
    ok: true,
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
  if (err?.message === 'Origin not allowed by CORS') {
    res.status(403).json({ error: 'CORS origin rejected.' });
    return;
  }
  if (err?.type === 'entity.too.large') {
    res.status(413).json({ error: 'Payload exceeds allowed size limit.' });
    return;
  }
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Malformed JSON body.' });
    return;
  }
  logEvent('error', 'unhandled_error', {
    requestId: _req.requestId,
    message: err?.message || String(err),
  });
  const safeStatus =
    typeof err?.status === 'number' &&
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status <= 599
      ? err.status
      : 500;
  res.status(safeStatus).json({ error: 'Internal server error.' });
});

export default app;
