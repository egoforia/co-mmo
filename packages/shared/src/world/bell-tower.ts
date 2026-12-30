import { furnitureArt } from '../buildings.ts';
import type { BuildingSpec, StoreyLayout } from '../building-kit/spec.ts';
import { addStairs, addStorey, setOn } from '../floors.ts';
import { Tile, building, set, type Building, type RegionMap } from './map.ts';

// The Sanctum's old bell tower (egoforia 2026-12-30: "I want to be able to
// get in this tower"). It was one painted picture two tiles wide, too small
// to walk into; it now stands as a kit house of its own look (the Owner
// paints it on the Building pieces page, after the old picture): a hall on
// the ground, the ringers' floor above it, and the belfry at the top, open
// through an arch in every bay, with the temple's bell rack hung in it.

/** Its building style (land-buildings.ts). */
export const BELL_TOWER_STYLE = 'sanctum-bell-tower';

/** Its floor inside the walls, in tiles each way: two bays of the kit. */
export const BELL_TOWER_FLOOR = 4;

/** The belfry's bell rack's name on the land. */
export const BELL_RACK_ID = 'gen:landmark:bell-tower-rack';

/** What its floors are called, ground first. */
export const BELL_TOWER_FLOORS = ['Bell Tower', 'Ringers\' Floor', 'Belfry'] as const;

/** Arches in both bays of every wall. */
const OPEN: StoreyLayout = { left: { 0: 'window', 1: 'window' }, front: { 0: 'window', 1: 'window' }, right: { 0: 'window', 1: 'window' }, back: { 0: 'window', 1: 'window' } };

/**
 * Its kit shape: two bays square, three storeys under a flat roof with
 * battlements, the doorway in the east bay of its south wall (the kit's
 * left wall) and the belfry open on every side.
 */
export const BELL_TOWER_SPEC: BuildingSpec = {
  W: 2,
  D: 2,
  roof: 'flat',
  battlements: true,
  storeys: [
    { left: { 1: 'door' }, front: { 1: 'window' }, right: { 1: 'window' }, back: { 1: 'window' } },
    { left: { 0: 'window' }, front: { 0: 'window' }, right: { 0: 'window' }, back: { 0: 'window' } },
    OPEN,
  ],
};

/**
 * Stands the bell tower with the middle of its south wall's outside at
 * (x, y): where the bottom of the picture it replaces stood. Its walls are
 * a tile thick all round, its doorway on the kit's bays.
 */
export function layBellTower(map: RegionMap, x: number, y: number): Building {
  const n = BELL_TOWER_FLOOR;
  // The wall ring's top-left corner: the floor's west edge on x - n / 2, its south wall the row above y.
  const [left, top] = [Math.floor(x) - n / 2 - 1, Math.floor(y) - n - 2];
  const tower = building(map, left, top, n, n, BELL_TOWER_STYLE);
  // building() opens the middle of the south wall; on two bays the doorway takes the east one.
  for (const dx of [0, 1]) set(map, tower.door.x + dx, tower.door.y, Tile.Wall);
  tower.door = { x: left + 1 + 2, y: tower.door.y };
  for (const dx of [0, 1]) set(map, tower.door.x + dx, tower.door.y, Tile.Door);
  tower.kit = structuredClone(BELL_TOWER_SPEC);
  map.buildings.push(tower);
  const [fx, fy] = [left + 1, top + 1];
  for (const floor of [1, 2]) addStorey(map, tower, floor, BELL_TOWER_STYLE);
  // Up from the north-west corner of the hall, then on up from the middle of the ringers' floor.
  addStairs(map, { kind: 'stairs', x: fx, y: fy + 1, width: 2, height: 1, from: 0, names: { lower: BELL_TOWER_FLOORS[0], upper: BELL_TOWER_FLOORS[1] } });
  addStairs(map, { kind: 'stairs', x: fx + 2, y: fy + 2, width: 2, height: 1, from: 1, names: { lower: BELL_TOWER_FLOORS[1], upper: BELL_TOWER_FLOORS[2] } });
  // The bell rack along the belfry's north wall, clear of the stairs' head.
  // A name of its own, so saved edits that pointed at the old tower's picture find nothing rather than the rack.
  map.landmarks.push({ id: BELL_RACK_ID, asset: furnitureArt('sanctum-temple', 'bell-rack'), x: fx + 1.5, y: fy + 1, footprint: { width: 3, height: 1 }, floor: 2 });
  for (let i = 0; i < 3; i++) setOn(map, 2, fx + i, fy, Tile.Blocked);
  return tower;
}
