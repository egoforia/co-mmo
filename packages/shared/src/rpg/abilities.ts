// What abilities are made of: the closed effect kit that hand-made and
// wished skills both draw on (docs/classes.md, New mechanics). The God picks
// only the effect; the world sets the numbers. Re-exported from rpg.ts.

import type { Stats } from './character.ts';
import type { DamageType } from '../weapons.ts';
import type { StatusId } from './statuses.ts';
import { CALLING_SKILLS } from '../skills/index.ts';
import { PATH_ABILITIES } from '../skills/paths.ts';

/**
 * What an ability does. Damage: `strike` (your weapon, in reach), `bolt`
 * (one creature further off), `area` (around you, or around the creature
 * you chose), `cone` (in front of you), `line` (straight ahead), `dash`
 * (run to a creature and strike it), `trap` (springs on the first creature
 * to step on it) and `summon` (a helper that fights beside you). Movement:
 * `blink` (vanish and appear further on). Support: `heal`, `shield`,
 * `buff` (a status on you and your party close by), `cleanse`, and
 * `stance` (on until used again, draining Energy each second). Against
 * creatures: `debuff` (a status or mark) and `taunt`.
 */
export type AbilityEffect =
  | 'strike'
  | 'bolt'
  | 'heal'
  | 'area'
  | 'cone'
  | 'line'
  | 'dash'
  | 'blink'
  | 'shield'
  | 'buff'
  | 'debuff'
  | 'taunt'
  | 'trap'
  | 'summon'
  | 'stance'
  | 'cleanse';

/** Every effect in the kit, in the order the God's prompt lists them. */
export const ABILITY_EFFECTS: readonly AbilityEffect[] = [
  'strike', 'bolt', 'heal', 'area', 'cone', 'line', 'dash', 'blink', 'shield', 'buff', 'debuff', 'taunt', 'trap', 'summon', 'stance', 'cleanse',
];

/** The Wishweaver's three threads (docs/classes/wishweaver.md); the Weave gauge reads them (build plan step 6). */
export type Thread = 'ember' | 'tide' | 'gale';

export interface AbilityDef {
  name: string;
  description: string;
  effect: AbilityEffect;
  /** Energy it costs (a stance: Energy each second while on). */
  energy: number;
  /** Seconds before it can be used again. */
  cooldown: number;
  /** How far it reaches, in tiles (a heal with none mends only you). */
  range: number;
  /** The amount is base + level + stat × factor (+ weapon damage for strikes and dashes). */
  base: number;
  stat: keyof Stats;
  factor: number;
  /** The one status it adds: on each creature it hits, or on you and your party for buffs and stances. */
  status?: StatusId;
  /** Tiles around the spot an area, taunt, trap, buff or cleanse covers (a summon: how far it looks for creatures). */
  radius?: number;
  /** Seconds its status, trap, summon or shield lasts, when not the status's usual length. */
  duration?: number;
  /** Physical or arcane, when not the effect's own kind (see abilityDamageType). */
  damageType?: DamageType;
  /** Times the usual threat its hits cause (a Warden's Shield Bash: 3). */
  threat?: number;
  /** The Wishweaver thread it belongs to. */
  thread?: Thread;
  /**
   * A finisher spends all of the Calling's gauge (rpg/gauges.ts): its amount
   * grows by `perPip` for each pip spent. A Bellkeeper's finisher heal is a
   * Toll: it rings every Echo in range instead of healing you.
   */
  finisher?: boolean;
  /** A finisher's extra amount per pip spent (0.25 is +25%); FINISHER_PER_PIP when not set. */
  perPip?: number;
  /** Adds the weapon's damage though its effect is not a blow (a Duelist's Whirl, a Ranger's Aimed Shot). */
  weapon?: boolean;
  /** Gauge pips it adds when used (a taunt: one for each creature it turns, up to this many). */
  gain?: number;
  /** A damage status's share of the hit dealt each second, when not DOT_SHARE (Rend 0.5, Ember Bolt 0.1). */
  dotShare?: number;
  /** A bolt that jumps on: how many creatures it hits in all, each jump weaker (Chain Spark). */
  chain?: number;
  /** A blink's way: away from the creature chosen or nearest (Tumble), or to one side of it (Sidestep). */
  away?: 'back' | 'aside';
}

/** Effects that hurt creatures with the ability's amount. */
export const DAMAGE_EFFECTS: readonly AbilityEffect[] = ['strike', 'bolt', 'area', 'cone', 'line', 'dash', 'trap', 'summon'];

/** Blows of the weapon add its damage to the amount, and are physical unless the skill says. */
export const WEAPON_EFFECTS: readonly AbilityEffect[] = ['strike', 'dash', 'cone'];

/** Whether an ability's hits are physical (Armor softens them) or arcane (Ward does). */
export function abilityDamageType(a: Pick<AbilityDef, 'effect' | 'damageType' | 'weapon'>): DamageType {
  return a.damageType ?? (WEAPON_EFFECTS.includes(a.effect) || a.weapon || a.effect === 'trap' ? 'physical' : 'arcane');
}

/** Whether an ability adds the weapon's damage to its amount. */
export function addsWeapon(a: Pick<AbilityDef, 'effect' | 'weapon'>): boolean {
  return WEAPON_EFFECTS.includes(a.effect) || !!a.weapon;
}

/**
 * Every ability. Calling skills (skills/*.ts) are learned on levelling up;
 * the rest are common techniques anyone can slot, learned from trainers,
 * scrolls and quests (docs/classes.md, Common techniques). Wished abilities
 * join them.
 */
export const ABILITIES: Record<string, AbilityDef> = {
  ...CALLING_SKILLS,
  ...PATH_ABILITIES,
  'power-strike': {
    name: 'Power Strike',
    description: 'A heavy two-handed blow at the creature in reach. Might and your weapon make it hurt.',
    effect: 'strike', energy: 8, cooldown: 6, range: 1.8, base: 4, stat: 'might', factor: 1.5,
  },
  mend: {
    name: 'Mend',
    description: 'A quiet prayer that closes wounds, yours or a friend\'s up to five steps away. Spirit makes it stronger.',
    effect: 'heal', energy: 10, cooldown: 12, range: 5, base: 8, stat: 'spirit', factor: 3,
  },
  firebolt: {
    name: 'Firebolt',
    description: 'A spark of Wit flung at a creature up to five steps away.',
    effect: 'bolt', energy: 6, cooldown: 3, range: 5, base: 3, stat: 'wit', factor: 1.5,
  },
};
