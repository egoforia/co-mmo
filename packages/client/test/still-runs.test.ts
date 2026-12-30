import { describe, expect, it } from 'vitest';
import { type Still, sortStills, stillRuns, weave } from '../src/world-scene/still-runs.ts';

const VIEW = { left: 0, top: 0, right: 100, bottom: 100 };

/** A still at a depth, on screen unless its left edge says otherwise. */
const still = (depth: number, page = 0, left = 10): Still => ({ left, top: 10, right: left + 10, bottom: 20, depth, page });

/** Things that may lie anywhere, as a tile layer or something turned does. */
const anywhere = (depths: number[]) => depths.map((depth) => ({ depth }));
const at = (depths: number[]) => depths.map((d) => still(d));

describe('still scenery drawn in runs', () => {
  it('draws it all at once when nothing stands between', () => {
    expect(stillRuns(at([1, 2, 3]), [], VIEW)).toEqual([{ before: 0, from: 0, to: 3, page: 0 }]);
    expect(stillRuns(at([1, 2, 3]), anywhere([0]), VIEW)).toEqual([{ before: 1, from: 0, to: 3, page: 0 }]);
  });

  it('breaks off where a walker stands, and nowhere else', () => {
    expect(stillRuns(at([1, 2, 5, 6, 9]), anywhere([3, 4, 7]), VIEW)).toEqual([
      { before: 0, from: 0, to: 2, page: 0 },
      { before: 2, from: 2, to: 4, page: 0 },
      { before: 3, from: 4, to: 5, page: 0 },
    ]);
  });

  it('puts a still before a walker at the very same depth', () => {
    expect(stillRuns(at([3]), anywhere([3]), VIEW)[0]!.before).toBe(0);
  });

  it('breaks off where the pictures come from another page', () => {
    expect(stillRuns([still(1, 0), still(2, 1), still(3, 1)], [], VIEW).map((r) => [r.from, r.to, r.page])).toEqual([[0, 1, 0], [1, 3, 1]]);
  });

  it('leaves out runs with nothing in view, and trims the ends of the others', () => {
    const away = (d: number) => still(d, 0, 500);
    expect(stillRuns([away(1), still(2), away(3), still(4), away(5), away(7)], anywhere([6]), VIEW)).toEqual([{ before: 0, from: 1, to: 4, page: 0 }]);
  });

  it('keeps every still between the things farther and nearer than it, for any scene', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 50; round++) {
      const stills = sortStills(Array.from({ length: 40 }, () => still(Math.floor(random() * 30), Math.floor(random() * 2))));
      const others = Array.from({ length: 12 }, () => Math.floor(random() * 30)).sort((a, b) => a - b);
      const drawn = weave<number | number[]>(others, stillRuns(stills, anywhere(others), VIEW), (run) => stills.slice(run.from, run.to).map((s) => s.depth)).flat();
      expect(drawn).toHaveLength(52);
      expect(drawn).toEqual([...drawn].sort((a, b) => a - b));
    }
  });

  it('goes on past a walker who touches none of it, and stops for one who does', () => {
    const walker = (depth: number, left: number) => ({ depth, box: { left, top: 10, right: left + 5, bottom: 20 } });
    expect(stillRuns(at([1, 2, 5]), [walker(3, 60)], VIEW)).toEqual([{ before: 0, from: 0, to: 3, page: 0 }]);
    expect(stillRuns(at([1, 2, 5]), [walker(3, 12)], VIEW).map((r) => [r.before, r.from, r.to])).toEqual([[0, 0, 2], [1, 2, 3]]);
  });

  it('draws whatever touches in order of depth, for any scene', () => {
    let seed = 11;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const box = () => {
      const [left, top] = [random() * 90, random() * 90];
      return { left, top, right: left + 10, bottom: top + 10 };
    };
    for (let round = 0; round < 50; round++) {
      const stills = sortStills(Array.from({ length: 40 }, () => ({ ...box(), depth: random() * 30, page: Math.floor(random() * 2) })));
      const others = Array.from({ length: 12 }, () => ({ depth: random() * 30, box: box() })).sort((a, b) => a.depth - b.depth);
      const runs = stillRuns(stills, others, VIEW);
      const drawn = weave<{ depth: number; box: typeof VIEW } | { depth: number; box: typeof VIEW }[]>(others, runs, (run) => stills.slice(run.from, run.to).map((s) => ({ depth: s.depth, box: s }))).flat();
      expect(drawn).toHaveLength(52);
      drawn.forEach((b, i) => {
        for (const a of drawn.slice(0, i)) {
          const touch = a.box.right >= b.box.left && a.box.left <= b.box.right && a.box.bottom >= b.box.top && a.box.top <= b.box.bottom;
          if (touch) expect(a.depth).toBeLessThanOrEqual(b.depth);
        }
      });
    }
  });

  it('keeps stills of one depth in the order they came in', () => {
    const [a, b] = [still(4), still(4)];
    expect(sortStills([still(9), a, b]).slice(0, 2)).toEqual([a, b]);
    expect(sortStills([a, b])[0]).toBe(a);
  });
});
