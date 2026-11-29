#!/usr/bin/env node
/**
 * Removes rehearsal "test mode" (the bots) from the codebase, completely.
 *   npm run remove-test-mode && npm run build
 *
 * What it does:
 *  1. Deletes the self-contained folders: test-mode/ and app/api/bots/
 *  2. Deletes every line marked `TEST-MODE` (and any `TEST-MODE:start` … `TEST-MODE:end` block)
 *     in app/, components/, lib/ and README.md
 *  3. Removes this script and its package.json entry
 * Tip: in Backstage → Test, press "End test & reset" first so no bot players are left in the database.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (p) => path.relative(root, p);
const changed = [];

for (const dir of ['test-mode', 'app/api/bots']) {
  const p = path.join(root, dir);
  if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); changed.push(`deleted ${dir}/`); }
}

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p) : /\.(tsx?|css|mjs)$/.test(e.name) ? [p] : [];
});
const files = ['app', 'components', 'lib'].flatMap((d) => walk(path.join(root, d))).concat(path.join(root, 'README.md'));

for (const f of files) {
  const before = fs.readFileSync(f, 'utf8');
  const out = [];
  let skipping = false;
  for (const line of before.split('\n')) {
    if (line.includes('TEST-MODE:start')) { skipping = true; continue; }
    if (line.includes('TEST-MODE:end')) { skipping = false; continue; }
    if (skipping || line.includes('TEST-MODE')) continue;
    out.push(line);
  }
  const after = out.join('\n').replace(/\n{3,}/g, '\n\n');
  if (after !== before) { fs.writeFileSync(f, after); changed.push(`cleaned ${rel(f)}`); }
}

const pkgPath = path.join(root, 'package.json');
const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
if (pkg.scripts?.['remove-test-mode']) { delete pkg.scripts['remove-test-mode']; fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n'); changed.push('cleaned package.json'); }
fs.rmSync(fileURLToPath(import.meta.url));
if (!fs.readdirSync(path.join(root, 'scripts')).length) fs.rmdirSync(path.join(root, 'scripts'));
changed.push('deleted scripts/remove-test-mode.mjs');

console.log(changed.map((c) => '  ' + c).join('\n'));
console.log('\nTest mode removed. Next: npm run build, then commit and push.');
