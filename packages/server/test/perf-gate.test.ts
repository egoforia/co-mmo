import { describe, expect, it } from 'vitest';
// @ts-expect-error The gate is a plain script with no type declarations.
import { COMBAT_METRICS, METRICS, compareRounds, compareRows, worse } from '../../../scripts/perf-gate.mjs';

// The performance gate (scripts/perf-gate.mjs, docs/ci.md): a pull request's
// benches against main's, failing only on what the bench measures steadily.
const kb = METRICS.find((m: { key: string }) => m.key === 'kbPerPlayer');
const snaps = METRICS.find((m: { key: string }) => m.key === 'snapshotsPerSecond');

describe('performance gate', () => {
  it('needs a change past both the share and the amount', () => {
    expect(worse(kb, 2.5, 2.7)).toBe(false); // +8%: noise
    expect(worse(kb, 0.1, 0.3)).toBe(false); // tripled, but tiny
    expect(worse(kb, 2.6, 3)).toBe(false); // +15%: seen between two runs of the same code
    expect(worse(kb, 8.8, 11.5)).toBe(true);
    expect(worse(snaps, 20, 19.9)).toBe(false);
    expect(worse(snaps, 11.8, 10.9)).toBe(false); // a weak link wobbles
    expect(worse(snaps, 20, 17)).toBe(true);
  });

  it('fails on steady measures and only warns on noisy ones', () => {
    const base = [{ scenario: '40 players', kbPerPlayer: 8.8, answeredP95: 130 }];
    const head = [{ scenario: '40 players', kbPerPlayer: 11.5, answeredP95: 400 }];
    const { failures, warnings } = compareRows(base, head, METRICS);
    expect(failures).toEqual(['40 players: KB/s each went from 8.8 to 11.5.']);
    expect(warnings).toEqual(['40 players: step answered p95 ms went from 130 to 400.']);
  });

  it('fails on two or more missed swings, and only warns on slower answers', () => {
    const missed = (emptyPct: number) => compareRows([{ scenario: 'combat, mobile', emptyPct: 0 }], [{ scenario: 'combat, mobile', emptyPct }], COMBAT_METRICS).failures;
    expect(missed(8)).toEqual([]); // one swing
    expect(missed(15)).toEqual(['combat, mobile: empty swings % went from 0 to 15.']);
    const slow = compareRows([{ scenario: 'combat, mobile', answeredP95: 320 }], [{ scenario: 'combat, mobile', answeredP95: 500 }], COMBAT_METRICS);
    expect(slow.failures).toEqual([]);
    expect(slow.warnings).toHaveLength(1);
  });

  it('fails a measure only when every round found it worse', () => {
    const main = [{ scenario: 'monsters', tickMs: 3.5, snapshotsPerSecond: 19.9 }];
    // A slow minute on the shared machine in round 1 only, then a real loss in both rounds.
    const slowOnce = compareRounds([main, main], [[{ scenario: 'monsters', tickMs: 6.2, snapshotsPerSecond: 19.9 }], [{ scenario: 'monsters', tickMs: 3.6, snapshotsPerSecond: 19.9 }]], METRICS);
    expect(slowOnce.failures).toEqual([]);
    const steady = compareRounds([main, main], [[{ scenario: 'monsters', tickMs: 3.5, snapshotsPerSecond: 15 }], [{ scenario: 'monsters', tickMs: 3.5, snapshotsPerSecond: 16 }]], METRICS);
    expect(steady.failures).toEqual(['monsters: snaps/s went from 19.9 to 16.']);
  });
});
