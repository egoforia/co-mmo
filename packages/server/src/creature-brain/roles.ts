import { anchorNear, clearLine, type CreatureDef, type RegionMap } from '@co-mmo/shared';
import type { Creature, Prey } from '../creature-brain.ts';

// Monster roles (shared CreatureRole, docs/combat.md): where a monster stands
// in a fight and how far its plain blow reaches. Shooters and menders keep
// their distance, and an ambusher lies unseen until it springs.

/** Tiles a shooter or a mender keeps between itself and its prey. */
const STAND_OFF: Partial<Record<NonNullable<CreatureDef['role']>, number>> = { shooter: 3, mender: 4 };
/** How far a shooter's plain blow reaches, in tiles, with a clear line. */
export const SHOT_REACH = 4;
/** How long an ambusher's first blow is doubled after it springs, in ms. */
const SPRING_MS = 3000;

/** Tiles it keeps from its prey; 0 for one that closes in. */
export function standOff(def: Pick<CreatureDef, 'role'>): number {
  return def.role ? (STAND_OFF[def.role] ?? 0) : 0;
}

/** How far its plain blow reaches this prey, in tiles: a shooter's from afar while it can see them, anyone else's up close. */
export function blowReach(c: Pick<Creature, 'def' | 'x' | 'y' | 'floor'>, p: Prey, map: RegionMap, close: number): number {
  if (c.def.role !== 'shooter') return close;
  return clearLine(map, anchorNear(c.x, c.y), anchorNear(p.x, p.y), c.floor) ? SHOT_REACH : close;
}

/** True while players cannot see it: an ambusher lying in wait, before it springs. */
export function unseen(c: Pick<Creature, 'def' | 'aggro' | 'fleeing' | 'respawnAt'>): boolean {
  return c.def.role === 'ambusher' && c.respawnAt === null && !c.aggro && !c.fleeing;
}

/** An ambusher springs: its next blows land twice as hard for a moment. */
export function spring(c: Creature, now: number): void {
  if (c.def.role === 'ambusher') c.empowered = { amount: c.def.damage, until: now + SPRING_MS };
}
