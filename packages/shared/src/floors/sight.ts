import type { Storey } from '../floors.ts';
import { tileBuildingAt } from '../tile-buildings/standing.ts';
import { storeyAt, type RegionMap } from '../world/map.ts';

// Which floors show from where: who sees whom across floors, and which
// floors are drawn for someone standing on another.

/**
 * True when two positions on different floors have line of sight to each other:
 * between the open ground outside (floor 0) and an open outdoor balcony, terrace
 * or rooftop (floor > 0). Underground floors are subterranean and never visible.
 */
export function canSeeAcrossFloors(
  map: RegionMap,
  a: { x: number; y: number; floor?: number },
  b: { x: number; y: number; floor?: number },
): boolean {
  const fa = a.floor ?? 0;
  const fb = b.floor ?? 0;
  if (fa === fb) return true;
  if (fa < 0 || fb < 0) return false;

  const isOpenOutdoors = (pos: { x: number; y: number; floor?: number }): boolean => {
    const f = pos.floor ?? 0;
    if (tileBuildingAt(map, pos.x, pos.y)) return false;
    if (f === 0) {
      return !map.buildings.some((bld) =>
        pos.x >= bld.x && pos.x < bld.x + bld.width && pos.y >= bld.y && pos.y < bld.y + bld.height
      );
    }
    const storey = storeyAt(map, Math.floor(pos.x), Math.floor(pos.y), f);
    if (!storey) return false;
    if (storey.open) return true;
    return !map.buildings.some((bld) =>
      pos.x >= bld.x && pos.x < bld.x + bld.width && pos.y >= bld.y && pos.y < bld.y + bld.height
    );
  };

  return isOpenOutdoors(a) && isOpenOutdoors(b);
}

/**
 * True when someone outside on the ground sees a floor above it: only an open
 * terrace or rooftop standing over no building. A building's upper floors
 * stay hidden from outside, even open ones, so its roof is all that shows.
 */
export function seenFromGround(map: RegionMap, storey: Storey): boolean {
  if (storey.floor <= 0 || !storey.open) return false;
  return !map.buildings.some((b) => storey.x < b.x + b.width && b.x < storey.x + storey.width && storey.y < b.y + b.height && b.y < storey.y + storey.height);
}

/**
 * True when a thing on `floor` at a tile is drawn for someone standing on
 * `mine`: our own floor always; from the ground, only open terraces over no
 * building; from upstairs, the floors below down to the ground. Floors above
 * us and underground floors other than our own are never drawn, so whoever
 * stands there must not float in the air either.
 */
export function floorDrawnFrom(map: RegionMap, mine: number, floor: number, x: number, y: number): boolean {
  if (floor === mine) return true;
  if (mine === 0) {
    const s = storeyAt(map, Math.floor(x), Math.floor(y), floor);
    return Boolean(s && seenFromGround(map, s));
  }
  return mine > 0 && floor >= 0 && floor < mine;
}
