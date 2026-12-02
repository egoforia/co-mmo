import { describe, expect, it } from 'vitest';
// @ts-expect-error The budget is a plain script with no type declarations.
import { ALLOWED_GROWTH, NEW_FILE_LIMIT, compare } from '../../../scripts/bundle-budget.mjs';

// The client download budget (scripts/bundle-budget.mjs): CI fails when a
// built file grows past its budget, so load time can't creep up unnoticed.
describe('bundle budget', () => {
  it('lets files stay the same, shrink, or grow a little', () => {
    const budget = { 'main.js': 100_000, 'ui.js': 50_000 };
    expect(compare({ 'main.js': 100_000 * (1 + ALLOWED_GROWTH), 'ui.js': 10_000 }, budget)).toEqual([]);
  });

  it('says in plain words which file grew too much', () => {
    const problems = compare({ 'main.js': 120_000 }, { 'main.js': 100_000 });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/main\.js grew from 97\.7 KB to 117\.2 KB gzipped \(\+20%\)/);
  });

  it('lets a small new file in, and stops a big one', () => {
    expect(compare({ 'lazy.js': NEW_FILE_LIMIT }, {})).toEqual([]);
    expect(compare({ 'lazy.js': NEW_FILE_LIMIT + 1 }, {})[0]).toMatch(/lazy\.js is new/);
  });
});
