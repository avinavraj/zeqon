import '../lib/env';
import fs from 'node:fs';
import path from 'node:path';
import { getPool } from '../lib/db';
import { backupAllUsers, BACKUP_SCHEMA_VERSION } from '../modules/workspace/backups.service';

async function main() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.resolve(process.cwd(), '../backups');
  const outPath = path.join(outDir, `zeqon-all-users-${timestamp}.json`);

  try {
    const result = await backupAllUsers('cli-bulk');

    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          app: 'Zeqon',
          schemaVersion: BACKUP_SCHEMA_VERSION,
          backedUpAt: new Date().toISOString(),
          usersProcessed: result.usersProcessed,
          backupsCreated: result.backupsCreated,
          users: result.entries,
        },
        null,
        2
      ),
      'utf8'
    );

    console.log(
      JSON.stringify({
        ok: true,
        usersProcessed: result.usersProcessed,
        backupsCreated: result.backupsCreated,
        file: outPath,
      })
    );
  } finally {
    await getPool().end().catch(() => {});
  }
}

main().catch((err) => {
  console.error('Bulk backup failed:', err);
  process.exit(1);
});
