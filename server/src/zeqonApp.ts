import './lib/env';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import { isDbConfigured, query } from './lib/db';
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

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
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
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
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

app.get('/api/health', async (_req: Request, res: Response) => {
  let dbReachable = false;
  if (isDbConfigured()) {
    try {
      await query('SELECT 1');
      dbReachable = true;
    } catch {
      dbReachable = false;
    }
  }
  res.json({
    ok: true,
    database: {
      connected: dbReachable,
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
  console.error('Unhandled server error:', err?.message || err);
  res.status(err?.status || 500).json({ error: 'Internal server error.' });
});

export default app;
