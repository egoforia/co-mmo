import type { RegionMap } from '../world/map.ts';
import type { Heading, Placed, Stairway } from '../floors.ts';

// Walking on ramps. A ramp's slope is walked tile by tile, on its lower
// floor, on and off only at its two ends: nobody steps over its sides. Its
// head, the top tile, belongs to both floors: whoever stands there takes the
// floor they step toward. So a climb never jumps, for players (walkOn, on the
// server and in each browser alike), creatures and people. How high someone
// on it stands is drawn from `onSlope`.

/** One step the way each heading points, in tiles. */
export const HEADING_STEP: Record<Heading, readonly [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

type Ramp = Stairway & { climbs: Heading; ramp: NonNullable<Stairway['ramp']> };

const isRamp = (s: Stairway): s is Ramp => s.ramp !== undefined && s.climbs !== undefined;

/** True when a tile of a floor is one a ramp is walked on: all its tiles below, its head above. */
function carries(s: Ramp, tx: number, ty: number, floor: number): boolean {
  if (floor === s.upper) return s.ramp.head.x === tx && s.ramp.head.y === ty;
  return floor === s.lower && tx >= s.x && ty >= s.y && tx < s.x + s.width && ty < s.y + s.height;
}

/** The ramp whose slope a tile of a floor is part of, if any. */
export function rampOn(map: RegionMap, tx: number, ty: number, floor: number): Stairway | undefined {
  for (const s of map.stairways ?? []) if (isRamp(s) && carries(s, tx, ty, floor)) return s;
  return undefined;
}

/** True when a ramp's side stops a straight step from a tile: it is stepped onto and off only at its foot below and its head above. */
export function rampSide(map: RegionMap, tx: number, ty: number, dx: number, dy: number, floor: number): boolean {
  for (const s of map.stairways ?? []) {
    if (!isRamp(s) || (floor !== s.lower && floor !== s.upper)) continue;
    const from = carries(s, tx, ty, floor);
    if (from === carries(s, tx + dx, ty + dy, floor)) continue;
    // Its end on this floor, and the step off it there.
    const [cx, cy] = HEADING_STEP[s.climbs];
    const [end, ox, oy] = floor === s.lower ? [s.ramp.foot, -cx, -cy] : [s.ramp.head, cx, cy];
    const [ix, iy] = from ? [tx, ty] : [tx + dx, ty + dy];
    const [wx, wy] = from ? [dx, dy] : [-dx, -dy];
    if (ix !== end.x || iy !== end.y || wx !== ox || wy !== oy) return true;
  }
  return false;
}

/** The other floor, for someone standing on a ramp's head who heads for it (`dx`, `dy`); undefined while they stay on theirs. */
export function floorAhead(map: RegionMap, at: Placed, dx: number, dy: number): number | undefined {
  for (const s of map.stairways ?? []) {
    if (!isRamp(s) || Math.floor(at.x) !== s.ramp.head.x || Math.floor(at.y) !== s.ramp.head.y) continue;
    const [cx, cy] = HEADING_STEP[s.climbs];
    const climbing = Math.sign(dx) * cx + Math.sign(dy) * cy;
    if (at.floor === s.lower && climbing > 0) return s.upper;
    if (at.floor === s.upper && climbing < 0) return s.lower;
  }
  return undefined;
}

/** How far over a ramp's ends its walkers' bodies still touch it, in tiles. */
const OVER = 0.5;
/** How far off the middle of a ramp's lane still counts as walking it: a rounding error. */
const LANE = 0.05;

/** True while someone walks a ramp, or steps on or off it at an end: its tiles are solid, and there is no floor round its head. */
export function onRampLane(map: RegionMap, x: number, y: number, floor: number): boolean {
  return (map.stairways ?? []).some((s) => {
    if (!isRamp(s) || (floor !== s.lower && floor !== s.upper)) return false;
    const r = floor === s.upper ? { ...s.ramp.head, width: 1, height: 1 } : s;
    const [mx, my] = [r.x + r.width / 2, r.y + r.height / 2];
    const north = s.climbs === 'north' || s.climbs === 'south';
    return north ? Math.abs(x - mx) < LANE && Math.abs(y - my) <= r.height / 2 + OVER : Math.abs(y - my) < LANE && Math.abs(x - mx) <= r.width / 2 + OVER;
  });
}

/** Where someone walking to `to` leaves the ramp they are on: its landing on their floor; undefined when they are on none, or go no farther than it. */
export function offRamp(map: RegionMap, at: { x: number; y: number }, to: { x: number; y: number }, floor: number): { x: number; y: number } | undefined {
  const s = rampOn(map, Math.floor(at.x), Math.floor(at.y), floor);
  if (!s || carries(s as Ramp, Math.floor(to.x), Math.floor(to.y), floor)) return undefined;
  return floor === s.lower ? s.bottom : s.top;
}

/** Someone's place on a slope: the ramp, and how far up it they are, from 0 (its foot) to 1 (the floor above). */
export interface OnSlope {
  way: Stairway;
  up: number;
}

/** Where on a ramp's slope a point of a floor is, if it is on one. */
export function onSlope(map: RegionMap, x: number, y: number, floor: number): OnSlope | undefined {
  const s = rampOn(map, Math.floor(x), Math.floor(y), floor) as Ramp | undefined;
  if (!s) return undefined;
  const up = { north: (s.y + s.height - y) / s.height, south: (y - s.y) / s.height, east: (x - s.x) / s.width, west: (s.x + s.width - x) / s.width }[s.climbs];
  return { way: s, up: Math.min(1, Math.max(0, up)) };
}
