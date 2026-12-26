import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TILE_PIECE_FILES, TILE_PIECE_STOREY, buildingKit, layStorey, spacedWindows, tilePieceNames, type PlanTile, type StandingPiece, type StoreyPlan, type TilePieceSheet } from '@co-mmo/shared';
import { render, type Texture } from '../src/assets/building-kit/raster.ts';
import { PieceCanvas, cutPiece } from '../src/assets/building-pieces/cut.ts';
import { bakeTilePiece } from '../src/assets/tile-pieces/bake.ts';

// Pieces drawn one by one and laid far to near must make the very picture a
// depth test makes of the whole building's shapes. Compared by which way each
// pixel faces, so the look's own textures do not matter.

const { KIT_TEXTURES, TILE_KIT, add, fromCorner, sub, tilePieceShape } = buildingKit;
const plain: Texture = { w: 2, h: 2, rgb: new Float32Array(12).fill(0.5) };
const opts = { textures: Object.fromEntries(KIT_TEXTURES.map((t) => [t, plain])), tiles: buildingKit.TILE, ss: 1 };
const rect = (x: number, y: number, w: number, h: number): PlanTile[] => Array.from({ length: w * h }, (_, i): PlanTile => [x + (i % w), y + Math.floor(i / w)]);
const [W, H, X0, Y0] = [1100, 1400, 500, 820];

/** Laid far to near, storey by storey as they sort in the world; a cutaway stands over everything under it. */
function laid(storeys: StoreyPlan[], cut?: number): (StandingPiece & { floor: number })[] {
  const under = storeys.slice(0, cut).flatMap((_, floor) => layStorey(storeys, floor, 'outside').map((p) => ({ ...p, floor }))).sort((a, b) => a.near - b.near || a.floor - b.floor);
  return cut === undefined ? under : [...under, ...layStorey(storeys, cut, 'cutaway').map((p) => ({ ...p, floor: cut }))];
}

const baked = new Map<string, ReturnType<typeof bakeTilePiece>>();
function composed(pieces: ReturnType<typeof laid>): Float32Array {
  const out = new Float32Array(W * H * 4);
  for (const p of pieces) {
    const b = baked.get(p.piece) ?? bakeTilePiece(p.piece, opts);
    baked.set(p.piece, b);
    const [x, y] = [X0 + (p.x - p.y) * 50 - b.pin[0], Y0 + (p.x + p.y) * 25 - p.floor * TILE_PIECE_STOREY - (p.lift ?? 0) - b.pin[1]];
    for (let i = 0; i < b.w * b.h; i++) if (b.normal[i * 4 + 3]) out.set(b.normal.subarray(i * 4, i * 4 + 4), ((y + Math.floor(i / b.w)) * W + x + (i % b.w)) * 4);
  }
  return out;
}

function whole(pieces: ReturnType<typeof laid>): Float32Array {
  const faces = pieces.flatMap((p) => {
    const { faces: shape, pin } = tilePieceShape(p.piece);
    const by = sub(fromCorner(p.x, p.y, (p.floor + (p.lift ?? 0) / TILE_PIECE_STOREY) * TILE_KIT.H), pin);
    return shape.map((f) => new buildingKit.Face(f.pts.map((q) => add(q, by)), f.n, f.tex, f.mapping, f.holes.map((h) => h.map((q) => add(q, by)))));
  });
  const cv = new PieceCanvas(faces, 100, 1);
  const all = cutPiece(render(faces, opts.textures, cv));
  const at = cv.px([0, 0, 0]);
  const out = new Float32Array(W * H * 4);
  const [x, y] = [X0 + all.x - Math.round(at[0]), Y0 + all.y - Math.round(at[1])];
  for (let i = 0; i < all.h; i++) out.set(all.normal.subarray(i * all.w * 4, (i + 1) * all.w * 4), ((y + i) * W + x) * 4);
  return out;
}

/** The share of a building's pixels that face another way in the two pictures. */
function differ(a: Float32Array, b: Float32Array): number {
  let [n, off] = [0, 0];
  for (let i = 0; i < W * H; i++) {
    if (!a[i * 4 + 3] && !b[i * 4 + 3]) continue;
    n++;
    if ([0, 1, 2, 3].some((c) => Math.abs(a[i * 4 + c]! - b[i * 4 + c]!) > 24)) off++;
  }
  return off / n;
}

const U = [...rect(0, 0, 3, 7), ...rect(3, 0, 4, 3), ...rect(7, 0, 3, 7)];
const upper = rect(0, 0, 10, 3);
const ring = rect(0, 0, 9, 9).filter(([x, y]) => !(x >= 3 && x < 6 && y >= 3 && y < 6));
const SHAPES: Record<string, StoreyPlan[]> = {
  'a U with a storey on its back': [{ tiles: U, doors: [[4, 2, 'south']], windows: spacedWindows(U, [[4, 2, 'south']]) }, { tiles: upper, windows: spacedWindows(upper) }],
  'a ring round a courtyard': [{ tiles: ring, doors: [[3, 8, 'south'], [2, 4, 'east']] }],
  'a storey reaching out onto pillars': [{ tiles: rect(0, 0, 5, 6), doors: [[1, 5, 'south']], pillars: [[7, 1], [7, 5]] }, { tiles: rect(0, 0, 8, 7) }],
};

const hipped = (storeys: StoreyPlan[], chimneys: PlanTile[] = []): StoreyPlan[] => storeys.map((s, i) => ({ ...s, roof: 'hip', ...(i === storeys.length - 1 ? { chimneys } : {}) }));
SHAPES['a hipped U with a storey on its back'] = hipped(SHAPES['a U with a storey on its back']!, [[4, 1]]);
SHAPES['a hipped ring'] = hipped(SHAPES['a ring round a courtyard']!, [[4, 1]]);
SHAPES['a wide hipped block'] = hipped([{ tiles: rect(0, 0, 9, 8), doors: [[3, 7, 'south']] }], [[4, 6]]);

SHAPES['a U with towers, and a dome on its back'] = [
  { tiles: U, doors: [[4, 2, 'south']], towers: [{ at: [10, 7], size: 2, tall: 2, top: 'flat', square: true }, { at: [0, 0], size: 4, tall: 3, top: 'dome' }, { at: [3, 7], size: 2, tall: 2, top: 'cone' }] },
  { tiles: upper, domes: [[6, 0, 3]] },
];
SHAPES['a hipped ring with towers on its walls'] = [{ ...hipped(SHAPES['a ring round a courtyard']!)[0]!, towers: [{ at: [9, 4], size: 2, tall: 3, top: 'cone' }, { at: [9, 9], size: 2, tall: 2, top: 'flat' }] }];
SHAPES['a block under a wide dome'] = [{ tiles: rect(0, 0, 9, 8), doors: [[3, 7, 'south']], domes: [[1, 1, 6]] }];

describe('the pieces of buildings drawn tile by tile', () => {
  it('ship for every kit look as they are shaped now', () => {
    const now = Object.fromEntries(tilePieceNames().map((name) => {
      const p = bakeTilePiece(name, { ...opts, ss: 2 });
      return [name, [p.w, p.h, ...p.pin]];
    }));
    for (const look of Object.keys(buildingKit.KIT_LOOKS)) {
      const file = new URL(`../../../assets/building-pieces/${look}/${TILE_PIECE_FILES.index}`, import.meta.url);
      const shipped = JSON.parse(readFileSync(file, 'utf8')) as TilePieceSheet;
      expect(Object.fromEntries(Object.entries(shipped.pieces).map(([name, p]) => [name, p.slice(2)])), `${look}: run npm run bake-tiles`).toEqual(now);
    }
  });

  it('are all baked, each with its pin near its picture', () => {
    for (const name of tilePieceNames()) {
      const p = bakeTilePiece(name, opts);
      expect(p.w * p.h, name).toBeGreaterThan(0);
      // Only towers and domes are wider than a tile.
      if (!/^(tower|dome)/.test(name)) expect(p.w, name).toBeLessThan(110);
    }
  });

  for (const [name, storeys] of Object.entries(SHAPES)) {
    it(`make the true picture of ${name}, outside and in every cutaway`, () => {
      // A sloping roof below rises past the floor a cutaway opens, which is drawn over it all the same.
      const cuts = storeys[0]!.roof ? [undefined, 0] : [undefined, ...storeys.keys()];
      for (const cut of cuts) {
        const pieces = laid(storeys, cut);
        // What is left is the hair a piece runs on under its neighbour.
        expect(differ(composed(pieces), whole(pieces)), `cut ${cut}`).toBeLessThan(0.03);
      }
    });
  }
});
