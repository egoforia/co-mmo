import { Tile, tileAt, type Building, type RegionMap } from '../world/map.ts';
import { BAY_TILES, kitHouse } from './houses.ts';
import { K } from './sizes.ts';
import { BELL_TOWER_WALL_FACES, KIT_WALL_FACES, type WallFaces } from './wall-faces.ts';

// The hitbox of a kit house's walls. In the land a house's walls are a ring
// of wall tiles round its floor, but its kit house draws them on the floor's
// edges, a quarter of a tile thick. Bodies are stopped by the walls as drawn
// (the Owner's choice of 2026-12-31), not by the whole ring: a band along
// each edge of the floor, as far out and in as the wall's faces, broken
// where the ring has a doorway. The ring's tiles stay wall tiles, so paths,
// spawns and the editor still treat them as taken; on floors above the
// ground the ring stays solid too, past the walls being thin air.

/** A box of tiles, (x, y) its north-west corner. */
export interface TileBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A kit house as its walls stop bodies: its floor's edges and how far the walls reach either side of them, in tiles. */
interface HouseWalls {
  left: number;
  top: number;
  right: number;
  bottom: number;
  out: number;
  in: number;
  /** A kit doorway is drawn narrower than its two door tiles; a form of its own (the bell tower) is open across them. */
  doorWidth?: number;
}

const found = new WeakMap<Building, { style: string; kit: Building['kit']; walls: HouseWalls | undefined }>();

/** How a building's walls stop bodies, when it stands as a kit house; worked out once for each look and shape. */
function wallsOf(b: Building): HouseWalls | undefined {
  const known = found.get(b);
  if (known && known.style === b.style && known.kit === b.kit) return known.walls;
  const house = kitHouse(b);
  let walls: HouseWalls | undefined;
  if (house) {
    const faces: WallFaces = house.spec.form === 'bell-tower' ? BELL_TOWER_WALL_FACES : KIT_WALL_FACES;
    walls = { ...house.floor, out: faces.out * BAY_TILES, in: faces.in * BAY_TILES, ...(house.spec.form ? {} : { doorWidth: K.doorW * BAY_TILES }) };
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

/**
 * The stretches along one side of a house its wall stands on, from its ring
 * tiles `from` to `to`: wall tiles are wall, a run of others a doorway,
 * narrowed to the house's doorway width about its middle.
 */
function solidRuns(from: number, to: number, isWall: (i: number) => boolean, doorWidth: number | undefined): [number, number][] {
  const runs: [number, number][] = [];
  const push = (a: number, b: number) => {
    const last = runs[runs.length - 1];
    if (last && last[1] === a) last[1] = b;
    else runs.push([a, b]);
  };
  let i = from;
  while (i <= to) {
    const wall = isWall(i);
    let j = i;
    while (j + 1 <= to && isWall(j + 1) === wall) j++;
    if (wall) push(i, j + 1);
    else if (doorWidth !== undefined && j + 1 - i > doorWidth) {
      const mid = (i + j + 1) / 2;
      push(i, mid - doorWidth / 2);
      push(mid + doorWidth / 2, j + 1);
    }
    i = j + 1;
  }
  return runs;
}

/** The boxes a kit house's walls stop bodies in on a floor (the ground unless said): one along each stretch of wall, as thick as it is drawn. */
export function kitWallBoxes(map: RegionMap, b: Building, floor = 0): TileBox[] {
  const w = wallsOf(b);
  if (!w) return [];
  const wallAt = (tx: number, ty: number) => tileAt(map, tx + 0.5, ty + 0.5, floor) === Tile.Wall;
  const boxes: TileBox[] = [];
  const [x0, x1, y0, y1] = [w.left - w.out, w.right + w.out, w.top - w.out, w.bottom + w.out];
  const clip = (a: number, b2: number, lo: number, hi: number): [number, number] | undefined => {
    const [p, q] = [Math.max(a, lo), Math.min(b2, hi)];
    return q > p ? [p, q] : undefined;
  };
  const along = (runs: [number, number][], lo: number, hi: number, make: (p: number, q: number) => TileBox) => {
    for (const [a, c] of runs) {
      const span = clip(a, c, lo, hi);
      if (span) boxes.push(make(span[0], span[1]));
    }
  };
  // West and east walls run down the ring's columns, corners included; north and south along its rows.
  const rows = (col: number) => solidRuns(w.top - 1, w.bottom, (ty) => wallAt(col, ty), w.doorWidth);
  const cols = (row: number) => solidRuns(w.left - 1, w.right, (tx) => wallAt(tx, row), w.doorWidth);
  along(rows(w.left - 1), y0, y1, (p, q) => ({ x: w.left - w.out, y: p, w: w.out + w.in, h: q - p }));
  along(rows(w.right), y0, y1, (p, q) => ({ x: w.right - w.in, y: p, w: w.out + w.in, h: q - p }));
  along(cols(w.top - 1), x0, x1, (p, q) => ({ x: p, y: w.top - w.out, w: q - p, h: w.out + w.in }));
  along(cols(w.bottom), x0, x1, (p, q) => ({ x: p, y: w.bottom - w.in, w: q - p, h: w.out + w.in }));
  return boxes;
}

/** True when a body of half-width `r` at (x, y) on a floor would overlap the drawn walls of a kit house. */
export function touchesKitWall(map: RegionMap, x: number, y: number, floor: number, r: number): boolean {
  for (const b of map.buildings) {
    if (x + r <= b.x || y + r <= b.y || x - r >= b.x + b.width || y - r >= b.y + b.height) continue;
    for (const box of kitWallBoxes(map, b, floor)) {
      if (x + r > box.x && x - r < box.x + box.w && y + r > box.y && y - r < box.y + box.h) return true;
    }
  }
  return false;
}
