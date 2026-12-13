import { describe, expect, it } from 'vitest';
import { BAG_SLOTS, beltCount, beltKey, beltPut, beltTake, beltUse, canBelt, deathRisk, deathRiskWords, newCharacter, rollDeathDrops, upgradeCharacter } from '../src/index.ts';

// The belt's pouch (rpg/belt.ts): three stacks outside the bag.

const withBag = (...stacks: [string, number][]) => {
  const c = newCharacter();
  for (const [item, qty] of stacks) c.inventory.push({ item, qty });
  return c;
};
const at = (c: ReturnType<typeof newCharacter>, item: string) => c.inventory.findIndex((s) => s.item === item);

describe('the belt pouch', () => {
  it('takes a whole stack out of the bag, freeing its slot', () => {
    const c = withBag(['tonic', 5]);
    const slots = c.inventory.length;
    expect(beltPut(c, at(c, 'tonic'), 0)).toBeUndefined();
    expect(c.belt[0]).toEqual({ item: 'tonic', qty: 5 });
    expect(c.inventory.length).toBe(slots - 1);
    expect(beltCount(c, 0)).toBe(5);
  });

  it('tops up the same thing up to a full stack, and swaps a different one into the bag', () => {
    const c = withBag(['tonic', 98], ['tonic', 5], ['ember-draught', 2]);
    beltPut(c, at(c, 'tonic'), 0);
    beltPut(c, at(c, 'tonic'), 0);
    expect(c.belt[0]).toEqual({ item: 'tonic', qty: 99 });
    expect(c.inventory.find((s) => s.item === 'tonic')).toEqual({ item: 'tonic', qty: 4 });
    const i = at(c, 'ember-draught');
    beltPut(c, i, 0);
    expect(c.belt[0]).toEqual({ item: 'ember-draught', qty: 2 });
    expect(c.inventory[i]).toEqual({ item: 'tonic', qty: 99 });
  });

  it('takes anything usable but not gear, materials, coins or the Bible', () => {
    expect(['tonic', 'scroll-firebolt'].map(canBelt)).toEqual([true, true]);
    expect(['wooden-sword', 'goat-horn', 'gold', 'bible'].map(canBelt)).toEqual([false, false, false, false]);
    const c = withBag(['goat-horn', 1]);
    expect(beltPut(c, at(c, 'goat-horn'), 1)).toBe('Only things you use go on your belt: tonics, scrolls and tools, not gear or materials.');
  });

  it('goes back into the bag as far as it fits', () => {
    const c = withBag(['tonic', 3]);
    beltPut(c, at(c, 'tonic'), 2);
    while (c.inventory.length < BAG_SLOTS) c.inventory.push({ item: 'goat-horn', qty: 1 });
    expect(beltTake(c, 2)).toBe('Your bag is full.');
    expect(c.belt[2]).toEqual({ item: 'tonic', qty: 3 });
    c.inventory.pop();
    expect(beltTake(c, 2)).toBeUndefined();
    expect(c.belt[2]).toBeNull();
  });

  it('uses one at a time and empties the key', () => {
    const c = withBag(['tonic', 1]);
    beltPut(c, at(c, 'tonic'), 1);
    expect(beltUse(c, 1)).toBe(true);
    expect(c.belt[1]).toBeNull();
    expect(beltUse(c, 1)).toBe(false);
  });

  it('comes back empty for characters saved before it, or saved when it held item ids', () => {
    expect(upgradeCharacter({ level: 3 }).belt).toEqual([null, null, null]);
    expect(upgradeCharacter({ belt: ['tonic', '', ''] as never }).belt).toEqual([null, null, null]);
    expect(upgradeCharacter({ belt: [{ item: 'tonic', qty: 4 }, { item: 'goat-horn', qty: 1 }, null] }).belt).toEqual([{ item: 'tonic', qty: 4 }, null, null]);
  });

  it('drops as one pouch with its own chance when its wearer falls', () => {
    const c = withBag(['tonic', 3]);
    beltPut(c, at(c, 'tonic'), 0);
    // Bag survives (0.5), belt drops (0.1).
    const rolls = [0.5, 0.1];
    const drops = rollDeathDrops(c, () => rolls.shift() ?? 0.99);
    expect(drops).toContainEqual({ item: 'tonic', qty: 3 });
    expect(c.belt).toEqual([null, null, null]);
    const kept = withBag(['tonic', 3]);
    beltPut(kept, at(kept, 'tonic'), 0);
    rollDeathDrops(kept, () => 0.5);
    expect(kept.belt[0]).toEqual({ item: 'tonic', qty: 3 });
    expect(deathRiskWords(deathRisk(kept, false))).toContain('the belt 15%');
  });

  it('reads Q, R and F by where they sit on the keyboard', () => {
    expect([beltKey('KeyQ'), beltKey('KeyR'), beltKey('KeyF'), beltKey('KeyE')]).toEqual([0, 1, 2, undefined]);
  });
});
