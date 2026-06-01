import { spawn } from 'node:child_process';

const mode = process.argv[2] === 'start' ? 'start' : 'dev';

const env = {
  ...process.env,
  ENGINE_HOST:
    process.env.ENGINE_HOST || (mode === 'start' ? '0.0.0.0' : '127.0.0.1'),
  ENGINE_RELOAD: process.env.ENGINE_RELOAD || (mode === 'start' ? 'false' : 'true'),
};

const command = process.platform === 'win32' ? 'uv.exe' : 'uv';

const child = spawn(command, ['run', 'python', '-m', 'engine.main'], {
  env,
  stdio: 'inherit',
  shell: false,
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});

child.on('error', (err) => {
  console.error(err);
  process.exit(1);
});
