import { getPool, isDbConfigured } from './lib/db';
import app from './zeqonApp';

const PORT = Number(process.env.PORT) || 4000;

const server = app.listen(PORT, () => {
  console.log(`Zeqon API listening on http://localhost:${PORT}`);
});

server.requestTimeout = 30_000;
server.headersTimeout = 35_000;
server.keepAliveTimeout = 5_000;

server.on('error', (err) => {
  console.error('Server listen error:', err.message);
  process.exit(1);
});

const shutdown = (signal: string) => {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    if (isDbConfigured()) {
      await getPool().end().catch(() => {});
    }
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
