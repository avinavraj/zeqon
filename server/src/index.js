import './lib/env.js';
import express from 'express';
import cors from 'cors';
import { isDbConfigured, query } from './lib/db.js';
import { isRealtimeConfigured } from './lib/realtime.js';
import { getStorageBucketName, isStorageConfigured } from './lib/storage.js';
import { authRouter } from './routes/auth.js';
import { apiRouter } from './routes/api.js';
import { storageRouter } from './routes/storage.js';
import { realtimeRouter } from './routes/realtime.js';

const app = express();
const PORT = process.env.PORT || 4000;

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json({ limit: '6mb' }));

app.get('/api/health', async (_req, res) => {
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
    service: 'zeqon-api',
    branch: process.env.NEON_BRANCH || null,
    database: {
      provider: 'neon-postgres',
      configured: isDbConfigured(),
      connected: dbReachable,
    },
    objectStorage: {
      configured: isStorageConfigured(),
      bucket: getStorageBucketName(),
    },
    realtime: {
      configured: isRealtimeConfigured(),
      url: isRealtimeConfigured() ? process.env.NEON_REALTIME_URL : null,
    },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/storage', storageRouter);
app.use('/api/realtime', realtimeRouter);
app.use('/api', apiRouter);

app.listen(PORT, () => {
  console.log(`Zeqon API listening on http://localhost:${PORT}`);
});
