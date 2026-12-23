import { hashString } from './random.ts';
import type { CreatureDef } from './rpg.ts';

// Champions and camp leaders (docs/combat.md, Champions): now and then a
// common monster is born a stronger named one, an Elder, with more health,
// harder blows and twice the reward, drawn a little bigger in its own
// painted picture. The strongest of a far camp always is one, and leads it:
// its camp hits harder while it stands.

/** About one common monster in this many is a champion. */
export const CHAMPION_ODDS = 20;
/** What a champion has over its kind. */
export const CHAMPION = { hp: 2, damage: 1.5, reward: 2, drawn: 1.2 } as const;
/** A camp's blows while its leader stands, times this. */
export const LEADER_RALLY = 1.2;

/** True for kinds that may be champions: not bosses, not the timid, not the colossal. */
export function mayChampion(def: Pick<CreatureDef, 'behavior' | 'size' | 'level'>): boolean {
  return def.behavior !== 'timid' && def.size !== 'colossal';
}

/** Whether the monster of this id in a land of this seed is born a champion: the same every time it comes back. */
export function bornChampion(id: string, seed: number, def: Pick<CreatureDef, 'behavior' | 'size' | 'level'>): boolean {
  return mayChampion(def) && hashString(`champion:${id}:${seed}`) % CHAMPION_ODDS === 0;
}

/** A kind as its champion: an Elder, stronger and better rewarded, its drops twice as likely. */
export function championOf(def: CreatureDef): CreatureDef {
  return {
    ...def,
    name: `Elder ${def.name}`,
    hp: Math.round(def.hp * CHAMPION.hp),
    damage: Math.round(def.damage * CHAMPION.damage),
    xp: Math.round(def.xp * CHAMPION.reward),
    gold: [def.gold[0] * CHAMPION.reward, def.gold[1] * CHAMPION.reward],
    drops: def.drops.map((d) => ({ ...d, chance: Math.min(1, d.chance * 2) })),
  };
}
