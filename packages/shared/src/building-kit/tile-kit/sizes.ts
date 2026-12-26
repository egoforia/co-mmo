import type { WallSide } from '../../edge-walls.ts';
import { C30, K, R2, type KitSizes, type Side, type TileSizes } from '../sizes.ts';
import type { Vec3 } from '../geometry.ts';

// Sizes for the pieces of buildings drawn tile by tile. They are the kit's
// own, but a tile is half a bay, so openings are a little slimmer, every
// floor sits at the same height above its storey (one set of walls then fits
// every storey), and a storey is a whole number of pixels tall.

/** One tile, in bays. */
export const TILE_BAYS = 0.5;

/** Pixels a storey rises in the pieces' pictures (100 pixels to a bay). */
export const STOREY_PX = 196;

/** The kit's sizes for these pieces. */
export const TILE_KIT: KitSizes = {
  ...K,
  H: STOREY_PX / (R2 * C30 * 100),
  floorUp: K.floor,
  winW: 0.28,
  winSill: 0.6,
  trimW: 0.05,
};

/** Half the square a corner piece takes out of the walls that meet there: as wide as the footing round it. */
export const CORNER = TILE_KIT.t / 2 + TILE_KIT.plinthOut;

/** How far a piece runs on under the next one nearer the camera, so no line shows between them. */
export const LAP = 0.02;

/** A flat roof over open tiles, and the parapet round it. */
export const FLAT_ROOF = { t: 0.08, parapetT: 0.12, parapetH: 0.3 };

/** A pillar: how wide it is, and its stone foot and head. */
export const PILLAR = { w: 0.2, foot: 0.3, footH: 0.25, headH: 0.1 };

/** The kit wall a side of a tile is: 'front' and 'left' face the camera. */
export const KIT_SIDE: Record<WallSide, Side> = { east: 'front', south: 'left', north: 'right', west: 'back' };

/** The kit point so many tiles east and south of a piece's corner. */
export const fromCorner = (east: number, south: number, z = 0): Vec3 => [-south * TILE_BAYS, -east * TILE_BAYS, z];

/** Floors and roofs repeat over two tiles, so a look's own sizes are rounded to a whole number of repeats. */
export function tileKitSizes(tiles: TileSizes): TileSizes {
  const whole = (v: number) => 1 / Math.max(1, Math.round(1 / v));
  const out: Record<string, readonly [number, number]> = { ...tiles };
  for (const name of ['floor', 'roof', 'stone', 'plaster']) if (tiles[name]) out[name] = [whole(tiles[name][0]), whole(tiles[name][1])];
  return out;
}
