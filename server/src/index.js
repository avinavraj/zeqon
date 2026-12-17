import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { moduleRouter } from './routes/modules.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'zeqon-api',
    phase: 1,
    database: {
      provider: 'supabase',
      connected: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY),
    },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api', moduleRouter);

app.listen(PORT, () => {
  console.log(`Zeqon API listening on http://localhost:${PORT}`);
});
