// What the launch lands' layouts share (docs/architecture.md): where their
// roads meet the next land, the sizes of their great buildings, and placing a
// building's furniture. Split from world.ts so the home lands and places,
// which world.ts lays out, can use them without importing it back. Also
// scattering a kind of creature over a land.

import { furnitureArt } from '../buildings.ts';
import { turnedFootprint, type PieceAngle } from '../piece-angles.ts';
import { rand2 } from '../random.ts';
import { Tile, type RegionMap } from './map.ts';

/** Where the Sanctum's north road and Frostpeak's south road meet, from the middle tile. */
export const SANCTUM_NORTH_GATE = (c: number) => c + 32;
/** Where the Woods' west road and Mushroom Hollow's east road meet: the cottage lane. */
export const WOODS_WEST_GATE = (c: number) => c + 9;

/** The Sanctum Arcanum's floor, in tiles, inside the walls. */
export const ARCANUM_SIZE = { width: 10, height: 8 };
export const CATHEDRAL_SIZE = { width: 18, height: 12 };
export const SCRIPTORIUM_SIZE = { width: 14, height: 10 };
export const INN_SIZE = { width: 14, height: 10 };

/** Places a building style's furniture as landmarks, from its floor's top-left tile. */
export function placer(map: RegionMap, style: string, fx: number, fy: number) {
  return (key: string, x: number, y: number, width: number, height: number, how: FurnishHow = {}) =>
    map.landmarks.push({
      asset: furnitureArt(style, key),
      x: fx + x,
      y: fy + y,
      footprint: turnedFootprint({ width, height }, how.angle),
      ...(how.angle && how.angle !== 'painted' ? { angle: how.angle } : {}),
      ...(how.id ? { id: how.id } : {}),
    });
}

/**
 * How a laid piece of furniture stands: the way it faces (piece-angles.ts),
 * and a name of its own for a piece added beside an old one, so the pieces
 * laid after it keep the names saved edits point at (world-edits/names.ts).
 */
export interface FurnishHow {
  angle?: PieceAngle;
  id?: string;
}

/** Old Bramble's cottage: its floor is this many tiles square, inside the walls. */
export const COTTAGE_SIZE = 16;

/** Scatters creatures of a kind over open ground, away from the middle where travellers arrive. */
export function creatures(map: RegionMap, kind: string, name: string, asset: string, count: number): void {
  let placed = 0;
  for (let i = 0; placed < count && i < count * 100; i++) {
    const x = 4 + Math.floor(rand2(i, 7, map.seed) * (map.width - 8));
    const y = 4 + Math.floor(rand2(i, 9, map.seed) * (map.height - 8));
    if (map.tiles[y * map.width + x] !== Tile.Ground) continue;
    if (Math.hypot(x - map.width / 2, y - map.height / 2) < 8) continue;
    map.creatures.push({ kind, name, asset, x: x + 0.5, y: y + 0.5 });
    placed++;
  }
}
