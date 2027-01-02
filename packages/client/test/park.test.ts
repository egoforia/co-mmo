import { describe, expect, it } from 'vitest';
import { Parking, isScenery, markScenery, sortNearly } from '../src/world-scene/park.ts';

// Hidden or far-off scenery leaves the display list and comes back when shown
// or near, keeping equal depths in first-drawn order (world-scene/park.ts).

type Obj = { name: string; _depth: number; visible: boolean; scene: object | undefined; displayList: unknown; parentContainer?: unknown };

/** Shown and hidden through an accessor, as Phaser's objects are. */
class Fake {
  _depth = 0;
  displayList: unknown;
  scene: object | undefined = {};
  private on = true;
  constructor(readonly name: string) {}
  get visible(): boolean { return this.on; }
  set visible(value: boolean) { this.on = value; }
}

function fakeList(names: string[]) {
  const list = {
    list: [] as Obj[],
    sortChildrenFlag: false,
    queueDepthSort() { this.sortChildrenFlag = true; },
    addCallback(o: Obj) { o.displayList = list; },
    sortByDepth: (a: Obj, b: Obj) => a._depth - b._depth,
    depthSort() {
      if (!this.sortChildrenFlag) return;
      this.list.sort((a, b) => this.sortByDepth(a, b));
      this.sortChildrenFlag = false;
    },
  };
  for (const name of names) list.list.push(Object.assign(new Fake(name), { displayList: list }));
  return list;
}

const names = (l: { list: Obj[] }) => l.list.map((o) => o.name);

describe('setting scenery aside', () => {
  it('marks only scenery outside containers', () => {
    const a = { parentContainer: undefined } as never;
    const b = { parentContainer: {} } as never;
    markScenery([a, b]);
    expect(isScenery(a)).toBe(true);
    expect(isScenery(b)).toBe(false);
    expect(isScenery({} as never)).toBe(false);
  });

  it('takes set-aside objects out in one pass and puts back a shown one in first-drawn order', () => {
    const l = fakeList(['a', 'b', 'c', 'd']);
    const p = new Parking(l as never, 2);
    const [a, b, c] = l.list as [Obj, Obj, Obj];
    b.visible = false;
    p.park(b as never, false);
    p.park(c as never, true);
    p.settle();
    expect(names(l)).toEqual(['a', 'd']);
    expect(b.displayList).toBe(null);
    expect(p.count).toBe(2);
    // Shown again, and near: back, in its place among equal depths.
    b.visible = true;
    p.review(() => true, 1);
    l.depthSort();
    expect(names(l)).toEqual(['a', 'b', 'd']);
    expect(b.displayList).toBe(l);
    // The far one comes back only when its slice judges it near.
    p.review(() => true, 'all');
    l.depthSort();
    expect(names(l)).toEqual(['a', 'b', 'c', 'd']);
    expect(p.count).toBe(0);
    expect(a.displayList).toBe(l);
  });

  it('puts a shown object back in its place at once, before the frame draws', () => {
    // Phaser sorts the list before the culling looks: whatever comes back must not wait for the next sort.
    const l = fakeList(['floor', 'wall', 'roof']);
    l.list.forEach((o, i) => (o._depth = i));
    const p = new Parking(l as never, 1);
    const wall = l.list[1]!;
    wall.visible = false;
    p.park(wall as never, false);
    p.settle();
    wall.visible = true;
    p.review(() => true, 0);
    expect(names(l)).toEqual(['floor', 'wall', 'roof']);
  });

  it('forgets destroyed objects and keeps far ones that were hidden until shown', () => {
    const l = fakeList(['a', 'b']);
    const p = new Parking(l as never, 2);
    const [a, b] = l.list as [Obj, Obj];
    p.park(a as never, true);
    p.park(b as never, true);
    p.settle();
    a.scene = undefined;
    b.visible = false;
    p.review(() => true, 'all');
    expect(p.count).toBe(1);
    expect(names(l)).toEqual([]);
    b.visible = true;
    p.review(() => true, 'all');
    expect(names(l)).toEqual(['b']);
  });
  it('keeps what is shown and hidden again before the next frame set aside', () => {
    const l = fakeList(['a', 'b']);
    const p = new Parking(l as never, 2);
    const a = l.list[0]!;
    a.visible = false;
    p.park(a as never, false);
    p.settle();
    a.visible = true;
    a.visible = false;
    p.review(() => true, 0);
    expect(names(l)).toEqual(['b']);
    a.visible = true;
    p.review(() => true, 0);
    l.depthSort();
    expect(names(l)).toEqual(['a', 'b']);
  });

  it('looks at a far object only in its own slice', () => {
    const l = fakeList(['a', 'b']);
    const p = new Parking(l as never, 2);
    for (const o of [...l.list]) p.park(o as never, true);
    p.settle();
    const looked: string[] = [];
    const look = (o: unknown) => { looked.push((o as Obj).name); return false; };
    p.review(look, 0);
    expect(looked).toEqual(['a']);
    p.review(look, 1);
    expect(looked).toEqual(['a', 'b']);
  });
});

describe('sorting a nearly sorted list', () => {
  it('gives the same order as a full sort, for a few moves and for many', () => {
    let seed = 11;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const before = (a: { d: number; r: number }, b: { d: number; r: number }) => a.d - b.d || a.r - b.r;
    for (const moved of [0, 3, 40, 400]) {
      const list = Array.from({ length: 400 }, (_, r) => ({ d: Math.floor(r / 3), r }));
      for (let n = 0; n < moved; n++) list[Math.floor(rand() * list.length)]!.d = Math.floor(rand() * 140);
      const full = [...list].sort(before);
      sortNearly(list, before);
      expect(list).toEqual(full);
    }
  });
});
