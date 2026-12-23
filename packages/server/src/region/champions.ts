import { bornChampion, championOf, type CreatureDef } from '@co-mmo/shared';
import type { Creature } from '../creature-brain.ts';

// Champions and camp leaders on the server (shared champions.ts): which
// monsters are born Elders, and which camp each leader leads.

/** Its kind as this monster is born: an Elder when it leads a camp or the dice of its id say so. */
export function bornAs(id: string, seed: number, def: CreatureDef, leads: boolean): { def: CreatureDef; rank?: Creature['rank'] } {
  if (leads) return { def: championOf(def), rank: 'leader' };
  return bornChampion(id, seed, def) ? { def: championOf(def), rank: 'champion' } : { def };
}

/** Points each camp's members at its leader, so they hit harder while it stands (damageOf). */
export function linkLeaders(creatures: Creature[]): void {
  const leaders = new Map<string, Creature>();
  for (const c of creatures) if (c.rank === 'leader' && c.camp) leaders.set(c.camp, c);
  for (const c of creatures) {
    const leader = c.camp ? leaders.get(c.camp) : undefined;
    if (leader && leader !== c) c.leader = leader;
  }
}
