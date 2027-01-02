import { describe, expect, it } from 'vitest';
import { fadeBuilding } from '../src/world-scene/building-fade.ts';

/** A picture that remembers its alpha and whether it shows. */
function pic() {
  return {
    alpha: 1,
    visible: true,
    setAlpha(a: number) {
      this.alpha = a;
      return this;
    },
    setVisible(v: boolean) {
      this.visible = v;
      return this;
    },
  };
}

type Pic = ReturnType<typeof pic>;
interface Tween {
  targets: Pic[];
  alpha: number;
  onComplete?: () => void;
}

/** Tweens that run only when told to, all the way through. */
function fakeScene() {
  let running: Tween[] = [];
  return {
    tweens: {
      add: (t: Tween) => void running.push(t),
      killTweensOf: (o: Pic) => void (running = running.filter((t) => !t.targets.includes(o))),
    },
    /** Moves every tween halfway: what is fading in and out is neither solid nor gone. */
    half: () => running.forEach((t) => t.targets.forEach((o) => o.setAlpha((o.alpha + t.alpha) / 2))),
    finish: () => {
      const done = running;
      running = [];
      for (const t of done) {
        for (const o of t.targets) o.setAlpha(t.alpha);
        t.onComplete?.();
      }
    },
  };
}

function building(open: boolean) {
  const v = { outside: [pic(), pic()], inside: [pic(), pic()], open, closing: false };
  for (const o of v.outside) o.setAlpha(open ? 0 : 1);
  for (const o of v.inside) o.setAlpha(open ? 1 : 0).setVisible(open);
  return v;
}

const scene = (s: ReturnType<typeof fakeScene>) => s as unknown as Parameters<typeof fadeBuilding>[0];
const faded = (v: ReturnType<typeof building>) => v as unknown as Parameters<typeof fadeBuilding>[1];

describe('opening and closing a building', () => {
  it('keeps the inside solid under the outside while it fades away', () => {
    const s = fakeScene();
    const v = building(false);
    fadeBuilding(scene(s), faded(v), true, false);
    expect(v.open).toBe(true);
    expect(v.inside.every((o) => o.alpha === 1)).toBe(true);
    s.half();
    expect(v.inside.every((o) => o.alpha === 1)).toBe(true);
    s.finish();
    expect(v.outside.every((o) => o.alpha === 0)).toBe(true);
  });

  it('keeps the inside showing until the outside has covered it again', () => {
    const s = fakeScene();
    const v = building(true);
    fadeBuilding(scene(s), faded(v), false, false);
    expect(v.open).toBe(false);
    expect(v.closing).toBe(true);
    s.half();
    expect(v.inside.every((o) => o.alpha === 1 && o.visible)).toBe(true);
    s.finish();
    expect(v.closing).toBe(false);
    expect(v.outside.every((o) => o.alpha === 1)).toBe(true);
    expect(v.inside.every((o) => o.alpha === 0 && !o.visible)).toBe(true);
  });

  it('leaves the inside alone when we walk back in before the outside closed', () => {
    const s = fakeScene();
    const v = building(true);
    fadeBuilding(scene(s), faded(v), false, false);
    s.half();
    fadeBuilding(scene(s), faded(v), true, false);
    expect(v.closing).toBe(false);
    s.finish();
    expect(v.inside.every((o) => o.alpha === 1 && o.visible)).toBe(true);
    expect(v.outside.every((o) => o.alpha === 0)).toBe(true);
  });

  it('cuts straight over when told to', () => {
    const s = fakeScene();
    const v = building(true);
    fadeBuilding(scene(s), faded(v), false, true);
    expect(v.closing).toBe(false);
    expect(v.outside.every((o) => o.alpha === 1)).toBe(true);
    expect(v.inside.every((o) => o.alpha === 0)).toBe(true);
  });
});
