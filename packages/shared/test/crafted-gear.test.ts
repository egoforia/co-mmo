import { describe, expect, it } from 'vitest';
import {
  CALLINGS,
  CALLING_IDS,
  CRAFTED_GEAR,
  CRAFTED_GEAR_RECIPES,
  CRAFT_IDS,
  ITEMS,
  RECIPES,
  addItem,
  craft,
  crafted,
  newCharacter,
  recipeCraft,
  recipeTier,
  toolId,
} from '../src/index.ts';

const recipes = Object.entries(RECIPES).filter(([, r]) => r.tier !== 'unique' && recipeTier(r) !== 'unique');

describe('crafted gear', () => {
  it('lets anyone start every craft at level 1', () => {
    for (const k of CRAFT_IDS) expect(recipes.some(([, r]) => recipeCraft(r) === k && r.level === 1), k).toBe(true);
  });

  it('gives every Calling a trained weapon a beginner can make', () => {
    for (const id of CALLING_IDS) {
      const families = new Set<string>(CALLINGS[id].weapons);
      const made = recipes.filter(([, r]) => r.level <= 3 && families.has(ITEMS[r.result.item]?.weapon ?? ''));
      expect(made.map(([rid]) => rid), id).not.toEqual([]);
    }
  });

  it('has a recipe for every off-hand family some Calling is trained in', () => {
    const offhands = new Set(CALLING_IDS.flatMap((id) => CALLINGS[id].offhands));
    for (const family of offhands) expect(recipes.some(([, r]) => ITEMS[r.result.item]?.offhand === family), family).toBe(true);
  });

  it('needs no mastery, and shows a stand-in until painted', () => {
    for (const [id, r] of Object.entries(CRAFTED_GEAR_RECIPES)) {
      expect(recipeTier(r), id).not.toBe('unique');
      expect(r.level, id).toBeLessThanOrEqual(10);
      expect(CRAFTED_GEAR[id]).toMatchObject({ kind: 'equipment', art: `item-${id}`, standIn: expect.any(String) });
    }
    expect(ITEMS['iron-kite-shield']).toMatchObject({ offhand: 'shield', block: expect.any(Number), blockAmount: expect.any(Number) });
  });

  it('comes out as the maker\'s own copy', () => {
    const c = newCharacter();
    addItem(c, toolId('fletching', 1));
    addItem(c, 'oak-branch', 2);
    addItem(c, 'flax', 1);
    expect(craft(c, 'oak-shortbow', crafted(c, 'Mara', 'oak-shortbow', () => 0.5))).toBeUndefined();
    const bow = c.inventory.find((s) => s.item.startsWith('oak-shortbow~'))!.item;
    expect(ITEMS[bow]).toMatchObject({ slot: 'weapon', weapon: 'bow', copy: { maker: { name: 'Mara' } } });
  });
});
