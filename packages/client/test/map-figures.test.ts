import { describe, expect, it } from 'vitest';
import { mapFigures } from '../src/world-scene/map-figures.ts';
import type { Avatar } from '../src/world-scene/types.ts';

describe('who the mini map shows', () => {
  it('leaves out everyone on another floor', () => {
    const on = (x: number, floor?: number) => ({ at: { x, y: 1 }, floor }) as unknown as Avatar;
    const npc = new Map([['a', on(2)], ['b', on(3, 1)]]);
    const shown = (floor: number) => mapFigures({ x: 0, y: 0 }, { npc }, undefined, floor).map((f) => f.x);
    expect(shown(0)).toEqual([0, 2]);
    expect(shown(1)).toEqual([0, 3]);
  });
});
