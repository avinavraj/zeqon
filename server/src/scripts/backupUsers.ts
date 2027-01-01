import '../lib/env';
import fs from 'node:fs';
import path from 'node:path';
import { getPool, isDbConfigured } from '../lib/db';
import { logEvent } from '../lib/logger';
import { backupAllUsers, BACKUP_SCHEMA_VERSION } from '../modules/workspace/backups.service';

async function main() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.resolve(__dirname, '../../../backups');
  const outPath = path.join(outDir, `zeqon-all-users-${timestamp}.json`);

  try {
    // Write CLI dump without inserting DB user_backups rows (avoids evicting user restore points)
    const result = await backupAllUsers('cli-bulk', { persistInDb: false });

    fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });
    fs.chmodSync(outDir, 0o700);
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
      { encoding: 'utf8', mode: 0o600 }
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
    if (isDbConfigured()) {
      await getPool().end().catch(() => {});
    }
  }
}

main().catch((err) => {
  logEvent('error', 'cli_bulk_backup_failed', {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
