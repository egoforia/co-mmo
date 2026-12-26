import { edgeOf, standWall, takeDownWall } from '../edge-walls.ts';
import { floorChecks, setOn, tryFlight, type Storey } from '../floors.ts';
import { takeAwayRamp } from '../floors/ramps.ts';
import { Tile, isBlocking, pieceBox, set, tileAt, type RegionMap } from '../world/map.ts';
import { ACROSS, boundsOf, coverOf, doorEnd, footprintOf, outsideEdges, type PlanTile, type StoreyPlan } from './plan.ts';
import { towerTiles, towersOn } from './crowns.ts';
import type { TileBuilding } from './standing.ts';

// Standing a tile building on a land. Its floors are plain floor tiles, its
// outside edges are edge walls (edge-walls.ts), so walking, paths and sight
// need to learn nothing new; its upper floors are storeys that cover only
// its own tiles, joined by stairs wherever a flight fits.

/** What a tile building's walls are called, apart from the Wall tool's. */
const wallId = (id: string) => `${id}:walls`;

/** The storey a plan makes on floor `floor`: its rectangle, with only the plan's tiles in it. */
function storeyOf(plan: StoreyPlan, floor: number, style: string, building: string): Storey {
  const box = boundsOf(plan.tiles);
  const tiles = new Uint8Array(box.width * box.height).fill(Tile.Blocked);
  const covers = new Uint8Array(tiles.length);
  for (const [x, y] of plan.tiles) {
    const i = (y - box.y) * box.width + (x - box.x);
    tiles[i] = Tile.Floor;
    covers[i] = 1;
  }
  return { ...box, floor, tiles, style, covers, building };
}

/** Tiles kept clear of stairs: each doorway's, and the two rows inside it. */
function doorRoom(ground: StoreyPlan): (x: number, y: number) => boolean {
  const kept = (ground.doors ?? []).flatMap((d): PlanTile[] => {
    const [dx, dy] = ACROSS[d[2]];
    return [d, doorEnd(d)].flatMap(([x, y]): PlanTile[] => [[x, y], [x - dx, y - dy]]);
  });
  return coverOf(kept);
}

/** Joins two storeys by a flight on tiles both cover, with a row of floor to step off onto at either end. */
function joinStoreys(map: RegionMap, b: TileBuilding, from: number, known: ReadonlySet<string>): boolean {
  const [below, above] = [coverOf(b.storeys[from]!.tiles), coverOf(b.storeys[from + 1]!.tiles)];
  const door = from ? () => false : doorRoom(b.storeys[0]!);
  // Wholly inside the storey below or, off the ground, wholly under the open part of the one above: never through a wall.
  const spots = (indoors: boolean) => b.storeys[from + 1]!.tiles.filter(([x, y]) => {
    for (const dx of [0, 1]) for (const dy of [-1, 0, 1]) if (below(x + dx, y + dy) !== indoors || !above(x + dx, y + dy)) return false;
    return !door(x, y) && !door(x + 1, y);
    // From the north-west, then the south-east for the next flight, so two flights do not crowd one corner.
  }).sort((p, q) => (p[1] - q[1] || p[0] - q[0]) * (from % 2 ? -1 : 1));
  const flight = ([x, y]: PlanTile, outdoors: boolean) => tryFlight(map, { x, y, width: 2, height: 1 }, from, 'stairs', known, outdoors);
  return spots(true).some((t) => flight(t, false)) || (!from && spots(false).some((t) => flight(t, true)));
}

/**
 * Stands a tile building on a land: floor, walls, upper storeys and the
 * stairs between them. Trees and rocks round it make way; `furniture` is the
 * tiles that pieces already standing inside block. False, with the
 * land possibly part changed, when a flight of stairs does not fit; the
 * caller tries it on a copy first.
 */
export function layTileBuilding(map: RegionMap, b: TileBuilding, furniture: { x: number; y: number; floor: number }[] = []): boolean {
  const known = new Set(floorChecks(map));
  const ground = b.storeys[0]!;
  for (const [x, y] of ground.tiles) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (isBlocking(tileAt(map, x + dx, y + dy))) set(map, x + dx, y + dy, Tile.Ground);
  }
  // Under a part that hangs over, the land stays as it was but for what would grow through the floor.
  for (const [x, y] of footprintOf(b.storeys)) if (tileAt(map, x, y) === Tile.Tree || tileAt(map, x, y) === Tile.Rock) set(map, x, y, Tile.Ground);
  for (const [x, y] of ground.tiles) set(map, x, y, Tile.Floor);
  b.storeys.forEach((plan, floor) => {
    if (floor) map.storeys.push(storeyOf(plan, floor, b.style, b.id));
    for (const e of outsideEdges(plan)) {
      if (e.fill === 'door-start' || e.fill === 'door-end') takeDownWall(map, e.x, e.y, e.side, floor);
      else standWall(map, { id: wallId(b.id), floor, style: b.style, height: 'full', building: b.id }, e.x, e.y, e.side);
    }
  });
  (map.tileBuildings ??= []).push(b);
  b.storeys.forEach((plan, floor) => {
    for (const [x, y] of plan.pillars ?? []) setOn(map, floor, x, y, Tile.Blocked);
    // A tower is solid: on the ground all of it, upstairs what of it is in a room.
    const covers = coverOf(plan.tiles);
    for (const [x, y] of towersOn(b.storeys, floor)) if (!floor || covers(x, y)) setOn(map, floor, x, y, Tile.Blocked);
  });
  for (const t of furniture) setOn(map, t.floor, t.x, t.y, Tile.Blocked);
  for (let from = 0; from + 1 < b.storeys.length; from++) if (!joinStoreys(map, b, from, known)) return false;
  return true;
}

/**
 * Takes a tile building down: its floor becomes open ground, its walls,
 * storeys and stairs go, and so does the furniture inside, unless `keep`
 * says it stays (the building is about to be laid again round it).
 */
export function takeTileBuilding(map: RegionMap, b: TileBuilding, keep?: (tiles: PlanTile[], floor: number) => boolean): void {
  const covers = b.storeys.map((s) => coverOf(s.tiles));
  map.tileBuildings = (map.tileBuildings ?? []).filter((t) => t !== b);
  for (const [floor, plan] of b.storeys.entries()) for (const e of outsideEdges(plan)) if (ownsWall(map, b, e, floor)) takeDownWall(map, e.x, e.y, e.side, floor);
  // Its stairs first, while the floors they stand on are still there to be given back.
  for (const w of map.stairways.filter((w) => covers[w.upper]?.(w.x, w.y))) takeAwayRamp(map, w);
  map.storeys = map.storeys.filter((s) => s.building !== b.id);
  for (const [x, y] of [...b.storeys[0]!.tiles, ...(b.storeys[0]!.pillars ?? []), ...(b.storeys[0]!.towers ?? []).flatMap(towerTiles)]) set(map, x, y, Tile.Ground);
  map.landmarks = map.landmarks.filter((l) => {
    const floor = l.floor ?? 0;
    const box = pieceBox(l);
    const tiles: PlanTile[] = [];
    for (let y = box.top; y < box.top + box.height; y++) for (let x = box.left; x < box.left + box.width; x++) tiles.push([x, y]);
    return !tiles.some(([x, y]) => covers[floor]?.(x, y)) || Boolean(keep?.(tiles, floor));
  });
}

/** True when the wall on an outside edge is the building's own, not one of the Wall tool's laid there since. */
function ownsWall(map: RegionMap, b: TileBuilding, e: { x: number; y: number; side: Parameters<typeof edgeOf>[2] }, floor: number): boolean {
  const at = edgeOf(e.x, e.y, e.side);
  return Boolean(map.edgeWalls?.some((w) => w.building === b.id && w.floor === floor && w.along === at.along && w.x === at.x && w.y === at.y));
}
