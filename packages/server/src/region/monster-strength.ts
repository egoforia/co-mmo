import { strengthened, type CreatureDef } from '@co-mmo/shared';
import type { Creature } from '../creature-brain.ts';

// The Owner's monster strength (God's View, Combat page; shared
// combat-rules.ts): every monster's health and blows times one number. Each
// monster keeps its kind as made (`plain`), so a new strength is worked out
// from that and never piles up on the last.

/** A monster as made, then as the strength makes it. */
export function withStrength(c: Creature, plain: CreatureDef, strength: number): Creature {
  c.plain = plain;
  c.def = strengthened(plain, strength);
  c.hp = c.def.hp;
  return c;
}

/** The strength changed: each monster's health and blows follow, its health keeping the same share of the whole. */
export function restrengthen(creatures: Creature[], strength: number): void {
  for (const c of creatures) {
    const plain = c.plain ?? c.def;
    const share = c.def.hp > 0 ? c.hp / c.def.hp : 1;
    c.plain = plain;
    c.def = strengthened(plain, strength);
    c.hp = Math.max(c.hp > 0 ? 1 : 0, Math.round(c.def.hp * share));
  }
}
