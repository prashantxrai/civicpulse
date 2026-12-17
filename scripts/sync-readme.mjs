#!/usr/bin/env node
/**
 * Automatically synchronizes README.md counters and the Repository Inventory table
 * with the live files in this repository (pages, API endpoints, cities, tests, and env vars).
 *
 * Usage: node scripts/sync-readme.mjs [--check]
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const CHECK_ONLY = process.argv.includes('--check');

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.next' || entry.name.startsWith('.')) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, predicate, out);
    } else if (predicate(full, entry.name)) {
      out.push(full);
    }
  }
  return out;
}

function appRouteFromFile(appDir, filePath) {
  const relDir = path.relative(appDir, path.dirname(filePath)).replace(/\\/g, '/');
  if (!relDir || relDir === '.') return '/';
  const cleanSegments = relDir
    .split('/')
    .filter((seg) => !(seg.startsWith('(') && seg.endsWith(')')));
  return '/' + cleanSegments.join('/');
}

function collectInventory() {
  const webAppDir = path.join(ROOT, 'apps/web/src/app');
  const pageFiles = walkFiles(webAppDir, (_, name) => name === 'page.tsx');
  const apiFiles = walkFiles(path.join(webAppDir, 'api'), (_, name) => name === 'route.ts');

  const pages = pageFiles
    .map((f) => appRouteFromFile(webAppDir, f))
    .sort((a, b) => (a === '/' ? -1 : b === '/' ? 1 : a.localeCompare(b)));

  const apiRoutes = apiFiles
    .map((f) => appRouteFromFile(webAppDir, f))
    .sort((a, b) => a.localeCompare(b));

  // Extract configured cities from apps/web/src/lib/cities.ts
  const citiesPath = path.join(ROOT, 'apps/web/src/lib/cities.ts');
  const cities = [];
  if (fs.existsSync(citiesPath)) {
    const src = fs.readFileSync(citiesPath, 'utf8');
    const matches = src.matchAll(/name:\s*'([^']+)',\s*\n\s*authority:\s*'([^']+)'/g);
    for (const m of matches) {
      cities.push(`${m[1]} (${m[2]})`);
    }
  }

  // Count E2E tests cleanly from scripts/test-e2e.mjs
  const e2ePath = path.join(ROOT, 'scripts/test-e2e.mjs');
  let readTests = 0;
  let totalTests = 0;
  if (fs.existsSync(e2ePath)) {
    const src = fs.readFileSync(e2ePath, 'utf8');
    const splitIdx = src.indexOf('if (RUN_WRITE_TESTS)');
    const readPart = splitIdx >= 0 ? src.slice(0, splitIdx) : src;
    readTests = (readPart.match(/await test\(/g) || []).length;
    totalTests = (src.match(/await test\(/g) || []).length;
  }

  // Parse documented env variable names from .env.example
  const envExamplePath = path.join(ROOT, '.env.example');
  const envKeys = [];
  if (fs.existsSync(envExamplePath)) {
    const src = fs.readFileSync(envExamplePath, 'utf8');
    for (const line of src.split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=/);
      if (m) envKeys.push(m[1]);
    }
  }

  return { pages, apiRoutes, cities, readTests, totalTests, envKeys };
}

function buildAutoBlock(inv) {
  const pageList = inv.pages.map((p) => `\`${p}\``).join(', ');
  const envList = inv.envKeys.map((k) => `\`${k}\``).join(', ');
  const cityList = inv.cities.length > 0 ? inv.cities.join(', ') : 'Bengaluru (BBMP)';

  return [
    '<!-- AUTO-SYNC:START -->',
    '### Live Repository Inventory *(auto-synced)*',
    '',
    '| Metric | Current Repository State |',
    '|---|---|',
    `| **Web UI Pages** (${inv.pages.length}) | ${pageList} |`,
    `| **Serverless API Endpoints** | \`${inv.apiRoutes.length}\` Next.js App Router handlers (\`/api/*\`) |`,
    `| **Active City Tenants** | \`${inv.cities.length || 1}\` configured tenants — ${cityList} |`,
    `| **Automated E2E Coverage** | \`${inv.readTests}\` read-only production checks · \`${inv.totalTests}\` total full-write & security checks |`,
    `| **Environment Variables** (\`.env.example\`) | ${envList} |`,
    '<!-- AUTO-SYNC:END -->',
  ].join('\n');
}

function syncReadme() {
  const readmePath = path.join(ROOT, 'README.md');
  if (!fs.existsSync(readmePath)) {
    console.error('README.md not found at repository root.');
    process.exit(1);
  }

  const inv = collectInventory();
  const original = fs.readFileSync(readmePath, 'utf8');
  let next = original;

  // Keep inline counts aligned cleanly
  next = next.replace(
    /Next\.js Node\.js API Routes \(\d+ endpoints/g,
    `Next.js Node.js API Routes (${inv.apiRoutes.length} endpoints`
  );
  next = next.replace(
    /# \d+ read-only checks against live production/g,
    `# ${inv.readTests} read-only checks against live production`
  );
  next = next.replace(
    /# Full \d+-test write-lifecycle verification against local server/g,
    `# Full ${inv.totalTests}-test write-lifecycle verification against local server`
  );

  const autoBlock = buildAutoBlock(inv);
  const markerRegex = /<!-- AUTO-SYNC:START -->[\s\S]*?<!-- AUTO-SYNC:END -->/;

  if (markerRegex.test(next)) {
    next = next.replace(markerRegex, autoBlock);
  } else {
    const anchor = '## Technology Stack';
    if (next.includes(anchor)) {
      next = next.replace(anchor, `${autoBlock}\n\n---\n\n${anchor}`);
    } else {
      next = `${next.trimEnd()}\n\n${autoBlock}\n`;
    }
  }

  const changed = next !== original;
  if (CHECK_ONLY) {
    if (changed) {
      console.error('README.md is out of sync with codebase. Run: npm run sync:readme');
      process.exit(1);
    }
    console.log('README.md is in sync.');
    return;
  }

  if (changed) {
    fs.writeFileSync(readmePath, next, 'utf8');
    console.log(`Updated README.md (${inv.pages.length} pages, ${inv.apiRoutes.length} APIs, ${inv.totalTests} E2E tests).`);
  } else {
    console.log(`README.md already in sync (${inv.pages.length} pages, ${inv.apiRoutes.length} APIs, ${inv.totalTests} E2E tests).`);
  }
}

syncReadme();
