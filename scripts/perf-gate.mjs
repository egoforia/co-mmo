#!/usr/bin/env node
// The performance gate (docs/ci.md, Performance gate): compares the network
// and combat benches (`npm run netbench`, docs/playtest.md) of a pull request
// with main's, run one after the other on the same machine so the machine's
// own speed cancels out.
//
//   node scripts/perf-gate.mjs <main's netbench-results> <the PR's netbench-results>
//
// It fails on what a player would feel and the bench measures steadily:
// more bytes on the wire, fewer snapshots, longer ticks, skipped snapshots.
// Timings that wobble from run to run (answer times, swings that missed) are
// only reported, with a warning when they look much worse. The report goes to
// stdout as a Markdown table, for the run's summary.

import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * What is compared. `worse` is the direction that hurts players; a change is
 * flagged only when it is past both `ratio` (relative) and `abs` (absolute),
 * so tiny numbers don't trip on noise. `fail: false` only warns.
 */
export const METRICS = [
  { key: 'kbPerPlayer', label: 'KB/s each', worse: 'up', ratio: 0.25, abs: 0.5, fail: true },
  { key: 'hostMbPerSecond', label: 'host MB/s', worse: 'up', ratio: 0.15, abs: 0.02, fail: true },
  { key: 'snapshotsPerSecond', label: 'snaps/s', worse: 'down', ratio: 0.1, abs: 1, fail: true },
  { key: 'tickMs', label: 'tick ms', worse: 'up', ratio: 0.3, abs: 1.5, fail: true },
  { key: 'skippedPerSecond', label: 'skipped/s', worse: 'up', ratio: 0.5, abs: 1, fail: true },
  { key: 'answeredP95', label: 'step answered p95 ms', worse: 'up', ratio: 0.25, abs: 30, fail: false },
  { key: 'gapP95', label: 'gap p95 ms', worse: 'up', ratio: 0.25, abs: 20, fail: false },
];

/**
 * Combat bench: 13 swings a line, so one missed swing moves empty % by 8
 * points. The bench's creature stands still, so every swing lands on main:
 * two or more missed is a held strike that broke.
 */
export const COMBAT_METRICS = [
  { key: 'emptyPct', label: 'empty swings %', worse: 'up', ratio: 0, abs: 10, fail: true },
  { key: 'answeredP95', label: 'strike answered p95 ms', worse: 'up', ratio: 0.25, abs: 40, fail: false },
];

/** Whether `now` is worse than `was` past both thresholds. */
export function worse(metric, was, now) {
  if (!Number.isFinite(was) || !Number.isFinite(now)) return false;
  const delta = metric.worse === 'up' ? now - was : was - now;
  return delta > metric.abs && delta > Math.abs(was) * metric.ratio;
}

/** Compares rows matched by scenario; returns table lines and the problems found. */
export function compareRows(base, head, metrics) {
  const lines = [], failures = [], warnings = [];
  for (const row of head) {
    const old = base.find((b) => b.scenario === row.scenario);
    if (!old) continue;
    for (const m of metrics) {
      const was = old[m.key], now = row[m.key];
      if (was === undefined || now === undefined) continue;
      const bad = worse(m, was, now);
      lines.push(`| ${row.scenario} | ${m.label} | ${was} | ${now} | ${bad ? (m.fail ? 'worse' : 'worse (noisy, not failing)') : ''} |`);
      if (bad) (m.fail ? failures : warnings).push(`${row.scenario}: ${m.label} went from ${was} to ${now}.`);
    }
  }
  return { lines, failures, warnings };
}

/** The newest saved run of each bench in a netbench-results folder. */
function load(dir) {
  const files = readdirSync(dir).sort();
  const newest = (prefix) => files.filter((f) => f.startsWith(prefix) && f.endsWith('.json')).at(-1);
  const net = newest('netbench-'), combat = newest('combat-');
  return {
    rows: net ? JSON.parse(readFileSync(join(dir, net), 'utf8')).rows : [],
    combat: combat ? JSON.parse(readFileSync(join(dir, combat), 'utf8')).results : [],
  };
}

function main() {
  const [baseDir, headDir] = process.argv.slice(2);
  if (!baseDir || !headDir) {
    console.error('Usage: node scripts/perf-gate.mjs <main netbench-results> <PR netbench-results>');
    process.exit(2);
  }
  const base = load(baseDir), head = load(headDir);
  if (!head.rows.length) {
    console.error('The pull request\'s bench saved no results, so there is nothing to compare.');
    process.exit(1);
  }
  const net = compareRows(base.rows, head.rows, METRICS);
  const combat = compareRows(base.combat, head.combat, COMBAT_METRICS);
  const failures = [...net.failures, ...combat.failures];
  const warnings = [...net.warnings, ...combat.warnings];
  console.log('## Performance gate\n');
  console.log(failures.length ? `**${failures.length} measure${failures.length === 1 ? '' : 's'} got worse than main.**\n` : 'Nothing a player feels got worse than main.\n');
  if (warnings.length) console.log(`Noisy measures that looked worse (not failing):\n\n- ${warnings.join('\n- ')}\n`);
  console.log('| Scenario | Measure | main | this PR | |\n| --- | --- | --- | --- | --- |');
  console.log([...net.lines, ...combat.lines].join('\n'));
  if (failures.length) {
    console.error(`\nThe performance gate failed:\n- ${failures.join('\n- ')}`);
    console.error('\nRun `npm run netbench` on main and on this branch to see it locally (docs/playtest.md). If the cost is worth it, say why in the pull request; the Owner decides.');
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
