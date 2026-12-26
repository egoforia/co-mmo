import type { RegionMap } from '../world/map.ts';
import { footprintOf, type StoreyPlan } from './plan.ts';

// The tile buildings standing on a land, and asking whether a tile is inside
// one. A walled building is a rectangle, asked by its corners; a tile
// building may be any shape, so it is always asked tile by tile.

/** A building drawn tile by tile, standing on a land. */
export interface TileBuilding {
  /** Its name on this land (world-edits/names.ts). */
  id: string;
  /** Its look, outside and in: a key of BUILDING_STYLES whose look the building kit builds. */
  style: string;
  /** Its storeys, the ground one first, in the land's tiles. */
  storeys: StoreyPlan[];
}

/** Each building's tiles by storey, worked out when first asked; a building never changes once it stands. */
const covers = new WeakMap<TileBuilding, Set<number>[]>();
const SPAN = 1 << 15;

function coversOf(b: TileBuilding): Set<number>[] {
  let found = covers.get(b);
  if (!found) covers.set(b, (found = b.storeys.map((s) => new Set(s.tiles.map(([x, y]) => y * SPAN + x)))));
  return found;
}

/** True when a building's storey covers the tile under (x, y). */
export function inTileBuilding(b: TileBuilding, x: number, y: number, floor = 0): boolean {
  return Boolean(coversOf(b)[floor]?.has(Math.floor(y) * SPAN + Math.floor(x)));
}

/** The tile building over the tile under (x, y) on a floor, if any. */
export function tileBuildingAt(map: RegionMap, x: number, y: number, floor = 0): TileBuilding | undefined {
  return map.tileBuildings?.find((b) => inTileBuilding(b, x, y, floor));
}

/** The tile building standing on or hanging over any tile of a rectangle, if any. */
export function tileBuildingIn(map: RegionMap, r: { x: number; y: number; width: number; height: number }): TileBuilding | undefined {
  return map.tileBuildings?.find((b) => footprintOf(b.storeys).some(([x, y]) => x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height));
}
