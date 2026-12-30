import { describe, expect, it } from 'vitest';
import { generateRegion, regionDef, walkOn, type Placed } from '@co-mmo/shared';
import { floorDepthOffset, floorLift } from '../src/world-scene/depth.ts';
import { slopeUnder, standingAt, viewSpot } from '../src/world-scene/slopes.ts';

// Walking a ramp on the Crag Ridge: drawn rising step by step, never jumping.

describe('whoever walks a ramp', () => {
  const map = generateRegion(regionDef('frostpeak')!);
  const ramps = map.stairways.filter((s) => s.kind === 'ramp' && s.x >= 60 && s.x <= 92);
  const down = { north: [0, 1], south: [0, -1], east: [-1, 0], west: [1, 0] } as const;

  it.each(ramps.map((r) => [`${r.upper} to ${r.lower} at ${r.x},${r.y}`, r] as const))('goes down from floor %s and back up on an even slope', (_, r) => {
    const [dx, dy] = down[r.climbs!];
    let at: Placed = { ...r.top, floor: r.upper };
    for (const [way, floor] of [[1, r.lower], [-1, r.upper]] as const) {
      let lift = standingAt(map, 0, 0, at.x, at.y, at.floor).lift;
      expect(lift).toBe(floorLift(at.floor));
      for (let i = 0; i < 30; i++) {
        at = walkOn(map, at, dx * way, dy * way);
        const now = standingAt(map, 0, 0, at.x, at.y, at.floor).lift;
        // A tick walks a fifth of a tile: at most its share of the storey.
        expect(Math.abs(now - lift), `tick ${i}`).toBeLessThanOrEqual((160 * 0.2) / Math.max(r.width, r.height) + 1e-6);
        lift = now;
      }
      expect(at.floor).toBe(floor);
      expect(lift).toBe(floorLift(floor));
    }
  });

  it('is drawn in front of the floor above near the top, and on the slope a moment behind the floor they are on', () => {
    const r = ramps.find((s) => s.lower === 0 && s.climbs === 'north')!;
    const head = { x: r.ramp!.head.x + 0.5, y: r.ramp!.head.y + 0.5 };
    expect(standingAt(map, 0, 0, head.x, head.y, 0)).toEqual(standingAt(map, 0, 0, head.x, head.y, 1));
    expect(standingAt(map, 0, 0, head.x, head.y, 0).depth).toBeGreaterThan(floorDepthOffset(1));
    expect(slopeUnder(map, head.x, head.y + 0.6, 1)?.up, 'still on the ground before it').toBe(0);
    expect(slopeUnder(map, head.x - 0.6, head.y, 1)?.up, 'or beside it').toBe(0);
    expect(slopeUnder(map, r.top.x, r.top.y, 0)?.up).toBe(1);
    expect(slopeUnder(map, r.bottom.x, r.bottom.y, 0)).toBeUndefined();
    // The view from the head is its landing's, so the floors do not flicker.
    expect(viewSpot(map, head, 1)).toEqual(r.top);
    expect(viewSpot(map, r.top, 1)).toEqual(r.top);
  });
});
