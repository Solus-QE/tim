#!/usr/bin/env node
/**
 * One-shot dev setup for a fresh clone.
 *
 * 1. Ensures a `.env` exists at the repo root (copies from .env.example).
 * 2. Reminds the user to bring up Postgres if not already running.
 * 3. Pushes the Prisma schema.
 * 4. Seeds the demo trader.
 *
 * Idempotent: safe to run multiple times.
 */
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENV = resolve(ROOT, '.env');
const ENV_EXAMPLE = resolve(ROOT, '.env.example');

function step(label, fn) {
  console.log(`\n[setup] ${label}`);
  try {
    fn();
  } catch (err) {
    console.error(`[setup] ✗ ${label}\n${err.message ?? err}`);
    process.exit(1);
  }
  console.log(`[setup] ✓ ${label}`);
}

step('Ensure .env exists', () => {
  if (existsSync(ENV)) {
    console.log('  .env already present, leaving it alone');
    return;
  }
  if (!existsSync(ENV_EXAMPLE)) {
    throw new Error('.env.example not found - cannot bootstrap');
  }
  copyFileSync(ENV_EXAMPLE, ENV);
  console.log('  copied .env.example -> .env');
  console.log('  ! edit .env if your DATABASE_URL or other secrets differ from defaults');
});

step('Push Prisma schema to the database', () => {
  // Will fail loudly if Postgres isn't reachable - that's the right behavior.
  execSync('pnpm db:push', { cwd: ROOT, stdio: 'inherit' });
});

step('Seed the demo trader', () => {
  execSync('pnpm seed:trader', { cwd: ROOT, stdio: 'inherit' });
});

console.log(`
[setup] All set.

Next steps:
  pnpm dev          # start both services (web on :3000, engine on :8000)
  open http://localhost:3000
  open http://localhost:3000/t/demo-quantflow
`);
