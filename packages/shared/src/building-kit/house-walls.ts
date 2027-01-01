import { Tile, tileAt, type Building, type RegionMap } from '../world/map.ts';
import type { Corner } from './crown.ts';
import { BAY_TILES, kitHouse } from './houses.ts';
import { BELL_TOWER_WALL_FACES, KIT_WALL_FACES, type WallFaces } from './wall-faces.ts';

// The hitbox of a kit house's walls. In the land a house's walls are a ring
// of wall tiles round its floor, but its kit house draws them on the floor's
// edges, a quarter of a tile thick. Bodies are stopped by the walls as drawn
// (the Owner's choice of 2026-12-31), not by the whole ring: a band along
// each edge of the floor, as far out and in as the wall's faces, broken
// across the ring's door tiles (both of them, so a body walking tile by tile
// still goes through), and each corner tower as a solid square. The ring's
// tiles stay wall tiles, so paths, spawns and the editor still treat them as
// taken; on floors above the ground the ring stays solid too, past the walls
// being thin air.

/** A box of tiles, (x, y) its north-west corner. */
export interface TileBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A kit house as its walls stop bodies: its floor's edges, how far the walls reach either side of them, and its towers, in tiles. */
interface HouseWalls {
  left: number;
  top: number;
  right: number;
  bottom: number;
  out: number;
  in: number;
  /**
   * Its corner towers' squares (a round one by the square round it), kept to
   * the building's own tiles: a big tower is drawn a little past its ring,
   * over the clearing, where the land lets things stand, so the hitbox stops
   * at the ring as the wall tiles did before.
   */
  towers: TileBox[];
}

/** Where a kit corner is, in bays: a runs north and b west from the floor's south-east corner (houses.ts). */
const CORNER_AT: Record<Corner, (W: number, D: number) => [number, number]> = {
  'front-left': () => [0, 0],
  'front-right': (W) => [W, 0],
  'back-left': (_W, D) => [0, D],
  'back-right': (W, D) => [W, D],
};

const found = new WeakMap<Building, { style: string; kit: Building['kit']; walls: HouseWalls | undefined }>();

/** How a building's walls stop bodies, when it stands as a kit house; worked out once for each look and shape. */
function wallsOf(b: Building): HouseWalls | undefined {
  const known = found.get(b);
  if (known && known.style === b.style && known.kit === b.kit) return known.walls;
  const house = kitHouse(b);
  let walls: HouseWalls | undefined;
  if (house) {
    const faces: WallFaces = house.spec.form === 'bell-tower' ? BELL_TOWER_WALL_FACES : KIT_WALL_FACES;
    const { right, bottom } = house.floor;
    const towers = (house.spec.towers ?? []).map((t): TileBox => {
      const [a, c] = CORNER_AT[t.corner](house.spec.W, house.spec.D);
      const half = ((t.size ?? 1) * BAY_TILES) / 2;
      const [mx, my] = [right - c * BAY_TILES, bottom - a * BAY_TILES];
      const [x0, y0] = [Math.max(b.x, mx - half), Math.max(b.y, my - half)];
      const [x1, y1] = [Math.min(b.x + b.width, mx + half), Math.min(b.y + b.height, my + half)];
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    });
    walls = { ...house.floor, out: faces.out * BAY_TILES, in: faces.in * BAY_TILES, towers };
  }
  found.set(b, { style: b.style, kit: b.kit, walls });
  return walls;
}

/**
 * True when tile (tx, ty) of a floor is in the ring of wall tiles round a kit
 * house, whose walls stop bodies only where they are drawn. Only on the
 * ground: on a floor above, past the walls is a fall, so the ring stays
 * solid and only the walls' inner faces are drawn to.
 */
export function inKitHouseRing(map: RegionMap, tx: number, ty: number, floor = 0): boolean {
  if (floor !== 0) return false;
  for (const b of map.buildings) {
    if (tx < b.x || ty < b.y || tx >= b.x + b.width || ty >= b.y + b.height) continue;
    const w = wallsOf(b);
    if (w && (tx < w.left || ty < w.top || tx >= w.right || ty >= w.bottom)) return true;
  }
  return false;
}

/** The runs of wall tiles along one side of a house's ring, tiles `from` to `to`; doorways fall between them. */
function wallRuns(from: number, to: number, isWall: (i: number) => boolean): [number, number][] {
  const runs: [number, number][] = [];
  for (let i = from; i <= to; i++) {
    if (!isWall(i)) continue;
    const last = runs[runs.length - 1];
    if (last && last[1] === i) last[1] = i + 1;
    else runs.push([i, i + 1]);
  }
  return runs;
}

/** True when a floor is one of the house's own: the ground, or a storey over exactly its tiles (not a cellar or terrace that only reaches under or over it). */
function ownFloor(map: RegionMap, b: Building, floor: number): boolean {
  return floor === 0 || map.storeys.some((s) => s.floor === floor && s.x === b.x && s.y === b.y && s.width === b.width && s.height === b.height);
}

/** The boxes a kit house's walls stop bodies in on a floor (the ground unless said): one along each stretch of wall, as thick as it is drawn, and its towers. */
export function kitWallBoxes(map: RegionMap, b: Building, floor = 0): TileBox[] {
  const w = wallsOf(b);
  if (!w || !ownFloor(map, b, floor)) return [];
  const wallAt = (tx: number, ty: number) => tileAt(map, tx + 0.5, ty + 0.5, floor) === Tile.Wall;
  const boxes: TileBox[] = [...w.towers];
  const along = (runs: [number, number][], lo: number, hi: number, make: (p: number, q: number) => TileBox) => {
    for (const [a, c] of runs) {
      const [p, q] = [Math.max(a, lo), Math.min(c, hi)];
      if (q > p) boxes.push(make(p, q));
    }
  };
  const [x0, x1, y0, y1] = [w.left - w.out, w.right + w.out, w.top - w.out, w.bottom + w.out];
  // West and east walls run down the ring's columns, corners included; north and south along its rows.
  const rows = (col: number) => wallRuns(w.top - 1, w.bottom, (ty) => wallAt(col, ty));
  const cols = (row: number) => wallRuns(w.left - 1, w.right, (tx) => wallAt(tx, row));
  along(rows(w.left - 1), y0, y1, (p, q) => ({ x: w.left - w.out, y: p, w: w.out + w.in, h: q - p }));
  along(rows(w.right), y0, y1, (p, q) => ({ x: w.right - w.in, y: p, w: w.out + w.in, h: q - p }));
  along(cols(w.top - 1), x0, x1, (p, q) => ({ x: p, y: w.top - w.out, w: q - p, h: w.out + w.in }));
  along(cols(w.bottom), x0, x1, (p, q) => ({ x: p, y: w.bottom - w.in, w: q - p, h: w.out + w.in }));
  return boxes;
}

/** True when a body of half-width `r` at (x, y) on a floor would overlap the drawn walls of a kit house. */
export function touchesKitWall(map: RegionMap, x: number, y: number, floor: number, r: number): boolean {
  for (const b of map.buildings) {
    // Its walls and towers all lie on its own tiles.
    if (x + r <= b.x || y + r <= b.y || x - r >= b.x + b.width || y - r >= b.y + b.height) continue;
    for (const box of kitWallBoxes(map, b, floor)) {
      if (x + r > box.x && x - r < box.x + box.w && y + r > box.y && y - r < box.y + box.h) return true;
    }
  }
  return false;
}
