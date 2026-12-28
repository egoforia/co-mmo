import { describe, expect, it } from 'vitest';
import { drawnKeys, nextKey } from '../src/normal-map-order.ts';

describe('the order normal maps are worked out in', () => {
  it('finds the pictures visible objects draw, inside containers and tile layers too', () => {
    const list = [
      { visible: true, texture: { key: 'tree' } },
      { visible: false, texture: { key: 'hidden-house' } },
      { visible: true, list: [{ visible: true, texture: { key: 'walker-front' } }, { visible: false, texture: { key: 'sword' } }] },
      { visible: true, tileset: [{ image: { key: 'tileset-sanctum' } }, { image: null }] },
      { visible: false, list: [{ visible: true, texture: { key: 'inside-hidden' } }] },
    ];
    expect([...drawnKeys(list)].sort()).toEqual(['tileset-sanctum', 'tree', 'walker-front']);
  });

  it('takes a picture being drawn before one loaded earlier, and the first waiting otherwise', () => {
    const queue = new Set(['far-rock', 'other-land-tree', 'tree', 'walker-front']);
    expect(nextKey(queue, new Set(['walker-front', 'tree']))).toBe('tree');
    expect(nextKey(queue, new Set(['nothing-waiting']))).toBe('far-rock');
    expect(nextKey(new Set<string>(), new Set(['tree']))).toBeUndefined();
  });
});
