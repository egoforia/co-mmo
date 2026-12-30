// How high each floor stands on the screen. Most floors rise one storey of
// the land's own (floorLift). Inside a kit house whose upper floor is drawn
// in the house's own cutaway, each floor stands where the house's picture has
// that storey: the kit's storeys are nearly twice as tall, so a floor at the
// usual height would cut the house off halfway up its walls.

import { Tile, buildingKit, storeyAt, type RegionMap, type Storey, type TileRect } from '@co-mmo/shared';
import { PROJECTION } from '../projection.ts';
import { floorLift } from './depth.ts';

/** True when a storey is one open room over the whole of a building, as the house's cutaway shows it: no walls or holes of its own inside, in the house's style. */
export function fillsHouse(s: Storey, b: TileRect & { style: string }): boolean {
  if (s.open || s.building || s.art || s.style !== b.style) return false;
  if (s.x !== b.x || s.y !== b.y || s.width !== b.width || s.height !== b.height) return false;
  return s.tiles.every((t, i) => {
    const [x, y] = [i % s.width, Math.floor(i / s.width)];
    const rim = x === 0 || y === 0 || x === s.width - 1 || y === s.height - 1;
    return rim ? t === Tile.Wall : t === Tile.Floor || t === Tile.Blocked;
  });
}

/** How far up a house's picture a storey's floor lies, in bays along the ground: floor 1 is the first storey up. (The kit's sizes are named in full: taking the namespace apart would bundle all of the 3D kit.) */
export const floorRise = (spec: buildingKit.BuildingSpec, floor: number): number => buildingKit.floorTop(spec, floor) * buildingKit.C30 * buildingKit.R2;

/** Screen pixels to a bay along the ground. */
const bayPixels = (): number => PROJECTION.toScreen(buildingKit.BAY_TILES, 0).x - PROJECTION.toScreen(0, 0).x;

interface TallHouse {
  building: TileRect;
  spec: buildingKit.BuildingSpec;
}

/** Each land's houses with floors at the kit's height, worked out once for the storeys it has. */
const tall = new WeakMap<RegionMap, { storeys: number; houses: TallHouse[] }>();

function tallHouses(map: RegionMap): TallHouse[] {
  const known = tall.get(map);
  if (known?.storeys === map.storeys.length) return known.houses;
  const houses = map.buildings.flatMap((building) => {
    if (!map.storeys.some((s) => s.floor === 1 && fillsHouse(s, building))) return [];
    const spec = buildingKit.kitHouse(building)?.spec;
    return spec && spec.storeys.length > 1 ? [{ building, spec }] : [];
  });
  tall.set(map, { storeys: map.storeys.length, houses });
  return houses;
}

/** True when a storey lies wholly over a building. */
const over = (s: TileRect, b: TileRect): boolean => s.x >= b.x && s.y >= b.y && s.x + s.width <= b.x + b.width && s.y + s.height <= b.y + b.height;

/**
 * How far up the screen `floor` stands at a place of a land, in pixels. A
 * storey stands at one height all over: one reaching past a tall house's
 * walls keeps the land's.
 */
export function liftAt(map: RegionMap, x: number, y: number, floor: number): number {
  if (floor <= 0 || PROJECTION.ground.kind !== 'diamond') return floorLift(floor);
  const house = tallHouses(map).find(({ building: b }) => x >= b.x && y >= b.y && x < b.x + b.width && y < b.y + b.height);
  const storey = house && storeyAt(map, Math.floor(x), Math.floor(y), floor);
  if (!house || (storey && !over(storey, house.building))) return floorLift(floor);
  const inHouse = Math.min(floor, house.spec.storeys.length);
  return Math.round(floorRise(house.spec, inHouse) * bayPixels()) + floorLift(floor - inHouse);
}

/**
 * The world tile (not rounded) seen at a point of the drawn world on `floor`:
 * the projection turned back by its own three points. Floors inside a tall
 * house stand higher than those round it, so its own heights are tried first.
 * `origin`: the land's corner in the world.
 */
export function tileSeen(map: RegionMap, origin: { x: number; y: number }, floor: number, at: { x: number; y: number }): { x: number; y: number } {
  const o = PROJECTION.toScreen(0, 0);
  const ex = PROJECTION.toScreen(1, 0);
  const ey = PROJECTION.toScreen(0, 1);
  const [ax, ay, bx, by] = [ex.x - o.x, ex.y - o.y, ey.x - o.x, ey.y - o.y];
  const det = ax * by - bx * ay;
  const raised = (lift: number) => {
    const [sx, sy] = [at.x - o.x, at.y + lift - o.y];
    return { x: (sx * by - bx * sy) / det, y: (ax * sy - sx * ay) / det };
  };
  if (floor > 0) {
    for (const { building: b } of tallHouses(map)) {
      const lift = liftAt(map, b.x, b.y, floor);
      const spot = raised(lift);
      const [x, y] = [spot.x - origin.x, spot.y - origin.y];
      if (storeyAt(map, Math.floor(x), Math.floor(y), floor) && liftAt(map, x, y, floor) === lift) return spot;
    }
  }
  return raised(floorLift(floor));
}
