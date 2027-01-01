import { spawn, type ChildProcess } from 'node:child_process';

const children: ChildProcess[] = [
  spawn('npm', ['--prefix', 'server', 'run', 'dev'], {
    stdio: 'inherit',
    detached: process.platform !== 'win32',
  }),
  spawn('npm', ['--prefix', 'client', 'run', 'dev'], {
    stdio: 'inherit',
    detached: process.platform !== 'win32',
  }),
];

let shuttingDown = false;

function shutdown(signal: NodeJS.Signals = 'SIGTERM'): void {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (child.exitCode === null && child.pid) {
      try {
        if (process.platform !== 'win32') {
          process.kill(-child.pid, signal);
        } else {
          child.kill(signal);
        }
      } catch {
        // Process already exited
      }
    }
  }
  setTimeout(() => process.exit(0), 2000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

for (const child of children) {
  child.on('error', (err) => {
    console.error('Failed to spawn dev process:', err.message);
    shutdown('SIGTERM');
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    if (!shuttingDown && (code !== 0 || signal)) {
      shutdown('SIGTERM');
      process.exitCode = code ?? 1;
    }
  });
}
