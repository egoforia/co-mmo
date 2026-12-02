import { describe, expect, it, vi } from 'vitest';
import { Tile } from '@co-mmo/shared';

vi.mock('phaser', () => ({ default: {} }));

const { CELL_BASE, PATCH_SHARE, cellSlot, groundCells, groundSpan, patchAt } = await import('../src/ground-cells.ts');

/** A scene that knows pictures by size. */
function scene(sizes: Record<string, number>) {
  return {
    textures: {
      exists: (k: string) => k in sizes,
      get: (k: string) => ({ getSourceImage: () => ({ width: sizes[k], height: sizes[k] }) }),
    },
  } as never;
}

describe('a ground picture covering several tiles', () => {
  it('covers as many tiles as it is tiles wide, and a one-tile picture just one', () => {
    const s = scene({ big: 512, one: 128, odd: 300 });
    expect(groundSpan(s, 'big')).toBe(4);
    expect(groundSpan(s, 'one')).toBe(1);
    expect(groundSpan(s, 'odd')).toBe(1);
    expect(groundSpan(s, 'missing')).toBe(1);
  });

  it('gives each tile its own cell, repeating every span tiles, west and north of the origin too', () => {
    expect(cellSlot(4, 0, 0)).toBe(CELL_BASE);
    expect(cellSlot(4, 3, 1)).toBe(CELL_BASE + 3 + 4);
    expect(cellSlot(4, 4, 5)).toBe(cellSlot(4, 0, 1));
    expect(cellSlot(4, -1, -1)).toBe(CELL_BASE + 3 + 12);
    expect(CELL_BASE).toBeGreaterThan(Tile.Bridge);
  });

  it('turns only ground tiles into cells, and changes nothing for a one-tile picture', () => {
    const rows = [[Tile.Ground, Tile.Water], [Tile.Path, Tile.Tree]];
    expect(groundCells(rows, 1, 0, 0)).toBe(rows);
    expect(groundCells(rows, 4, 2, 0)).toEqual([[cellSlot(4, 2, 0), Tile.Water], [Tile.Path, cellSlot(4, 3, 1)]]);
    expect(groundCells(rows, 4, 2, 0, true)[1]![0]).toBe(cellSlot(4, 2, 1));
  });
});

describe('scattered ground patches', () => {
  it('fall on about the share of tiles asked for, the same for every player', () => {
    const patches = ['a', 'b', 'c'];
    let laid = 0;
    for (let x = 0; x < 100; x++) for (let y = 0; y < 100; y++) if (patchAt(patches, x, y)) laid++;
    expect(laid / 10_000).toBeGreaterThan(PATCH_SHARE * 0.7);
    expect(laid / 10_000).toBeLessThan(PATCH_SHARE * 1.3);
    expect(patchAt(patches, 12, 34)).toBe(patchAt(patches, 12, 34));
    expect(patchAt([], 12, 34)).toBeUndefined();
  });
});
