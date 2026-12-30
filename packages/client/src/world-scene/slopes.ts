// Ramps as they are walked: how high whoever is on a slope stands on the
// screen and what they are drawn in front of, so everyone rises along a ramp
// step by step instead of jumping between floors.

import { onSlope, openTile, storeyAt, type OnSlope, type RegionMap } from '@co-mmo/shared';
import { PROJECTION } from '../projection.ts';
import { floorDepthOffset } from './depth.ts';
import { liftAt } from './floor-height.ts';

/** From this near a ramp's top, in tiles, a body reaches up over the floor above, so it is drawn with it. */
const OVER_THE_EDGE = 2;

/**
 * The slope under a spot. Others are drawn a moment behind the floor the
 * server last said, so one just come up or gone down still counts as on the
 * ramp while drawn a little short of its head, or not yet on it.
 */
export function slopeUnder(map: RegionMap, x: number, y: number, floor: number): OnSlope | undefined {
  const here = onSlope(map, x, y, floor);
  if (here) return here;
  const [tx, ty] = [Math.floor(x), Math.floor(y)];
  if (floor && !storeyAt(map, tx, ty, floor)) {
    // One a single tile long may still be a step away, on the ground beside it.
    const near = map.stairways?.find((s) => s.ramp && s.upper === floor && s.width * s.height === 1 && Math.abs(s.x - tx) <= 1 && Math.abs(s.y - ty) <= 1);
    return onSlope(map, x, y, floor - 1) ?? (near && { way: near, up: 0 });
  }
  const left = map.stairways?.find((s) => s.ramp && s.lower === floor && Math.floor(s.top.x) === tx && Math.floor(s.top.y) === ty);
  return left && !openTile(map, tx, ty, floor) ? { way: left, up: 1 } : undefined;
}

/** How far up the screen someone at a spot of a floor stands, in pixels, and the depth they are drawn at (`ox`, `oy`: the land's corner). */
export function standingAt(map: RegionMap, ox: number, oy: number, x: number, y: number, floor: number): { lift: number; depth: number } {
  const slope = slopeUnder(map, x, y, floor);
  const depth = PROJECTION.depth(ox + x, oy + y);
  if (!slope) return { lift: liftAt(map, x, y, floor), depth: floorDepthOffset(floor) + depth };
  const { way, up } = slope;
  const [from, to] = [liftAt(map, way.bottom.x, way.bottom.y, way.lower), liftAt(map, way.top.x, way.top.y, way.upper)];
  const lift = from + (to - from) * up;
  const toTop = (1 - up) * Math.max(way.width, way.height);
  if (toTop < OVER_THE_EDGE) return { lift, depth: floorDepthOffset(way.upper) + depth };
  // In front of the ramp's own picture, which is sorted by its near edges (tile-stand.ts), its shadow too.
  const near = PROJECTION.depth(ox + Math.min(x + 1, way.x + way.width), oy + Math.min(y + 1, way.y + way.height));
  return { lift, depth: floorDepthOffset(way.lower) + near + 3 };
}

/** Where the floor is looked at from: on a ramp's head, which has no floor of its own above, its landing up there. */
export function viewSpot(map: RegionMap, shown: { x: number; y: number }, floor: number): { x: number; y: number } {
  if (!floor || storeyAt(map, Math.floor(shown.x), Math.floor(shown.y), floor)) return shown;
  const slope = slopeUnder(map, shown.x, shown.y, floor);
  return slope?.way.upper === floor ? slope.way.top : shown;
}
