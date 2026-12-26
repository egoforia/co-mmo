import { describe, expect, it } from 'vitest';
import { HIP_EDGES, hipRoof, hipShapes, type PlanTile } from '../src/index.ts';

// A hipped roof over any outline: each tile takes one of a fixed set of
// shapes, and neighbours meet at the same height all along their edge.

const rect = (x: number, y: number, w: number, h: number): PlanTile[] => Array.from({ length: w * h }, (_, i): PlanTile => [x + (i % w), y + Math.floor(i / w)]);
const OUTLINES: Record<string, PlanTile[]> = {
  'an even block': rect(0, 0, 8, 6),
  'an odd block': rect(0, 0, 9, 5),
  'an L': [...rect(0, 0, 4, 9), ...rect(4, 5, 7, 4)],
  'a T with a thin arm': [...rect(0, 0, 9, 4), ...rect(4, 4, 1, 5)],
  'a ring': rect(0, 0, 11, 11).filter(([x, y]) => !(x >= 4 && x < 7 && y >= 4 && y < 7)),
};

describe('a hipped roof', () => {
  for (const [name, tiles] of Object.entries(OUTLINES)) {
    it(`covers ${name} with known shapes that meet`, () => {
      const on = (x: number, y: number) => tiles.some(([a, b]) => a === x && b === y);
      const roof = hipRoof(on, 6);
      const known = new Set([...hipShapes(), 'flat']);
      /** Heights at the start, middle and end of a tile's edge (north, east, south, west). */
      const edge = (tile: PlanTile, i: number) => {
        const { shape, step } = roof(tile);
        const [corners, edges] = shape.split('-').map((s) => [...s].map(Number));
        const [a, b] = HIP_EDGES[i]!.map((c) => step + corners![c]!) as [number, number];
        return [a, edges![i] ? step + 0.5 : (a + b) / 2, b];
      };
      for (const [x, y] of tiles) {
        expect(known).toContain(roof([x, y]).shape);
        expect(edge([x, y], 1)).toEqual(on(x + 1, y) ? edge([x + 1, y], 3) : [0, 0, 0]);
        expect(edge([x, y], 2)).toEqual(on(x, y + 1) ? edge([x, y + 1], 0) : [0, 0, 0]);
      }
    });
  }

  it('runs flat once it has climbed its steps', () => {
    const roof = hipRoof((x, y) => x >= 0 && y >= 0 && x < 12 && y < 12, 2);
    expect(roof([5, 5])).toEqual({ shape: 'flat', step: 2 });
    expect(roof([0, 5])).toEqual({ shape: '0101-0000', step: 0 });
  });
});
