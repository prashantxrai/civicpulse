#!/usr/bin/env node
/**
 * Installs local Git pre-commit hook to keep README.md synced and block accidental secrets.
 */
import fs from 'node:fs';
import path from 'node:path';

const gitHooksDir = path.join(process.cwd(), '.git', 'hooks');
if (!fs.existsSync(gitHooksDir)) {
  console.log('Skipping hook install: .git/hooks directory not present (CI or archive build).');
  process.exit(0);
}

const hookPath = path.join(gitHooksDir, 'pre-commit');
const hookScript = `#!/bin/sh
set -e

export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/$(ls "$HOME/.nvm/versions/node" 2>/dev/null | tail -n 1)/bin:$PATH"

if [ -f "scripts/sync-readme.mjs" ] && command -v node >/dev/null 2>&1; then
  node scripts/sync-readme.mjs
  if ! git diff --quiet -- README.md; then
    git add README.md
  fi
fi

# Prevent accidentally staging real local secrets or env files
staged_envs=$(git diff --cached --name-only | grep -E '(^|/)\\.env($|\\..+)' | grep -v '\\.example$' || true)
if [ -n "$staged_envs" ]; then
  echo "Blocked commit: staged environment file detected ($staged_envs)." >&2
  exit 1
fi
`;

fs.writeFileSync(hookPath, hookScript, { mode: 0o755 });
fs.chmodSync(hookPath, 0o755);
console.log('Installed .git/hooks/pre-commit (auto README sync + secret guard).');
