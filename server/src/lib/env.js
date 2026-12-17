import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverDir = path.resolve(__dirname, '../..');
const rootDir = path.resolve(serverDir, '..');

// Load Neon CLI env (.env.local / .env at root or server/) without overwriting explicit env vars.
const candidates = [
  path.join(rootDir, '.env.local'),
  path.join(rootDir, '.env'),
  path.join(serverDir, '.env.local'),
  path.join(serverDir, '.env'),
];

for (const envPath of candidates) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
  }
}
