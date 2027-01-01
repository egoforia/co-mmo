import { PLAYER_RADIUS, PLAYER_SPEED, TICK_SECONDS } from './constants.ts';
import { touchesEdgeWall } from './edge-walls.ts';
import { roomFor, type Among } from './hit-boxes.ts';
import { inKitHouseRing, touchesKitWall } from './building-kit/house-walls.ts';
import { OPPOSITE, Tile, isBlocking, tileAt, type RegionMap, type Side } from './world/map.ts';

export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Advances a position by one tick of input. Shared by the server (which is
 * authoritative) and the client (which predicts its own movement with it).
 * Axes are resolved separately so players slide along walls. `pace` is the
 * share of full speed statuses allow (paceOf: Slowed, Rooted, Stunned).
 * `among` stops the step at other bodies (hit-boxes.ts): creatures and
 * people, for a player.
 */
export function step(map: RegionMap, pos: Vec2, dx: number, dy: number, floor = 0, pace = 1, among?: Among): Vec2 {
  if ((dx === 0 && dy === 0) || pace <= 0) return pos;
  const len = Math.hypot(dx, dy);
  const dist = PLAYER_SPEED * TICK_SECONDS * pace;
  const mx = (dx / len) * dist;
  const my = (dy / len) * dist;

  let x = pos.x;
  let y = pos.y;
  const free = (to: Vec2) => !among || roomFor(among.self, { x, y }, to, among.bodies);
  if (!collides(map, x + mx, y, floor) && free({ x: x + mx, y })) x += mx;
  if (!collides(map, x, y + my, floor) && free({ x, y: y + my })) y += my;
  return { x, y };
}

/** True when a body standing at (x, y) on a floor (the ground unless said) would touch something solid: a blocking tile, or a wall on a tile's side. */
export function collides(map: RegionMap, x: number, y: number, floor = 0): boolean {
  const r = PLAYER_RADIUS;
  return (
    solidAt(map, x - r, y - r, floor) ||
    solidAt(map, x + r, y - r, floor) ||
    solidAt(map, x - r, y + r, floor) ||
    solidAt(map, x + r, y + r, floor) ||
    touchesEdgeWall(map, x, y, floor, r) ||
    touchesKitWall(map, x, y, floor, r)
  );
}

/** True when the tile under a point blocks bodies; a kit house's ring of wall tiles stops them only where its walls are drawn (touchesKitWall). */
function solidAt(map: RegionMap, x: number, y: number, floor: number): boolean {
  const t = tileAt(map, x, y, floor);
  return isBlocking(t) && !(t === Tile.Wall && inKitHouseRing(map, Math.floor(x), Math.floor(y), floor));
}

/**
 * Where a player who walked off an edge through `side`, at `at`, lands in the
 * neighbour `to`: exactly where that step took them, counted from the
 * neighbour's corner, so the two regions read as one stretch of ground and
 * nobody jumps. Falls back to the road's entry when that spot is blocked;
 * undefined when `to` has no way back.
 */
export function arrivalPoint(to: RegionMap, side: Side, at: Vec2): Vec2 | undefined {
  const entry = to.entries[OPPOSITE[side]];
  if (!entry) return undefined;
  // Regions are the same size; keep the spot just inside the edge it came through.
  const inside = (v: number, size: number) => Math.max(0.001, Math.min(size - 0.001, v));
  const spot = {
    x: inside(side === 'west' ? at.x + to.width : side === 'east' ? at.x - to.width : at.x, to.width),
    y: inside(side === 'north' ? at.y + to.height : side === 'south' ? at.y - to.height : at.y, to.height),
  };
  return collides(to, spot.x, spot.y) ? { ...entry } : spot;
}
