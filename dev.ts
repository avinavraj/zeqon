import { spawn, type ChildProcess } from 'node:child_process';

const children: ChildProcess[] = [
  spawn('npm', ['--prefix', 'server', 'run', 'dev'], { stdio: 'inherit' }),
  spawn('npm', ['--prefix', 'client', 'run', 'dev'], { stdio: 'inherit' }),
];

function shutdown(signal: NodeJS.Signals = 'SIGTERM'): void {
  for (const child of children) {
    if (child.exitCode === null) {
      child.kill(signal);
    }
  }
}

process.on('SIGINT', () => {
  shutdown('SIGINT');
  process.exit(0);
});

process.on('SIGTERM', () => {
  shutdown('SIGTERM');
  process.exit(0);
});

for (const child of children) {
  child.on('exit', (code) => {
    if (code && code !== 0) {
      shutdown('SIGTERM');
      process.exit(code);
    }
  });
}
