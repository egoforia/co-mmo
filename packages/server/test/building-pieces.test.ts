import { describe, expect, it } from 'vitest';
import { buildingKit } from '@co-mmo/shared';
import { bakeLook } from '../src/assets/building-pieces/bake.ts';
import { composeView } from '../src/assets/building-pieces/compose.ts';
import { PieceCanvas } from '../src/assets/building-pieces/cut.ts';
import { packPieces } from '../src/assets/building-pieces/sheet.ts';
import { lightNeutralMaps } from '../src/assets/building-kit/maps.ts';
import { render, type Texture } from '../src/assets/building-kit/raster.ts';

const { KitBuilding, SAMPLE_BUILDINGS } = buildingKit;
const U = 64; // pixels per bay: quick, and a bay still falls on whole pixels

/** Flat grey test stand-ins for painted textures (a test pattern, never game art). */
function clay(): Record<string, Texture> {
  const grey = { panel: 0.8, inside: 0.78, plaster: 0.84, timber: 0.62, stone: 0.7, floor: 0.66, roof: 0.74, door: 0.55, window: 0.45 };
  return Object.fromEntries(Object.entries(grey).map(([k, v]) => [k, { w: 8, h: 8, rgb: new Float32Array(8 * 8 * 3).fill(v) }]));
}

const house = (key: string, spec: buildingKit.BuildingSpec): buildingKit.KitHouse => ({ key, spec, look: 'timber-cottage', floor: { left: 0, top: 0, right: spec.D * 2, bottom: spec.W * 2 } });
const cottage = house('cottage', SAMPLE_BUILDINGS.cottage!);
const wider = house('wider', { ...SAMPLE_BUILDINGS.cottage!, W: SAMPLE_BUILDINGS.cottage!.W + 2 });
const two = house('two', SAMPLE_BUILDINGS['two-storey house']!);

/** A baked look as the game reads it: the index, and its pieces packed into one colour sheet. */
function packed(baked: ReturnType<typeof bakeLook>) {
  const { at, width, height } = packPieces(baked.pieces);
  const data = new Uint8Array(width * height * 4);
  baked.pieces.forEach((p, i) => {
    for (let row = 0; row < p.h; row++) data.set(p.colour.subarray(row * p.w * 4, (row + 1) * p.w * 4), ((at[i]!.y + row) * width + at[i]!.x) * 4);
  });
  const look = { version: 1, look: 'timber-cottage', u: U, sheet: { width, height }, pieces: baked.pieces.map((p, i) => ({ ...at[i]!, w: p.w, h: p.h, uses: p.uses })), houses: baked.houses };
  return { look, sheet: { width, height, data } };
}

describe('building pieces', () => {
  const baked = bakeLook([cottage, wider, two], { textures: clay(), tiles: buildingKit.TILE, u: U });
  const { look, sheet } = packed(baked);

  it('bakes every view of every house, with no failed checks', () => {
    expect(baked.failed).toEqual({});
    expect(Object.keys(baked.houses)).toEqual(['cottage', 'wider', 'two']);
    expect(Object.keys(baked.houses.two!.views)).toEqual(['outside', 'storey-1', 'storey-2']);
  });

  it('keeps each different piece once, so houses share their pieces', () => {
    const places = Object.values(baked.houses).flatMap((h) => Object.values(h.views).flat()).length;
    expect(baked.pieces.length).toBeLessThan(places * 0.6);
    // The wider cottage is the cottage with two more bays: most of its places reuse the cottage's pieces.
    const cottagePieces = new Set(Object.values(baked.houses.cottage!.views).flat().map(([i]) => i));
    const widerPlaces = Object.values(baked.houses.wider!.views).flat();
    expect(widerPlaces.filter(([i]) => cottagePieces.has(i)).length).toBeGreaterThan(widerPlaces.length * 0.6);
  });

  for (const h of [cottage, two]) {
    it(`puts the ${h.key} back together exactly, outside and in every cutaway`, () => {
      const layout = baked.houses[h.key]!;
      const cuts = [null, ...h.spec.storeys.map((_, i) => i)];
      const cv = new PieceCanvas(new KitBuilding(h.spec).faces, U, 2);
      for (const cut of cuts) {
        const view = cut === null ? 'outside' : `storey-${cut + 1}`;
        const want = lightNeutralMaps(render(new KitBuilding(h.spec, { cut }).faces, clay(), cv)).colour;
        const got = composeView(look, layout, view, sheet);
        expect(got.length, view).toBe(want.length);
        let [worst, off] = [0, 0];
        for (let i = 0; i < want.length; i += 4) {
          const d = Math.max(Math.abs(want[i + 3]! - got[i + 3]!), ...(want[i + 3]! > 250 ? [0, 1, 2].map((c) => Math.abs(want[i + c]! - got[i + c]!)) : []));
          worst = Math.max(worst, d);
          if (d > 2) off++;
        }
        // Same coverage and colour everywhere, give or take rounding.
        expect(worst, view).toBeLessThanOrEqual(2);
        expect(off, view).toBe(0);
      }
    });
  }
});
