#!/usr/bin/env node
// The quick local check while working (docs/ci.md, Checking locally): the same
// checks CI runs, but only on what this branch changed.
//
//   npm run check             changes since origin/main, plus files not committed yet
//   npm run check -- <ref>    changes since another commit or branch
//
// 1. Type check (all of it: a change can break a caller anywhere).
// 2. ESLint on the changed source and test files, with a cache.
// 3. The quality guard (scripts/quality-guard.mjs).
// 4. The tests the change can reach (vitest --changed follows imports).
//
// Before marking a pull request ready, run the full `npm test` and
// `npm run lint` once; CI runs everything in full on every push.

import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ?? 'origin/main';
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' });

/** Files changed since where this branch left `base` (deleted ones too), and files not committed yet. */
function changedFiles() {
  const since = git('merge-base', base, 'HEAD').trim();
  // -z: names come raw (no quoting of non-ASCII names), split on NUL.
  const names = [git('diff', '-z', '--name-only', '--no-renames', since), git('ls-files', '-z', '--others', '--exclude-standard')].join('\0');
  return [...new Set(names.split('\0').filter(Boolean))];
}

/** Files ESLint checks (eslint.config.mjs): TypeScript in a package's src or test. */
const linted = (f) => /^packages\/[^/]+\/(src|test)\/.*\.ts$/.test(f) && !f.endsWith('.d.ts');
/** A change to one of these can change any file's lint result, so all are linted (cached). */
const LINT_WIDE = ['eslint.config.mjs', 'eslint-suppressions.json', 'package-lock.json', 'tsconfig.base.json'];

const changed = changedFiles();
const lintAll = changed.some((f) => LINT_WIDE.includes(f) || /^packages\/[^/]+\/tsconfig\.json$/.test(f));
const toLint = changed.filter((f) => linted(f) && existsSync(resolve(root, f)));
const eslintCache = ['--cache', '--cache-location', 'node_modules/.cache/eslint/'];

const steps = [
  { name: 'Type check', cmd: 'npm', args: ['run', 'typecheck', '--silent'] },
  lintAll
    ? // Without the cache: it doesn't know tsconfig, so a typed rule could keep a stale clean result.
      { name: 'ESLint (all files: its settings changed)', cmd: 'npx', args: ['eslint'] }
    : toLint.length
      ? { name: `ESLint (${toLint.length} changed file${toLint.length === 1 ? '' : 's'})`, cmd: 'npx', args: ['eslint', ...eslintCache, ...toLint] }
      : undefined,
  { name: 'Quality guard', cmd: 'node', args: ['scripts/quality-guard.mjs'] },
  { name: `Tests the change can reach (since ${base})`, cmd: 'npx', args: ['vitest', 'run', '--changed', base, '--passWithNoTests'] },
].filter(Boolean);

console.log(`${changed.length} file${changed.length === 1 ? '' : 's'} changed since ${base}.`);
const results = [];
for (const step of steps) {
  console.log(`\n== ${step.name}`);
  const started = Date.now();
  const r = spawnSync(step.cmd, step.args, { cwd: root, stdio: 'inherit' });
  results.push({ name: step.name, ok: r.status === 0, s: ((Date.now() - started) / 1000).toFixed(1) });
}
console.log('\nCheck summary:');
for (const r of results) console.log(`  ${r.ok ? 'pass' : 'FAIL'}  ${r.s.padStart(6)} s  ${r.name}`);
if (results.some((r) => !r.ok)) process.exit(1);
console.log('\nAll passed. Before marking the pull request ready: npm test and npm run lint once in full.');
