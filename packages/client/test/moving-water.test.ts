import { describe, expect, it, vi } from 'vitest';
import { TILE_PIXELS, Tile } from '@co-mmo/shared';

vi.mock('phaser', () => ({ default: {} }));

const { driftAt, driftSeconds, waterRows } = await import('../src/world-scene/moving-water.ts');

describe('moving water', () => {
  it('keeps only the water of a chunk, and nothing when it has none', () => {
    expect(waterRows([[Tile.Ground, Tile.Water], [Tile.Water, Tile.Rock]])).toEqual([[-1, 0], [0, -1]]);
    expect(waterRows([[Tile.Ground, Tile.Path]])).toBeUndefined();
  });

  it('drifts slowly, about a tile every 8 to 12 seconds, and lava slower', () => {
    const water = driftSeconds('sanctum');
    expect(water).toBeGreaterThanOrEqual(8);
    expect(water).toBeLessThanOrEqual(12);
    expect(driftSeconds('ember-wastes')).toBeGreaterThan(water);
  });

  it('stays inside one tile, so the drifting picture repeats seamlessly', () => {
    for (const s of [0, 3.3, 10, 57.1, 1000]) {
      const at = driftAt(s, 'sanctum');
      for (const v of [...at.main, ...at.faint]) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(TILE_PIXELS);
      }
      expect(at.alpha).toBeGreaterThan(0.1);
      expect(at.alpha).toBeLessThanOrEqual(1 / 3);
    }
  });

  it('comes back to where it started once a whole tile has drifted past', () => {
    expect(driftAt(driftSeconds('sanctum'), 'sanctum').main[0]).toBeCloseTo(0, 6);
  });
});
