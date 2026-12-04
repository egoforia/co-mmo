import { describe, expect, it, vi } from 'vitest';
import { TILE_PIXELS, Tile } from '@co-mmo/shared';

vi.mock('phaser', () => ({ default: {} }));

const { bendAt, waveSeconds, waterRows } = await import('../src/world-scene/moving-water.ts');

describe('moving water', () => {
  it('keeps only the water of a chunk, and nothing when it has none', () => {
    expect(waterRows([[Tile.Ground, Tile.Water], [Tile.Water, Tile.Rock]])).toEqual([[-1, 0], [0, -1]]);
    expect(waterRows([[Tile.Ground, Tile.Path]])).toBeUndefined();
  });

  it('sways slowly, and lava slower', () => {
    expect(waveSeconds('sanctum')).toBeGreaterThanOrEqual(4);
    expect(waveSeconds('ember-wastes')).toBeGreaterThan(waveSeconds('sanctum'));
  });

  it('bends each row and column only a few pixels', () => {
    for (let s = 0; s < 20; s += 0.7) for (let at = 0; at < TILE_PIXELS; at += 9) for (const across of [false, true]) expect(Math.abs(bendAt(at, s, 'sanctum', across))).toBeLessThanOrEqual(3);
  });

  it('meets itself at the tile edges, so the bent picture still repeats seamlessly', () => {
    for (const s of [0, 1.3, 4.2]) for (const across of [false, true]) expect(bendAt(TILE_PIXELS, s, 'sanctum', across)).toBeCloseTo(bendAt(0, s, 'sanctum', across), 6);
  });

  it('comes back to where it started after a sway', () => {
    expect(bendAt(17, waveSeconds('sanctum') * 5, 'sanctum')).toBeCloseTo(bendAt(17, 0, 'sanctum'), 6);
  });
});
