import { furnitureArt } from '../buildings.ts';
import type { BuildingSpec } from '../building-kit/spec.ts';
import { addStairs, addStorey, setOn } from '../floors.ts';
import { Tile, building, type Building, type RegionMap } from './map.ts';

// The Sanctum's old bell tower (egoforia 2026-12-30: "I want to be able to
// get in this tower"). It was one painted picture two tiles wide, too small
// to walk into; it now stands as a kit house of its own look (the Owner
// paints it on the Building pieces page, after the old picture): a hall on
// the ground, the ringers' floor above it, and the belfry at the top, open
// through an arch in every bay, with the big bell hung in it.

/** Its building style (land-buildings.ts). */
export const BELL_TOWER_STYLE = 'sanctum-bell-tower';

/** Its floor inside the walls, in tiles each way: two bays of the kit. */
export const BELL_TOWER_FLOOR = 4;

/** The big bell's name on the land. */
export const BELL_ID = 'gen:landmark:bell-tower-bell';

/** What its floors are called, ground first. */
export const BELL_TOWER_FLOORS = ['Bell Tower', 'Ringers\' Floor', 'Belfry'] as const;

/**
 * Its kit shape: a form of its own (building-kit/bell-tower.ts), two bays
 * square and three storeys, after its old picture: whole stone walls, the
 * doorway in the middle of its south wall, and a broken, open belfry with
 * the bell in it.
 */
export const BELL_TOWER_SPEC: BuildingSpec = { W: 2, D: 2, roof: false, form: 'bell-tower', storeys: [{}, {}, {}] };

/**
 * Stands the bell tower with the middle of its south wall's outside at
 * (x, y): where the bottom of the picture it replaces stood. Its walls are
 * a tile thick all round, its doorway in the middle.
 */
export function layBellTower(map: RegionMap, x: number, y: number): Building {
  const n = BELL_TOWER_FLOOR;
  // The wall ring's top-left corner: the floor's west edge on x - n / 2, its south wall the row above y.
  const [left, top] = [Math.floor(x) - n / 2 - 1, Math.floor(y) - n - 2];
  const tower = building(map, left, top, n, n, BELL_TOWER_STYLE);
  tower.kit = structuredClone(BELL_TOWER_SPEC);
  map.buildings.push(tower);
  const [fx, fy] = [left + 1, top + 1];
  for (const floor of [1, 2]) addStorey(map, tower, floor, BELL_TOWER_STYLE);
  // The big bell in the middle of the belfry, open floor on every side of it; laid before the stairs, so their landing falls clear of it.
  // A name of its own, so saved edits that pointed at the old tower's picture find nothing rather than the bell.
  map.landmarks.push({ id: BELL_ID, asset: furnitureArt(BELL_TOWER_STYLE, 'bell'), x: fx + 2, y: fy + 3, footprint: { width: 2, height: 2 }, floor: 2 });
  for (const [dx, dy] of [[1, 1], [2, 1], [1, 2], [2, 2]] as const) setOn(map, 2, fx + dx, fy + dy, Tile.Blocked);
  // Up from the north-west corner of the hall, then on up in the north-east corner, clear of the bell.
  addStairs(map, { kind: 'stairs', x: fx, y: fy + 1, width: 2, height: 1, from: 0, names: { lower: BELL_TOWER_FLOORS[0], upper: BELL_TOWER_FLOORS[1] } });
  addStairs(map, { kind: 'stairs', x: fx + 2, y: fy, width: 2, height: 1, from: 1, names: { lower: BELL_TOWER_FLOORS[1], upper: BELL_TOWER_FLOORS[2] } });
  return tower;
}
