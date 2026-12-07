import { describe, expect, it } from 'vitest';
import { keptOrNot, MIN_EACH, tuneLimits } from '../src/art-studio/quality-tune.ts';
import type { GroundTry } from '../src/art-studio/try-log.ts';

// What the Owner's verdicts say about the free checks' limits
// (docs/ground-and-water.md, The quality loop): a limit is suggested only
// when the verdicts clearly sort better by it, never changed by itself.

let n = 0;
const tried = (spread: number, verdict: GroundTry['verdict'], picked?: boolean): GroundTry => ({
  id: String(++n), asset: 'woods-pool', at: n, kind: 'water', measures: { spread }, failed: [], ...(verdict ? { verdict } : {}), ...(picked !== undefined ? { picked } : {}),
});
const spreadOf = (tries: GroundTry[]) => tuneLimits(tries).find((l) => l.measure === 'spread')!;

describe('tuning the limits from verdicts', () => {
  it('reads kept and picked as kept, wrong and passed over as turned down, and Close as saying nothing', () => {
    expect(keptOrNot(tried(5, 'keep'))).toBe(true);
    expect(keptOrNot(tried(5, undefined, true))).toBe(true);
    expect(keptOrNot(tried(5, 'wrong'))).toBe(false);
    expect(keptOrNot(tried(5, undefined, false))).toBe(false);
    expect(keptOrNot(tried(5, 'close'))).toBeUndefined();
    expect(keptOrNot(tried(5, undefined))).toBeUndefined();
  });

  it('waits for enough verdicts of each kind', () => {
    const few = [tried(3, 'keep'), tried(20, 'wrong')];
    expect(spreadOf(few)).toMatchObject({ kept: 1, turnedDown: 1, says: expect.stringMatching(`${MIN_EACH} of each`) });
    expect(spreadOf(few).suggest).toBeUndefined();
  });

  it('suggests a stricter limit when the Owner turns down pictures the limit lets through', () => {
    // Kept water is calm (spread 2 to 6); everything at 9 or more was turned down, though the limit allows up to 14.
    const tries = [2, 3, 4, 5, 6].map((s) => tried(s, 'keep')).concat([9, 10, 11, 12, 13].map((s) => tried(s, 'wrong')));
    const got = spreadOf(tries);
    expect(got).toMatchObject({ kept: 5, turnedDown: 5, keptFailed: 0, turnedDownPassed: 5, suggest: 7.5 });
    expect(got.says).toMatch(/disagrees with 5 of your 10 verdicts; 7.5 would disagree with 0/);
  });

  it('keeps quiet when today\'s limit already agrees, or when no limit sorts the verdicts', () => {
    const agree = [2, 3, 4, 5, 6].map((s) => tried(s, 'keep')).concat([15, 16, 17, 18, 19].map((s) => tried(s, 'wrong')));
    expect(spreadOf(agree)).toMatchObject({ says: 'Agrees with all 10 of your verdicts.' });
    expect(spreadOf(agree).suggest).toBeUndefined();
    const mixed = [3, 15, 4, 16, 5].map((s) => tried(s, 'keep')).concat([3, 15, 4, 16, 5].map((s) => tried(s, 'wrong')));
    expect(spreadOf(mixed).suggest).toBeUndefined();
    expect(spreadOf(mixed).says).toMatch(/the look itself decides/);
  });
});
