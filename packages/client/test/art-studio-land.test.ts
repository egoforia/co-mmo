import { describe, expect, it } from 'vitest';
import { landSpots } from '../src/art-studio/canvas-land.ts';

describe('the Studio canvas in its land', () => {
  it('stands the neighbours off the asset\'s tiles and the player\'s, behind or in front by depth', () => {
    const floor = { left: 0, top: 0, right: 2, bottom: 1 };
    const spots = landSpots(floor);
    expect(spots.map((s) => s.kind)).toEqual(['tree', 'tree', 'tree', 'rock']);
    for (const s of spots) {
      const onAsset = s.x >= floor.left && s.x < floor.right && s.y >= floor.top && s.y < floor.bottom;
      expect(onAsset).toBe(false);
      // The player stands at (-0.5, bottom + 0.5).
      expect(s.x === -0.5 && s.y === floor.bottom + 0.5).toBe(false);
      // In front means drawn after the asset: deeper than its front corner, as the game sorts by depth.
      expect(s.front).toBe(s.x + s.y > floor.right + floor.bottom);
    }
  });
});
