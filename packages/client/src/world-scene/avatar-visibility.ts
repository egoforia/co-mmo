// Spatial visibility rules for avatars (players, creatures, monsters, NPCs, bodies)
// across multiple storeys, underground caverns, terraces and buildings.

import { viewSpot } from './slopes.ts';
import {
  storeyAt,
  type RegionMap,
  type Storey,
  tileBuildingAt,
  type TileBuilding,
  type TileRect,
} from '@co-mmo/shared';

/** True when two tile rectangles overlap. */
export function overlaps(a: TileRect, b: TileRect): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** True when (x, y) lies inside a tile rectangle. */
export function within(b: Pick<TileRect, 'x' | 'y' | 'width' | 'height'>, x: number, y: number): boolean {
  return x >= b.x && x < b.x + b.width && y >= b.y && y < b.y + b.height;
}

/** Finds a storey on `floor` covering tile (x, y). */
export function floorAt<F extends { storey: Storey }>(floors: F[], x: number, y: number, floor: number): F | undefined {
  return floors.find(({ storey: s }) => s.floor === floor && within(s, x, y) && s.covers?.[(y - s.y) * s.width + (x - s.x)] !== 0);
}

export interface VisibleFloor {
  storey: Storey;
  visible?: boolean;
}

export interface VisibleBuilding {
  building: { x: number; y: number; width: number; height: number };
  ox: number;
  oy: number;
  open: boolean;
}

export interface VisibleRegion {
  map: RegionMap;
  floors: VisibleFloor[];
  buildings: VisibleBuilding[];
  /** Buildings drawn tile by tile, and what each shows now: its outside, or the storey opened up. */
  tileBuildings?: { building: TileBuilding; showing?: string | number }[];
}

/**
 * True when an avatar (player, creature, NPC, or body) standing at (wx, wy) on
 * `floor` is visible to a player standing at `shown` on `mine`.
 */
export function isAvatarVisible(
  region: VisibleRegion | undefined,
  mine: number,
  shown: { x: number; y: number },
  wx: number,
  wy: number,
  floor: number,
  isNpc = false,
): boolean {
  // NPCs only appear on our own floor.
  if (isNpc && floor !== mine) return false;

  // Underground floors are completely isolated: only our exact floor shows.
  if (floor !== mine && (floor < 0 || mine < 0)) return false;

  if (!region) return floor === mine;

  const ox = region.map.def.at.x * region.map.width;
  const oy = region.map.def.at.y * region.map.height;
  // On a ramp's head there is no floor: they show with its landing's.
  const { x: rx, y: ry } = viewSpot(region.map, { x: wx - ox, y: wy - oy }, floor);
  const tx = Math.floor(rx);
  const ty = Math.floor(ry);

  // Whoever is inside a building drawn tile by tile shows only while their storey is the one opened up.
  const drawn = floor >= 0 && region.tileBuildings?.length ? tileBuildingAt(region.map, tx, ty, floor) : undefined;
  if (drawn && region.tileBuildings!.find((v) => v.building === drawn)?.showing !== floor) return false;

  // If the entity is on an upper floor above us:
  if (floor > mine) {
    const f = floorAt(region.floors, tx, ty, floor);
    // Upper storey must exist, be open (terrace/balcony, not an enclosed room), and be visible.
    if (!f || !f.visible || !f.storey.open) return false;
    // An upper storey over a closed building stays hidden from the ground.
    if (region.map.buildings.some((b) => overlaps(f.storey, b))) return false;
    return true;
  }

  // If the entity is on the same floor as us:
  if (floor === mine) {
    if (mine === 0) {
      // People/monsters inside a closed ground-floor building stay hidden until we step close enough to cut it open.
      const inClosedBuilding = region.buildings.some(
        (v) => !v.open && within(v.building, Math.floor(rx), Math.floor(ry)),
      );
      if (inClosedBuilding) return false;
    }
    return true;
  }

  // If the entity is on a lower floor below us (mine > 0 && floor >= 0):
  // Solid floor under our feet covers whoever stands directly beneath us.
  const from = viewSpot(region.map, shown, mine);
  const here = storeyAt(region.map, Math.floor(from.x), Math.floor(from.y), mine);
  if (here && storeyAt(region.map, tx, ty, mine) === here) return false;

  // Ground-floor buildings beneath us remain closed with their roofs on unless cut open.
  if (floor === 0) {
    const inClosedBuilding = region.buildings.some(
      (v) => !v.open && within(v.building, Math.floor(rx), Math.floor(ry)),
    );
    if (inClosedBuilding) return false;
  } else {
    // Intermediate lower terrace must exist and be visible.
    const f = floorAt(region.floors, tx, ty, floor);
    if (!f || !f.visible) return false;
  }

  return true;
}
