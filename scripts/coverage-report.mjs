#!/usr/bin/env node
// Coverage of the files a pull request changed (docs/ci.md, Coverage). Run
// after `npx vitest run --coverage`:
//
//   node scripts/coverage-report.mjs [--base origin/main]
//
// It prints a Markdown table (for the run's summary) of each changed source
// file's line coverage, and a GitHub warning on any changed file under
// LOW_LINES percent, so a change that adds code without tests is seen in
// review. It never fails: coverage is a hint, not a gate.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');

/** Line coverage, %, under which a changed file gets a warning. */
export const LOW_LINES = 50;

/** Rows for the changed source files found in a coverage-summary.json. */
export function rowsFor(summary, changed, base = root) {
  const byFile = new Map(Object.entries(summary).filter(([k]) => k !== 'total').map(([k, v]) => [relative(base, k), v]));
  return changed
    .filter((f) => /^packages\/[^/]+\/src\/.+\.ts$/.test(f))
    .map((f) => {
      const s = byFile.get(f);
      return { file: f, lines: s ? s.lines.pct : 0, covered: s ? s.lines.covered : 0, total: s ? s.lines.total : 0, low: !s || s.lines.pct < LOW_LINES };
    });
}

function main() {
  const i = process.argv.indexOf('--base');
  const base = i > 0 ? process.argv[i + 1] : 'origin/main';
  const file = join(root, 'coverage/coverage-summary.json');
  if (!existsSync(file)) {
    console.log('No coverage summary found; run `npx vitest run --coverage` first.');
    return;
  }
  const summary = JSON.parse(readFileSync(file, 'utf8'));
  let changed = [];
  try {
    changed = execFileSync('git', ['diff', '--name-only', '--diff-filter=AM', `${base}...HEAD`], { cwd: root, encoding: 'utf8' }).split('\n').filter(Boolean);
  } catch {
    console.log(`Could not compare with ${base}; showing the totals only.`);
  }
  const t = summary.total;
  console.log(`## Coverage\n\nAll game code: ${t.lines.pct}% of lines, ${t.branches.pct}% of branches.\n`);
  const rows = rowsFor(summary, changed);
  if (!rows.length) return console.log('This change touches no game source files.');
  console.log('| Changed file | Lines covered | |\n| --- | --- | --- |');
  for (const r of rows) console.log(`| ${r.file} | ${r.lines}% (${r.covered}/${r.total}) | ${r.low ? 'low' : ''} |`);
  for (const r of rows.filter((x) => x.low)) {
    // A GitHub annotation on the file, seen in the pull request's checks.
    console.error(`::warning file=${r.file}::Tests run ${r.lines}% of this file's lines. Consider a test for what this change adds.`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
