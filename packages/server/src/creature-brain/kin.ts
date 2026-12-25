import type { Creature } from '../creature-brain.ts';
import { addThreat } from '../threat.ts';

// A monster's kin (creature-brain.ts): running when frightened, calling its
// pack and its camp into a fight, and which pack member the others roam after.

/** Pack creatures this close to one another roam and hunt together. */
export const PACK_RADIUS = 6;
/** A frightened creature runs for at most this long before heading home. */
const FLEE_MS = 4000;

/** It runs from this player for a while, giving up any fight. */
export function flee(c: Creature, playerId: string, now: number): void {
  Object.assign(c, { fleeing: playerId, fleeUntil: now + FLEE_MS, aggro: null, returning: false, target: null, asleep: false });
}

/**
 * Others join the hunt: a pack's own kind close by, and a camp's awake mates
 * of any kind (camps.ts), timid ones of which run instead.
 */
export function rally(c: Creature, playerId: string, creatures: Creature[], now: number): void {
  const pack = c.def.behavior === 'pack';
  for (const k of creatures) {
    if (k === c || k.floor !== c.floor || k.respawnAt !== null || k.aggro || k.fleeing) continue;
    const mate = (c.camp && k.camp === c.camp && !k.asleep) || (pack && k.kind === c.kind && Math.hypot(k.x - c.x, k.y - c.y) <= PACK_RADIUS);
    if (!mate) continue;
    if (k.def.behavior === 'timid') {
      flee(k, playerId, now);
      continue;
    }
    Object.assign(k, { aggro: playerId, chased: 0, asleep: false, returning: false, target: null });
    addThreat(k, playerId, 0);
  }
}

/** The pack member the others roam after: the first of its kind whose home is near this one's. */
export function packLeader(c: Creature, creatures: Creature[]): Creature {
  for (const k of creatures) {
    if (k.kind !== c.kind || k.respawnAt !== null || k.home.floor !== c.home.floor) continue;
    if (Math.hypot(k.home.x - c.home.x, k.home.y - c.home.y) <= PACK_RADIUS) return k;
  }
  return c;
}
