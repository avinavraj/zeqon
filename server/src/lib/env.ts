import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';

const serverDir = path.resolve(__dirname, '../..');
const rootDir = path.resolve(serverDir, '..');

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
