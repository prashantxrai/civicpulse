import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const services = [
  {
    name: 'AI ',
    color: '\x1b[35m',
    cmd: path.join(root, 'services/ai/.venv/bin/uvicorn'),
    args: ['main:app', '--app-dir', path.join(root, 'services/ai'), '--host', '127.0.0.1', '--port', '8001'],
    cwd: root,
  },
  {
    name: 'API',
    color: '\x1b[36m',
    cmd: 'npm',
    args: ['--prefix', path.join(root, 'apps/api'), 'run', 'start'],
    cwd: root,
  },
  {
    name: 'WEB',
    color: '\x1b[32m',
    cmd: 'npm',
    args: ['--prefix', path.join(root, 'apps/web'), 'run', 'dev'],
    cwd: root,
  },
];

const children = services.map((s) => {
  const child = spawn(s.cmd, s.args, { cwd: s.cwd, stdio: ['ignore', 'pipe', 'pipe'] });
  const prefix = `${s.color}[${s.name}]\x1b[0m `;
  child.stdout.on('data', (d) => process.stdout.write(prefix + d.toString().replace(/\n(?!$)/g, '\n' + prefix)));
  child.stderr.on('data', (d) => process.stderr.write(prefix + d.toString().replace(/\n(?!$)/g, '\n' + prefix)));
  child.on('exit', (code) => {
    console.log(`${prefix}exited with code ${code}`);
  });
  return child;
});

const shutdown = () => {
  for (const c of children) c.kill('SIGTERM');
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
