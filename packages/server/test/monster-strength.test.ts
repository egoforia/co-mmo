import { describe, expect, it } from 'vitest';
import { CREATURES, combatRules, regionDef, strengthened } from '@co-mmo/shared';
import type { Creature } from '../src/creature-brain.ts';
import { Region } from '../src/region.ts';

// The Owner's monster strength (combat-rules.ts): health and blows times one number.

describe('monster strength', () => {
  it('scales health and blows, never below 1', () => {
    const def = CREATURES['walking-mushroom']!;
    expect(strengthened(def, 1)).toBe(def);
    expect(strengthened(def, 2)).toMatchObject({ hp: def.hp * 2, damage: def.damage * 2 });
    expect(strengthened({ hp: 1, damage: 1 }, 0.5)).toEqual({ hp: 1, damage: 1 });
  });

  it('a region\'s monsters follow a new strength from their kind as made, keeping their share of health', () => {
    const region = new Region(regionDef('woods')!, undefined, () => 1_000_000, () => 0.5);
    // Its monsters as the region keeps them, to see their kinds' numbers.
    const c = (region as unknown as { s: { creatures: Creature[] } }).s.creatures[0]!;
    const made = CREATURES[c.kind]!.hp;
    expect(c.def.hp).toBe(made);
    region.combatRules = combatRules({ monsterStrength: 2 });
    expect(c.def.hp).toBe(made * 2);
    expect(c.hp).toBe(made * 2);
    c.hp = made;
    region.combatRules = combatRules({ monsterStrength: 1 });
    // Half its health before, half after; never piled on the last strength.
    expect(c.def.hp).toBe(made);
    expect(c.hp).toBe(Math.round(made / 2));
  });
});
