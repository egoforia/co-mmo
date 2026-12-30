import { describe, expect, it, vi } from 'vitest';
import { TILE_PIXELS, Tile } from '@co-mmo/shared';

vi.mock('phaser', () => ({ default: {} }));
// Phaser's own batchers, which only a browser has.
vi.mock('../src/lit-pipeline.ts', () => ({ LitTiles: class {}, LIT: '', LIT_FIGURE: '', LIT_SUBMITTER: '', LIT_TILES: '', setSun: () => {} }));

const { slotFill, waterRows } = await import('../src/world-scene/moving-water.ts');
const { BEND, waveSeconds, waveTurn } = await import('../src/water-node.ts');
const { DIAMOND_PAD } = await import('../src/textures.ts');

describe('moving water', () => {
  it('keeps only the water of a chunk, and nothing when it has none', () => {
    expect(waterRows([[Tile.Ground, Tile.Water], [Tile.Water, Tile.Rock]])).toEqual([[-1, 0], [0, -1]]);
    expect(waterRows([[Tile.Ground, Tile.Path]])).toBeUndefined();
  });

  it('gives each water tile its piece of a big water picture by its place in the world', () => {
    const lake = [[Tile.Water, Tile.Water], [Tile.Water, Tile.Ground]];
    // A picture 8 tiles wide: world tile (7, 15) is piece 7 of row 7, its right neighbour piece 0 again.
    expect(waterRows(lake, 8, 7, 15)).toEqual([[7 + 8 * 7, 0 + 8 * 7], [7, -1]]);
    expect(waterRows(lake, 8, -1, 0)).toEqual([[7, 0], [7 + 8, -1]]);
  });

  it('sways slowly, and lava slower', () => {
    expect(waveSeconds(false)).toBeGreaterThanOrEqual(4);
    expect(waveSeconds(true)).toBeGreaterThan(waveSeconds(false));
  });

  it('starts over after five sways without a jump, so its numbers stay small', () => {
    for (const lava of [false, true]) {
      const round = waveSeconds(lava) * 5;
      expect(waveTurn(round * 40 + 1.3, lava)).toBeCloseTo(waveTurn(1.3, lava), 6);
      // Both waves, the second at 0.6 of the pace, are back where they began.
      const end = waveTurn(round - 1e-9, lava);
      for (const pace of [1, 0.6]) expect(Math.sin(end * pace)).toBeCloseTo(0, 6);
    }
  });

  it('bends the picture less than the paint kept round each diamond', () => {
    // Both ways at once, turned into the diamond as the tile is.
    const { width, height } = { width: 160, height: 80 };
    expect((BEND * 2 * width) / 2 / TILE_PIXELS).toBeLessThan(DIAMOND_PAD);
    expect((BEND * 2 * height) / 2 / TILE_PIXELS).toBeLessThan(DIAMOND_PAD);
  });

  it('runs the stand-in for the light far enough to fill every corner of its slot', () => {
    // The slot's corners, DIAMOND_PAD (8) past the diamond's box, turned back into the square.
    for (const [w, h] of [[160, 80], [128, 64]] as const) {
      const fill = slotFill({ width: w, height: h });
      const pad = 8;
      for (const [sx, sy] of [[-pad, -pad], [w + pad, -pad], [-pad, h + pad], [w + pad, h + pad]] as const) {
        const [x, y] = [sx - w / 2, sy];
        const u = (x / (w / 2) + y / (h / 2)) * (TILE_PIXELS / 2);
        const v = (y / (h / 2) - x / (w / 2)) * (TILE_PIXELS / 2);
        for (const at of [u, v]) {
          expect(at).toBeGreaterThanOrEqual(-fill);
          expect(at).toBeLessThanOrEqual(TILE_PIXELS + fill);
        }
      }
    }
  });
});
