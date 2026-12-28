import { isBlocking, tileAt, type RegionMap } from '../world/map.ts';
import type { Heading, Placed, Stairway } from '../floors.ts';

// Walking on ramps. A ramp's slope is walked tile by tile, on its lower
// floor, on and off only at its two ends: nobody steps over its sides. One a
// single tile long is stepped onto and off over its sides too. Its head, the top tile, belongs to both floors: whoever stands there takes the
// floor they step toward. So a climb never jumps, for players (walkOn, on the
// server and in each browser alike), creatures and people. How high someone
// on it stands is drawn from `onSlope`.

/** One step the way each heading points, in tiles. */
export const HEADING_STEP: Record<Heading, readonly [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

type Ramp = Stairway & { climbs: Heading; ramp: NonNullable<Stairway['ramp']> };

const isRamp = (s: Stairway): s is Ramp => s.ramp !== undefined && s.climbs !== undefined;

/** True for a ramp a single tile long, stepped onto from any side. */
const isShort = (s: Stairway) => s.width === 1 && s.height === 1;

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

/** True when someone can stand on a tile of a floor, on the ground or a ramp. */
const openTile = (map: RegionMap, tx: number, ty: number, floor: number) => !isBlocking(tileAt(map, tx + 0.5, ty + 0.5, floor)) || rampOn(map, tx, ty, floor) !== undefined;

/**
 * True when a ramp's side stops a straight step from a tile: it is stepped
 * onto and off only at its foot below and its head above. One a single tile
 * long stops only what would go through its tall back below or off its low
 * end above, and bodies wider than it (`width`).
 */
export function rampSide(map: RegionMap, tx: number, ty: number, { dx, dy }: { dx: number; dy: number }, floor: number, width = 1): boolean {
  for (const s of map.stairways ?? []) {
    if (!isRamp(s) || (floor !== s.lower && floor !== s.upper)) continue;
    const from = carries(s, tx, ty, floor);
    if (from === carries(s, tx + dx, ty + dy, floor)) continue;
    // Its end on this floor, and the step off it there.
    const [cx, cy] = HEADING_STEP[s.climbs];
    const [end, ox, oy] = floor === s.lower ? [s.ramp.foot, -cx, -cy] : [s.ramp.head, cx, cy];
    const [ix, iy] = from ? [tx, ty] : [tx + dx, ty + dy];
    const [wx, wy] = from ? [dx, dy] : [-dx, -dy];
    if (isShort(s) && width === 1) {
      if (wx === -ox && wy === -oy) return true;
      continue;
    }
    if (ix !== end.x || iy !== end.y || wx !== ox || wy !== oy) return true;
  }
  return false;
}

/**
 * The other floor, for someone standing on a ramp's head who heads for it
 * (`dx`, `dy`); undefined while they stay on theirs. Heading off over the
 * side of a short one, that is the floor there is to step onto there.
 */
export function floorAhead(map: RegionMap, at: Placed, dx: number, dy: number): number | undefined {
  for (const s of map.stairways ?? []) {
    if (!isRamp(s) || Math.floor(at.x) !== s.ramp.head.x || Math.floor(at.y) !== s.ramp.head.y) continue;
    const [cx, cy] = HEADING_STEP[s.climbs];
    const climbing = Math.sign(dx) * cx + Math.sign(dy) * cy;
    if (at.floor === s.lower && climbing > 0) return s.upper;
    if (at.floor === s.upper && climbing < 0) return s.lower;
    if (climbing === 0 && isShort(s) && (dx !== 0 || dy !== 0) && (at.floor === s.lower || at.floor === s.upper)) {
      const other = at.floor === s.lower ? s.upper : s.lower;
      const beside = (floor: number) => openTile(map, s.x + Math.sign(dx), s.y + Math.sign(dy), floor);
      if (!beside(at.floor) && beside(other)) return other;
    }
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
    if (isShort(s)) return Math.abs(x - s.x - 0.5) <= 0.5 + OVER && Math.abs(y - s.y - 0.5) <= 0.5 + OVER;
    const r = floor === s.upper ? { ...s.ramp.head, width: 1, height: 1 } : s;
    const [mx, my] = [r.x + r.width / 2, r.y + r.height / 2];
    const north = s.climbs === 'north' || s.climbs === 'south';
    return north ? Math.abs(x - mx) < LANE && Math.abs(y - my) <= r.height / 2 + OVER : Math.abs(y - my) < LANE && Math.abs(x - mx) <= r.width / 2 + OVER;
  });
}

/** Where someone walking to `to` leaves the ramp they are on: its landing on their floor; undefined when they are on none, go no farther than it, or may step off it anywhere. */
export function offRamp(map: RegionMap, at: { x: number; y: number }, to: { x: number; y: number }, floor: number): { x: number; y: number } | undefined {
  const s = rampOn(map, Math.floor(at.x), Math.floor(at.y), floor);
  if (!s || carries(s as Ramp, Math.floor(to.x), Math.floor(to.y), floor)) return undefined;
  if (floor === s.upper) return s.top;
  return isShort(s) ? undefined : s.bottom;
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
  const level = isShort(s) ? besideLevel(map, s, x, y, floor) : undefined;
  const middle = Math.min(1, Math.max(0, up));
  if (level === undefined) return { way: s, up: middle };
  // Over a side of a short ramp the way evens out to the floor there, so nobody jumps on or off its edge.
  const off = 2 * Math.abs(s.climbs === 'north' || s.climbs === 'south' ? x - s.x - 0.5 : y - s.y - 0.5);
  return { way: s, up: middle + (level - middle) * off };
}

/** The floor beside a short ramp, on the side a point of it is nearer: 0 the lower, 1 the upper; undefined where there is none, or the slope goes on (another ramp beside it). */
function besideLevel(map: RegionMap, s: Ramp, x: number, y: number, floor: number): number | undefined {
  const across = s.climbs === 'north' || s.climbs === 'south';
  const [tx, ty] = across ? [s.x + (x < s.x + 0.5 ? -1 : 1), s.y] : [s.x, s.y + (y < s.y + 0.5 ? -1 : 1)];
  const next = rampOn(map, tx, ty, s.lower);
  if (next && isShort(next) && next.climbs === s.climbs) return undefined;
  const below = openTile(map, tx, ty, s.lower);
  const above = openTile(map, tx, ty, s.upper);
  if (below && above) return floor === s.upper ? 1 : 0;
  return below ? 0 : above ? 1 : undefined;
}
