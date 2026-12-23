import { describe, expect, it } from 'vitest';
import { CREATURES } from '@co-mmo/shared';
import { makeCreature } from '../src/creature-brain.ts';
import { looksOver } from '../src/region/beyond.ts';
import { WAKE_RADIUS, rests, type Watchers } from '../src/region/resting.ts';

// Monsters nobody is near rest (resting.ts), so busy lands cost little until someone comes.

const land = (exits: Watchers['map']['def']['exits'] = {}): Watchers['map'] => ({ width: 256, height: 256, def: { exits } });
const at = (x: number, y: number) => makeCreature('m', 'walking-mushroom', CREATURES['walking-mushroom']!, x, y, () => 0.5);

describe('resting monsters', () => {
  it('a calm monster rests while nobody is near, and wakes as someone comes', () => {
    const c = at(128, 128);
    expect(rests(c, { spots: [], map: land() })).toBe(true);
    expect(rests(c, { spots: [{ x: 128 + WAKE_RADIUS + 1, y: 128 }], map: land() })).toBe(true);
    expect(rests(c, { spots: [{ x: 128 + WAKE_RADIUS - 1, y: 128 }], map: land() })).toBe(false);
  });

  it('one fighting, running, going home or waiting to come back never rests', () => {
    const w: Watchers = { spots: [], map: land() };
    for (const change of [{ aggro: 'p' }, { fleeing: 'p' }, { returning: true }, { respawnAt: 5 }]) expect(rests(Object.assign(at(128, 128), change), w)).toBe(false);
  });

  it('keeps thinking near an edge with a land beyond it, or a cell border, where others can see it', () => {
    const c = at(250, 128);
    expect(rests(c, { spots: [], map: land() })).toBe(true);
    expect(rests(c, { spots: [], map: land({ east: 'shore' }) })).toBe(false);
    // Unless nobody over there is near enough to see it.
    expect(rests(c, { spots: [], map: land({ east: 'shore' }), fromAcross: false })).toBe(true);
    expect(rests(at(100, 128), { spots: [], map: land(), cell: { x0: 0, x1: 110 } })).toBe(false);
  });

  it('someone sees over an edge only from near it', () => {
    expect(looksOver([{ x: 128, y: 128 }], 256)).toBe(false);
    expect(looksOver([{ x: 128, y: 128 }, { x: 128, y: 20 }], 256)).toBe(true);
    expect(looksOver([], 256)).toBe(false);
  });
});
