import { describe, expect, it } from 'vitest';
import type { RegionMap } from '@co-mmo/shared';
import { PlanKeeper, type PlanOf } from '../src/mini-map-keeper.ts';

/** A land, only as much of it as the keeper looks at. */
const land = (id: string) => ({ def: { id } }) as unknown as RegionMap;

/** A keeper whose clock moves 2 ms with each step it does, and whose rests are taken by hand. */
function keeper() {
  let view: PlanOf | undefined = { map: land('woods'), artLoaded: 0 };
  let clock = 0;
  let steps = 0;
  let made = 0;
  let ready = 0;
  const waiting: (() => void)[] = [];
  const kept = new PlanKeeper<PlanOf, string>({
    *make(v, floor) {
      made++;
      for (let i = 0; i < 5; i++) {
        steps++;
        clock += 2;
        yield;
      }
      return [`${v.map.def.id} ${floor} ${v.artLoaded}`];
    },
    view: () => view,
    ready: () => void ready++,
    now: () => clock,
    later: (fn) => void waiting.push(fn),
  });
  return {
    see: (next: PlanOf | undefined) => (view = next),
    plan: (floor = 0) => kept.plan(view!, floor),
    clear: () => kept.clear(),
    go: () => waiting.shift()?.(),
    finish: () => {
      while (waiting.length) waiting.shift()!();
    },
    counts: () => ({ steps, made, ready }),
  };
}

describe('the mini map keeper', () => {
  it('puts a picture together a little at a time, once, and says when it is ready', () => {
    const k = keeper();
    expect(k.plan()).toEqual([]);
    expect(k.counts()).toEqual({ steps: 0, made: 0, ready: 0 });
    k.go();
    expect(k.counts()).toEqual({ steps: 3, made: 1, ready: 0 });
    expect(k.plan()).toEqual([]);
    k.finish();
    expect(k.plan()).toEqual(['woods 0 0']);
    expect(k.counts()).toEqual({ steps: 5, made: 1, ready: 1 });
  });

  it('shows the last picture until the new one is ready when art arrives or the same land is laid out anew', () => {
    const k = keeper();
    k.plan();
    k.finish();
    k.see({ map: land('woods'), artLoaded: 1 });
    expect(k.plan()).toEqual(['woods 0 0']);
    k.finish();
    expect(k.plan()).toEqual(['woods 0 1']);
  });

  it('drops what it was making when the land changes, and never shows one land as another', () => {
    const k = keeper();
    k.plan();
    k.finish();
    k.see({ map: land('woods'), artLoaded: 1 });
    k.plan();
    k.go();
    k.see({ map: land('shore'), artLoaded: 1 });
    expect(k.plan()).toEqual([]);
    k.finish();
    expect(k.plan()).toEqual(['shore 0 1']);
  });

  it('makes one floor after another', () => {
    const k = keeper();
    k.plan(0);
    k.plan(1);
    k.finish();
    expect([k.plan(0), k.plan(1)]).toEqual([['woods 0 0'], []]);
    k.finish();
    expect([k.plan(0), k.plan(1)]).toEqual([['woods 0 0'], ['woods 1 0']]);
  });

  it('stops when the map is closed or the scene is gone', () => {
    const k = keeper();
    k.plan();
    k.go();
    k.clear();
    k.finish();
    expect(k.counts().ready).toBe(0);
    k.plan();
    k.see(undefined);
    k.finish();
    expect(k.counts().ready).toBe(0);
  });
});
