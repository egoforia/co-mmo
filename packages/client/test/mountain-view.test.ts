import { describe, expect, it } from 'vitest';
import { WORLD_REGIONS, generateRegion } from '@co-mmo/shared';
import { mountainHides } from '../src/world-scene/mountain-view.ts';

describe('cutting a mountain away', () => {
  const map = generateRegion(WORLD_REGIONS.find((r) => r.id === 'frostpeak')!);
  const tier = map.storeys.find((s) => s.mountain === 'crag-ridge' && s.floor === 1)!;
  const hides = (x: number, y: number, floor = 0) => mountainHides(map, tier, { x, y }, floor);

  it('goes when the player walks in its tunnel or behind it', () => {
    expect(hides(70.5, 84.5)).toBe(true);
    expect(hides(79.5, 70.5)).toBe(true);
    expect(hides(75, 56)).toBe(true);
  });

  it('stays when the player stands in front of its cliffs or well away from it', () => {
    expect(hides(70.5, 104.5)).toBe(false);
    expect(hides(92.5, 95.5)).toBe(false);
    expect(hides(120.5, 120.5)).toBe(false);
    expect(hides(40.5, 80.5)).toBe(false);
  });

  it('keeps the floor the player stands on, and cuts only the tiers above when they would hide them', () => {
    expect(hides(74.5, 97.5, 1)).toBe(false);
    expect(hides(74.5, 65, 1)).toBe(true);
    expect(hides(74.5, 60.5, 1)).toBe(false);
    expect(hides(74.5, 77.5, 3)).toBe(false);
  });
});
