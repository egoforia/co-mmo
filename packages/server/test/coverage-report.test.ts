import { describe, expect, it } from 'vitest';
// @ts-expect-error The report is a plain script with no type declarations.
import { LOW_LINES, rowsFor } from '../../../scripts/coverage-report.mjs';

// The coverage report (scripts/coverage-report.mjs, docs/ci.md): line
// coverage of the source files a pull request changed, flagging low ones.
describe('coverage report', () => {
  const lines = (pct: number, covered: number, total: number) => ({ lines: { pct, covered, total } });
  const summary = {
    total: lines(60, 60, 100),
    '/repo/packages/server/src/region.ts': lines(97.6, 456, 467),
    '/repo/packages/client/src/hud.ts': lines(LOW_LINES - 1, 49, 100),
  };

  it('lists changed game source files only, and flags the low ones', () => {
    const rows = rowsFor(summary, ['packages/server/src/region.ts', 'packages/client/src/hud.ts', 'docs/ci.md', 'packages/server/test/region.test.ts'], '/repo');
    expect(rows.map((r: { file: string; low: boolean }) => [r.file, r.low])).toEqual([['packages/server/src/region.ts', false], ['packages/client/src/hud.ts', true]]);
  });

  it('counts a changed file no test loads at all as uncovered', () => {
    expect(rowsFor(summary, ['packages/shared/src/new.ts'], '/repo')).toEqual([{ file: 'packages/shared/src/new.ts', lines: 0, covered: 0, total: 0, low: true }]);
  });
});
