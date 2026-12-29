import { describe, expect, it } from 'vitest';
import { type Still, sortStills, stillRuns, weave } from '../src/world-scene/still-runs.ts';

const VIEW = { left: 0, top: 0, right: 100, bottom: 100 };

/** A still at a depth, on screen unless its left edge says otherwise. */
const still = (depth: number, page = 0, left = 10): Still => ({ left, top: 10, right: left + 10, bottom: 20, depth, page });

const at = (depths: number[]) => depths.map((d) => still(d));

describe('still scenery drawn in runs', () => {
  it('draws it all at once when nothing stands between', () => {
    expect(stillRuns(at([1, 2, 3]), [], VIEW)).toEqual([{ before: 0, from: 0, to: 3, page: 0 }]);
    expect(stillRuns(at([1, 2, 3]), [0], VIEW)).toEqual([{ before: 1, from: 0, to: 3, page: 0 }]);
  });

  it('breaks off where a walker stands, and nowhere else', () => {
    expect(stillRuns(at([1, 2, 5, 6, 9]), [3, 4, 7], VIEW)).toEqual([
      { before: 0, from: 0, to: 2, page: 0 },
      { before: 2, from: 2, to: 4, page: 0 },
      { before: 3, from: 4, to: 5, page: 0 },
    ]);
  });

  it('puts a still before a walker at the very same depth', () => {
    expect(stillRuns(at([3]), [3], VIEW)[0]!.before).toBe(0);
  });

  it('breaks off where the pictures come from another page', () => {
    expect(stillRuns([still(1, 0), still(2, 1), still(3, 1)], [], VIEW).map((r) => [r.from, r.to, r.page])).toEqual([[0, 1, 0], [1, 3, 1]]);
  });

  it('leaves out runs with nothing in view, and trims the ends of the others', () => {
    const away = (d: number) => still(d, 0, 500);
    expect(stillRuns([away(1), still(2), away(3), still(4), away(5), away(7)], [6], VIEW)).toEqual([{ before: 0, from: 1, to: 4, page: 0 }]);
  });

  it('keeps every still between the things farther and nearer than it, for any scene', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 50; round++) {
      const stills = sortStills(Array.from({ length: 40 }, () => still(Math.floor(random() * 30), Math.floor(random() * 2))));
      const others = Array.from({ length: 12 }, () => Math.floor(random() * 30)).sort((a, b) => a - b);
      const drawn = weave<number | number[]>(others, stillRuns(stills, others, VIEW), (run) => stills.slice(run.from, run.to).map((s) => s.depth)).flat();
      expect(drawn).toHaveLength(52);
      expect(drawn).toEqual([...drawn].sort((a, b) => a - b));
    }
  });

  it('keeps stills of one depth in the order they came in', () => {
    const [a, b] = [still(4), still(4)];
    expect(sortStills([still(9), a, b]).slice(0, 2)).toEqual([a, b]);
    expect(sortStills([a, b])[0]).toBe(a);
  });
});
