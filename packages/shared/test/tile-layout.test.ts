import { describe, expect, it } from 'vitest';
import { buildingKit, cornersOf, dressRun, firstDoor, layStorey, planProblems, spacedWindows, TILE_PIECE_STOREY, tilePieceNames, type PlanTile, type StoreyPlan } from '../src/index.ts';

// Tile buildings as pictures: any outline is laid from one fixed set of
// pieces, so a new shape never needs new art.

const rect = (x: number, y: number, w: number, h: number): PlanTile[] => Array.from({ length: w * h }, (_, i): PlanTile => [x + (i % w), y + Math.floor(i / w)]);
const names = new Set(tilePieceNames());
/** Numbers in 0..1 that come out the same every run. */
function numbers(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

describe('laying a tile building from pieces', () => {
  it('needs no piece outside the set, whatever the shape', () => {
    const next = numbers(7);
    let laid = 0;
    for (let n = 0; n < 200; n++) {
      // A few blocks laid over each other: wings, notches, courtyards.
      const storey = () => [...new Map(Array.from({ length: 4 }, () => rect(Math.floor(next() * 6), Math.floor(next() * 6), 1 + Math.floor(next() * 6), 1 + Math.floor(next() * 6))).flat().map((t) => [t.join(), t])).values()];
      const storeys = [storey(), storey()].map((tiles, i): StoreyPlan => {
        const door = i ? undefined : firstDoor(tiles);
        return { tiles, ...(door ? { doors: [door] } : {}), windows: spacedWindows(tiles, door ? [door] : []) };
      });
      if (planProblems(storeys).length) continue;
      laid++;
      for (const i of [0, 1]) for (const view of ['outside', 'cutaway'] as const) for (const p of layStorey(storeys, i, view)) expect(names, p.piece).toContain(p.piece);
    }
    expect(laid).toBeGreaterThan(20);
  });

  it('dresses a wall in pairs between posts, with openings on their own', () => {
    expect(dressRun(['wall', 'wall', 'window', 'wall', 'door-start', 'door-end', 'wall']).map((d) => `${d.start} ${d.fill} ${d.end}`)).toEqual([
      'corner panel-start middle', 'middle panel-end post', 'post window post', 'post plain post', 'post door-start middle', 'middle door-end post', 'post plain corner',
    ]);
  });

  it('turns once at every corner of an outline, inner and outer', () => {
    expect(cornersOf(rect(0, 0, 3, 2)).map((c) => c.mask).sort((a, b) => a - b)).toEqual([1, 2, 4, 8]);
    const L = [...rect(0, 0, 2, 4), ...rect(2, 2, 2, 2)];
    expect(cornersOf(L).find((c) => c.x === 2 && c.y === 2)?.mask).toBe(13);
  });

  it('roofs only tiles with no storey on them, with no parapet against a wall', () => {
    const storeys: StoreyPlan[] = [{ tiles: rect(0, 0, 6, 4) }, { tiles: rect(0, 0, 3, 4) }];
    const ground = layStorey(storeys, 0, 'outside');
    expect(ground.filter((p) => p.piece.startsWith('roof/'))).toHaveLength(12);
    // Its north, east and south edges, 3 + 4 + 3 tiles.
    expect(ground.filter((p) => p.piece.startsWith('parapet/'))).toHaveLength(10);
  });

  it('puts a beam only under walls that hang over', () => {
    const storeys: StoreyPlan[] = [{ tiles: rect(0, 0, 4, 4) }, { tiles: rect(0, 0, 4, 5) }];
    const beams = layStorey(storeys, 1, 'outside').filter((p) => p.piece.startsWith('under/'));
    // The south wall is out past the one below; of the east wall, only its last tile.
    expect(beams.map((p) => p.piece.split('/')[1]).sort((a, b) => a!.localeCompare(b!))).toEqual(['east', 'south', 'south', 'south', 'south']);
  });

  it('sorts a tower by its middle and leaves out what would show inside it', () => {
    const tiles = rect(0, 0, 6, 6);
    const storeys: StoreyPlan[] = [{ tiles, doors: [[2, 5, 'south']], towers: [{ at: [6, 6], size: 2, tall: 3, top: 'cone' }, { at: [0, 0], size: 2, tall: 2, top: 'flat' }] }];
    const outside = layStorey(storeys, 0, 'outside');
    const near = outside.filter((p) => p.piece.startsWith('tower') && p.x === 6);
    // The top storey lays all of a tower that rises over it.
    expect(near.map((p) => [p.piece, p.near, p.lift])).toEqual([
      ['tower/round/2', 12, undefined], ['tower-foot/round/2', 12, undefined], ['tower/round/2', 12, TILE_PIECE_STOREY], ['tower/round/2', 12, 2 * TILE_PIECE_STOREY], ['tower-top/round/2/cone', 12, 2 * TILE_PIECE_STOREY],
    ]);
    expect(outside.filter((p) => /^(wall|foot|corner|parapet)/.test(p.piece) && ((p.x === 5 && p.y === 6) || (p.x === 6 && p.y >= 5)))).toEqual([]);
    // Opened up, the one on the near walls is cut low and the one in the far corner stands.
    expect(layStorey(storeys, 0, 'cutaway').filter((p) => /^tower(-cut)?\//.test(p.piece)).map((p) => p.piece)).toEqual(['tower/round/2', 'tower-cut/round/2']);
  });

  it('has a shape for every piece, no wider than its tile and a lap but for towers and domes', () => {
    for (const name of names) {
      const { faces } = buildingKit.tilePieceShape(name);
      expect(faces.length, name).toBeGreaterThan(0);
      if (/^(tower|dome)/.test(name)) continue;
      for (const c of [0, 1] as const) {
        const v = faces.flatMap((f) => f.pts.map((p) => p[c]));
        expect(Math.max(...v) - Math.min(...v), name).toBeLessThan(0.65);
      }
    }
  });
});
