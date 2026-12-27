import { describe, expect, it, vi } from 'vitest';
import Phaser from 'phaser';

// No real tile layers here: a made-up one counts its tints.
vi.mock('phaser', () => ({ default: { Tilemaps: { TilemapLayer: class {} }, TintModes: { MULTIPLY: 0, ADD: 2 } } }));

const { forgetShade, keepDepth, setDepthShade } = await import('../src/world-scene/types.ts');

/** A picture that counts how often it is tinted and made solid. */
function picture(baseTint?: number, keepLook = false) {
  const calls = { tint: [] as number[], clear: 0, alpha: 0 };
  const o = {
    scene: {},
    getData: (key: string) => (key === 'baseTint' ? baseTint : key === 'keepLook' ? keepLook : undefined),
    setTint: (t: number) => calls.tint.push(t),
    clearTint: () => calls.clear++,
    setAlpha: () => calls.alpha++,
  };
  return { o: o as unknown as Phaser.GameObjects.GameObject, calls };
}

describe('floor shade', () => {
  it('shades a picture once, however many frames ask', () => {
    const { o, calls } = picture();
    for (let frame = 0; frame < 60; frame++) setDepthShade(o, 0);
    expect(calls.clear).toBe(1);
    expect(calls.alpha).toBe(1);
  });

  it('shades it again when its floor falls below ours, and back', () => {
    const { o, calls } = picture();
    setDepthShade(o, 0);
    setDepthShade(o, 1);
    setDepthShade(o, 1);
    setDepthShade(o, 0);
    expect(calls.tint).toHaveLength(1);
    expect(calls.clear).toBe(2);
  });

  it('keeps a wall its own tint on our floor', () => {
    const { o, calls } = picture(0xd8dce8);
    setDepthShade(o, 0);
    setDepthShade(o, 0);
    expect(calls.tint).toEqual([0xd8dce8]);
  });

  it('shades it again after something else tinted it', () => {
    const { o, calls } = picture();
    setDepthShade(o, 0);
    forgetShade(o);
    setDepthShade(o, 0);
    expect(calls.clear).toBe(2);
  });
});

describe('the ground of a floor above', () => {
  /** A tile layer that remembers its tint and how it is laid on. */
  function layer() {
    const o = Object.assign(new (Phaser.Tilemaps.TilemapLayer as unknown as new () => object)(), {
      scene: {}, layer: {}, tint: 0xffffff, mode: 0, calls: 0, getData: () => undefined, setAlpha: () => undefined,
      setTint(t: number) { this.tint = t; this.calls++; return this; },
      setTintMode(m: number) { this.mode = m; return this; },
    });
    return { o, ground: o as unknown as Phaser.GameObjects.GameObject };
  }

  it('is lit a step more for each floor up, once, and goes back when we climb to it', () => {
    const { o, ground } = layer();
    setDepthShade(ground, -1);
    const one = o.tint;
    expect(o.mode).toBe(2);
    setDepthShade(ground, -1);
    expect(o.calls).toBe(1);
    setDepthShade(ground, -2);
    expect(o.tint).toBeGreaterThan(one);
    setDepthShade(ground, 0);
    expect(o).toMatchObject({ tint: 0xffffff, mode: 0 });
    setDepthShade(ground, -1);
    setDepthShade(ground, 1);
    expect(o.mode).toBe(0);
    expect(o.tint).toBeLessThan(0xffffff);
  });

  it('is lit alone: what stands on it keeps its look', () => {
    const { o, calls } = picture(0xd8dce8);
    setDepthShade(o, -1);
    expect(calls.tint).toEqual([0xd8dce8]);
  });
});

describe('depth', () => {
  it('is set only when it changes, so a still crowd sorts nothing', () => {
    let sets = 0;
    const o = { depth: 0, setDepth(d: number) { sets++; this.depth = d; return this; } };
    keepDepth(o as never, 5);
    keepDepth(o as never, 5);
    keepDepth(o as never, 6);
    expect(sets).toBe(2);
  });

  it('leaves a contact shadow its own dark tint and see-through alpha on every floor', () => {
    const { o, calls } = picture(undefined, true);
    setDepthShade(o, 0);
    setDepthShade(o, 2);
    expect(calls).toEqual({ tint: [], clear: 0, alpha: 0 });
  });
});

