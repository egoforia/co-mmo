import { TICK_RATE, VIEW_RADIUS, regenOf, type RegionMap } from '@co-mmo/shared';
import type { Creature } from '../creature-brain.ts';
import type { Cell } from './types.ts';

// Monsters nobody is near rest (docs/scale.md, Resting monsters): a calm
// monster with no player within WAKE_RADIUS skips its turn, healing at its
// own rate, so a land busy with camps costs little until someone comes. It
// wakes a little before it comes into anyone's view. Those near a cell's
// border, or an edge someone in the next land stands near, keep thinking,
// since players over there can see them.

/** A calm monster with no player this near, in tiles each way, rests. */
export const WAKE_RADIUS = VIEW_RADIUS + 8;

/** Where the region's players stand this tick, for `rests`. */
export interface Watchers {
  spots: { x: number; y: number }[];
  map: Pick<RegionMap, 'width' | 'height'>;
  cell?: Pick<Cell, 'x0' | 'x1'>;
  /** False when nobody in the lands around stands near enough to see over the edges. */
  fromAcross?: boolean;
}

/** True when this monster may skip its turn: calm, alive, nowhere near an edge, and nobody near. */
export function rests(c: Creature, w: Watchers): boolean {
  if (c.respawnAt !== null || c.aggro || c.fleeing || c.returning) return false;
  // Lands lie across the corners too, where no road leads, so every edge counts.
  const open = w.fromAcross !== false;
  const { width, height } = w.map;
  const x0 = open || (w.cell && w.cell.x0 > 0) ? (w.cell?.x0 ?? 0) : -Infinity;
  const x1 = open || (w.cell && w.cell.x1 < width) ? (w.cell?.x1 ?? width) : Infinity;
  const y0 = open ? 0 : -Infinity;
  const y1 = open ? height : Infinity;
  if (c.x < x0 + VIEW_RADIUS || c.x >= x1 - VIEW_RADIUS || c.y < y0 + VIEW_RADIUS || c.y >= y1 - VIEW_RADIUS) return false;
  return !someoneNear(c, w.spots);
}

/** True when a player stands within WAKE_RADIUS, one who has just joined too. */
export function someoneNear(c: Pick<Creature, 'x' | 'y'>, spots: Iterable<{ x: number; y: number }>): boolean {
  for (const p of spots) if (Math.abs(p.x - c.x) <= WAKE_RADIUS && Math.abs(p.y - c.y) <= WAKE_RADIUS) return true;
  return false;
}

/** Each monster heals at its own rate, always: in a fight or out of it (combat decisions, step 6), resting too. */
export function rest(c: Creature): void {
  if (c.hp < c.def.hp) c.hp = Math.min(c.def.hp, c.hp + regenOf(c.def) / TICK_RATE);
}
