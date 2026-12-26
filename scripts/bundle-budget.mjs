#!/usr/bin/env node
// Keeps what a player's browser downloads from creeping up unnoticed
// (docs/ci.md). Run after `npm run build`:
//
//   node scripts/bundle-budget.mjs            check against the budget
//   node scripts/bundle-budget.mjs --update   write today's sizes as the budget
//
// Each script and stylesheet the client build makes is measured gzipped,
// the way a browser downloads it, and compared with scripts/bundle-budget.json.
// It fails when a file grows more than ALLOWED_GROWTH past its budget, or a new
// file is bigger than NEW_FILE_LIMIT. A file that shrank is fine; run --update
// to lock in the smaller size so it can't quietly grow back.

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const DIST = join(root, 'packages/client/dist/assets');
const BUDGET = join(root, 'scripts/bundle-budget.json');

/** How much a file may grow past its budget before the check fails. */
export const ALLOWED_GROWTH = 0.05;
/** Largest gzipped size, in bytes, of a file the budget doesn't know yet. */
export const NEW_FILE_LIMIT = 50_000;

/** Gzipped size of each built .js/.css file, keyed by its name without the content hash. */
export function measure(dir = DIST) {
  const sizes = {};
  for (const file of readdirSync(dir).sort()) {
    const m = /^(.+)-[A-Za-z0-9_-]{8}\.(js|css)$/.exec(file);
    if (!m) continue;
    const key = `${m[1]}.${m[2]}`;
    sizes[key] = (sizes[key] ?? 0) + gzipSync(readFileSync(join(dir, file)), { level: 9 }).length;
  }
  return sizes;
}

/** Compares measured sizes with the budget; returns the problems in plain words. */
export function compare(sizes, budget) {
  const problems = [];
  for (const [key, size] of Object.entries(sizes)) {
    const allowed = budget[key];
    if (allowed === undefined) {
      if (size > NEW_FILE_LIMIT) problems.push(`${key} is new and ${kb(size)} gzipped, over the ${kb(NEW_FILE_LIMIT)} limit for a new file.`);
    } else if (size > allowed * (1 + ALLOWED_GROWTH)) {
      problems.push(`${key} grew from ${kb(allowed)} to ${kb(size)} gzipped (+${pct(size / allowed - 1)}), over the ${pct(ALLOWED_GROWTH)} allowed.`);
    }
  }
  return problems;
}

/**
 * Words only the building kit's 3D shape checks carry
 * (packages/shared/src/building-kit/building.ts, tile-kit/shapes.ts). The game stands houses from
 * flat 2D pieces; the 3D kit is for making art, on the server, and the Owner
 * asked that the game never download it.
 */
export const KIT_3D_MARKERS = ['post meets footing', 'stairs meet floor', 'There is no building piece called'];

/** Built scripts that carry the 3D building kit, in plain words. */
export function kit3dProblems(dir = DIST) {
  const problems = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.js'))) {
    const text = readFileSync(join(dir, file), 'utf8');
    if (KIT_3D_MARKERS.some((m) => text.includes(m))) problems.push(`${file} carries the 3D building kit; import only its plain data (kitHouse, looks, sizes) in the client.`);
  }
  return problems;
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
const pct = (f) => `${Math.round(f * 100)}%`;

function main() {
  if (!existsSync(DIST)) {
    console.error('No client build found. Run `npm run build` first.');
    process.exit(1);
  }
  const sizes = measure();
  if (process.argv.includes('--update')) {
    writeFileSync(BUDGET, `${JSON.stringify(sizes, null, 2)}\n`);
    console.log(`Wrote the budget for ${Object.keys(sizes).length} files to scripts/bundle-budget.json.`);
    return;
  }
  const budget = JSON.parse(readFileSync(BUDGET, 'utf8'));
  for (const [key, size] of Object.entries(sizes)) {
    const was = budget[key];
    console.log(`${key.padEnd(24)} ${kb(size).padStart(10)}${was ? `  (budget ${kb(was)})` : '  (new)'}`);
  }
  const kit3d = kit3dProblems();
  if (kit3d.length) {
    console.error(`\nThe game would download the 3D building kit:\n- ${kit3d.join('\n- ')}`);
    process.exit(1);
  }
  const problems = compare(sizes, budget);
  if (problems.length) {
    console.error(`\nThe client download grew:\n- ${problems.join('\n- ')}`);
    console.error('\nShrink it (split a chunk, lazy-load a page, drop unused code), or if the growth is worth it,');
    console.error('run `node scripts/bundle-budget.mjs --update` and say why in the pull request.');
    process.exit(1);
  }
  console.log('\nThe client download is within its budget.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
