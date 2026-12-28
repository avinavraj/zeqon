import './lib/env';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { isDbConfigured, query } from './lib/db';
import { logEvent, requestTelemetry } from './lib/logger';
import {
  createRateLimiter,
  getAllowedOrigins,
  securityHeaders,
} from './middleware/security';
import { authRouter } from './routes/auth';
import { workspaceRouter } from './routes/workspace';
import { squadRouter } from './routes/squad';
import { leaderboardRouter } from './routes/leaderboard';
import { storageRouter } from './routes/storage';
import { realtimeRouter } from './routes/realtime';
import { entitiesRouter } from './routes/entities';

export const app = express();

app.disable('x-powered-by');
const trustProxyHops =
  process.env.TRUST_PROXY_HOPS !== undefined
    ? Number(process.env.TRUST_PROXY_HOPS)
    : 1;
app.set(
  'trust proxy',
  Number.isInteger(trustProxyHops) && trustProxyHops >= 0 ? trustProxyHops : 1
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

app.use(express.json({ limit: '4mb' }));
app.use(
  '/api',
  createRateLimiter({
    windowMs: 60 * 1000,
    max: 180,
    keyPrefix: 'api-global',
  })
);

let lastHealthDb = { checkedAt: 0, connected: false };

app.get('/api/health', async (_req: Request, res: Response) => {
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

app.use('/api/auth', authRouter);
app.use('/api/storage', storageRouter);
app.use('/api/realtime', realtimeRouter);
app.use('/api/workspace', workspaceRouter);
app.use('/api/squad', squadRouter);
app.use('/api/leaderboard', leaderboardRouter);
app.use('/api', entitiesRouter);

app.use('/api', (_req: Request, res: Response) => {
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
