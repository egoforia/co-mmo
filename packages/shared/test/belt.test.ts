import { describe, expect, it } from 'vitest';
import { BELT_SIZE, beltCount, beltKey, canBelt, newCharacter, setBelt, upgradeCharacter } from '../src/index.ts';

describe('the quick-use belt', () => {
  it('takes only tonics, each on one key', () => {
    const c = newCharacter();
    expect(setBelt(c, ['tonic', 'ember-draught', 'warding-incense'])).toBeUndefined();
    expect(c.belt).toEqual(['tonic', 'ember-draught', 'warding-incense']);
    expect(setBelt(c, ['tonic', 'tonic'])).toBe('Each tonic can sit on one belt key only.');
    expect(setBelt(c, ['goat-horn'])).toBe('Only tonics go on your belt: things you drink, eat or burn.');
    expect(setBelt(c, ['tonic', '', '', 'tonic'])).toBe(`Only ${BELT_SIZE} tonics fit on your belt.`);
    expect(setBelt(c, ['', 'tonic'])).toBeUndefined();
    expect(c.belt).toEqual(['', 'tonic', '']);
    expect(canBelt('bible')).toBe(false);
  });

  it('counts every stack of its tonic in the bag', () => {
    const c = newCharacter();
    setBelt(c, ['tonic', 'memory-tonic']);
    c.inventory.push({ item: 'tonic', qty: 99 }, { item: 'tonic', qty: 3 });
    expect(beltCount(c, 0)).toBe(102);
    expect(beltCount(c, 1)).toBe(0);
    expect(beltCount(c, 2)).toBe(0);
  });

  it('comes back empty for characters saved before it, and drops things that are no longer tonics', () => {
    expect(upgradeCharacter({ level: 3 }).belt).toEqual(['', '', '']);
    expect(upgradeCharacter({ belt: ['tonic', 'goat-horn', 'gone-wish-item'] }).belt).toEqual(['tonic', '', '']);
  });

  it('reads Q, R and F by where they sit on the keyboard', () => {
    expect([beltKey('KeyQ'), beltKey('KeyR'), beltKey('KeyF'), beltKey('KeyE')]).toEqual([0, 1, 2, undefined]);
  });
});
