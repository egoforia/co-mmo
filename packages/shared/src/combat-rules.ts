// The Owner's combat rules (God's View, Combat page): choices about how
// fights play that are the Owner's to make rather than the code's. They are
// saved with the world and every region server follows the same ones.

/** How fights play, as the Owner set them. */
export interface CombatRules {
  /** Shots and spells stop at the first body in their line (another creature, a player, a person); off, they fly over everyone. */
  bodiesBlockShots: boolean;
  /** Every monster's health and blows, times this (1 is as its kind was made). */
  monsterStrength: number;
  /** How long and how far monsters chase, times this (1 is a reach of 8 tiles and 20 seconds). */
  chaseLength: number;
}

/**
 * The rules until the Owner changes them: shots fly over bodies, as they
 * always have; monsters a quarter stronger and chasing twice as long and far
 * as they first did (egoforia 2026-12-23: "monsters should follow players for
 * longer, fighting monsters should be more challenging").
 */
export const DEFAULT_COMBAT_RULES: CombatRules = { bodiesBlockShots: false, monsterStrength: 1.25, chaseLength: 2 };

/** Every monster exactly as its kind was made: what a world starts with until the game sets the saved rules (tests, balance runs). */
export const PLAIN_COMBAT_RULES: CombatRules = { bodiesBlockShots: false, monsterStrength: 1, chaseLength: 1 };

/** The lowest and highest the Owner may set each multiplier. */
export const MONSTER_STRENGTH_RANGE: [number, number] = [0.5, 3];
export const CHASE_LENGTH_RANGE: [number, number] = [0.5, 4];

/** A saved multiplier inside its range, or the default when it is missing or not a number. */
function within(value: unknown, [lo, hi]: [number, number], fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(hi, Math.max(lo, value)) : fallback;
}

/** Saved rules with anything an older save lacks filled in. */
export function combatRules(saved?: Partial<CombatRules> | null): CombatRules {
  return {
    bodiesBlockShots: saved?.bodiesBlockShots === true,
    monsterStrength: within(saved?.monsterStrength, MONSTER_STRENGTH_RANGE, DEFAULT_COMBAT_RULES.monsterStrength),
    chaseLength: within(saved?.chaseLength, CHASE_LENGTH_RANGE, DEFAULT_COMBAT_RULES.chaseLength),
  };
}

/** A monster kind as the Owner's strength makes it: health and blows times `strength`, never below 1. */
export function strengthened<T extends { hp: number; damage: number }>(def: T, strength: number): T {
  if (strength === 1) return def;
  return { ...def, hp: Math.max(1, Math.round(def.hp * strength)), damage: Math.max(1, Math.round(def.damage * strength)) };
}
