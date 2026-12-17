import fs from 'node:fs';
import path from 'node:path';

// On Vercel, runtime environment variables are injected directly by the platform.
if (!process.env.VERCEL) {
  const serverDir = path.resolve(__dirname, '../..');
  const rootDir = path.resolve(serverDir, '..');
  const candidates = [
    path.join(rootDir, '.env.local'),
    path.join(rootDir, '.env'),
    path.join(serverDir, '.env.local'),
    path.join(serverDir, '.env'),
  ];

  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  }
}
