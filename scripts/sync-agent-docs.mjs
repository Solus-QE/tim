import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const canonicalPath = resolve(root, 'CLAUDE.md');
const mirrorPath = resolve(root, 'AGENTS.md');
const checkOnly = process.argv.includes('--check');

const canonical = readFileSync(canonicalPath);

if (checkOnly) {
  const mirror = readFileSync(mirrorPath);
  if (!canonical.equals(mirror)) {
    console.error(
      'AGENTS.md is out of sync with CLAUDE.md. Run `pnpm agent-docs:sync` after editing CLAUDE.md.',
    );
    process.exit(1);
  }
  console.log('AGENTS.md matches CLAUDE.md.');
} else {
  writeFileSync(mirrorPath, canonical);
  console.log('Synced AGENTS.md from CLAUDE.md.');
}
