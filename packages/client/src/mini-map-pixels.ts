import { Tile, tileBuildingAt, type RegionMap } from '@co-mmo/shared';
import { BLOCKED_COLOR, landColors } from './land-colors.ts';

// The mini map's picture of each floor, in plain pixels: one flat colour for
// each kind of ground, as in God's View and the world editor's Plan camera.
// No painted picture is used, so it is ready before any art has arrived and
// takes a few milliseconds (copying the painted tiles took a second).

/** Pixels across one tile in a floor's picture: enough for a wall on a tile's side to be thinner than a tile. */
export const PLAN_PIXELS = 4;

/** A part of a floor's picture and the tiles it covers; `pixels` is RGBA, PLAN_PIXELS to a tile each way. */
export interface PlanPiece {
  pixels: Uint8ClampedArray<ArrayBuffer>;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Stairs and ladders, marked by the way they take you, as their labels in the world are. */
const STAIRS_UP = '#ffd359';
const STAIRS_DOWN = '#8ee8f5';

/** A `#rrggbb` colour as one solid pixel: red, green, blue and alpha, in the order they lie in memory. */
function pixel(color: string): number {
  const n = Number.parseInt(color.slice(1), 16);
  return new Uint32Array(new Uint8Array([n >> 16, (n >> 8) & 255, n & 255, 255]).buffer)[0]!;
}

/** Tiles `width` by `height` to put colours down on; left alone, a place is see-through. */
class Sheet {
  readonly bytes: Uint8ClampedArray<ArrayBuffer>;
  private readonly pixels: Uint32Array;

  constructor(readonly x: number, readonly y: number, readonly width: number, readonly height: number) {
    this.bytes = new Uint8ClampedArray(width * height * PLAN_PIXELS * PLAN_PIXELS * 4);
    this.pixels = new Uint32Array(this.bytes.buffer);
  }

  /** Fills a box given in pixels from the sheet's corner, as far as it lies on the sheet. */
  fill(left: number, top: number, wide: number, high: number, color: number): void {
    const across = this.width * PLAN_PIXELS;
    const [from, to] = [Math.max(0, left), Math.min(across, left + wide)];
    for (let y = Math.max(0, top); y < Math.min(this.height * PLAN_PIXELS, top + high); y++) if (from < to) this.pixels.fill(color, y * across + from, y * across + to);
  }

  /** Fills a box of the land's tiles. */
  tiles(x: number, y: number, wide: number, high: number, color: number): void {
    this.fill((x - this.x) * PLAN_PIXELS, (y - this.y) * PLAN_PIXELS, wide * PLAN_PIXELS, high * PLAN_PIXELS, color);
  }

  piece(): PlanPiece {
    return { pixels: this.bytes, x: this.x, y: this.y, width: this.width, height: this.height };
  }
}

/**
 * A floor of a region as the mini map shows it: the whole land for the
 * ground (buildings as their floor plans), or each storey of a floor above
 * or below it over its own rectangle.
 */
export function floorPixels(map: RegionMap, floor: number): PlanPiece[] {
  const colors = tileColors(map.def.biome);
  if (floor !== 0) {
    return map.storeys.filter((s) => s.floor === floor).map((s) => {
      const sheet = new Sheet(s.x, s.y, s.width, s.height);
      for (let y = 0; y < s.height; y++) {
        for (let x = 0; x < s.width; x++) {
          const i = y * s.width + x;
          if (s.covers?.[i] !== 0) sheet.tiles(s.x + x, s.y + y, 1, 1, colors[shownTile(map, floor, s.x + x, s.y + y, s.tiles[i]!)]!);
        }
      }
      return finish(sheet, map, floor);
    });
  }
  const sheet = new Sheet(0, 0, map.width, map.height);
  // A gathering spot blocks its tile, but only those who sense it may know it is there.
  const secret = new Set(map.spots.map((s) => s.y * map.width + s.x));
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const i = y * map.width + x;
      const t = secret.has(i) ? spotGround(map, x, y) : shownTile(map, 0, x, y, map.tiles[i]!);
      const inside = t === Tile.Ground && map.tileBuildings?.length ? tileBuildingAt(map, x, y) : undefined;
      sheet.tiles(x, y, 1, 1, colors[inside ? Tile.Floor : t]!);
    }
  }
  return [finish(sheet, map, 0)];
}

/** A floor's tile as the map shows it: a mountain is solid under its higher tiers, which is rock and not something put down there. */
function shownTile(map: RegionMap, floor: number, x: number, y: number, t: Tile): Tile {
  if (t !== Tile.Blocked) return t;
  const under = map.storeys.some((s) => s.mountain && s.floor > floor && x >= s.x && y >= s.y && x < s.x + s.width && y < s.y + s.height && s.covers?.[(y - s.y) * s.width + x - s.x] !== 0);
  return under ? Tile.Rock : t;
}

/** The ground to show in a gathering spot's place: what lies around it, so a gap in a road doesn't give it away. */
function spotGround(map: RegionMap, x: number, y: number): Tile {
  const at = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height ? undefined : map.tiles[ty * map.width + tx]);
  const around = [at(x, y - 1), at(x, y + 1), at(x - 1, y), at(x + 1, y)];
  if (around.includes(Tile.Floor)) return Tile.Floor;
  return around.filter((n) => n === Tile.Path).length >= 2 ? Tile.Path : Tile.Ground;
}

/** The colour of each Tile, by its value. */
function tileColors(biome: string): number[] {
  const c = landColors(biome);
  const by: Record<Tile, string> = {
    [Tile.Ground]: c.ground,
    [Tile.Path]: c.path,
    [Tile.Bridge]: c.path,
    [Tile.Water]: c.water,
    [Tile.Tree]: c.tree,
    [Tile.Rock]: c.rock,
    [Tile.Wall]: c.wall,
    [Tile.Floor]: c.floor,
    [Tile.Door]: c.floor,
    [Tile.Blocked]: BLOCKED_COLOR,
  };
  const colors: number[] = [];
  for (const [tile, color] of Object.entries(by)) colors[Number(tile)] = pixel(color);
  return colors;
}

/** Puts the walls on tiles' sides and the stairs of a floor on top of its tiles. */
function finish(sheet: Sheet, map: RegionMap, floor: number): PlanPiece {
  const wall = pixel(landColors(map.def.biome).wall);
  for (const w of map.edgeWalls ?? []) {
    if (w.floor !== floor) continue;
    const [left, top] = [(w.x - sheet.x) * PLAN_PIXELS, (w.y - sheet.y) * PLAN_PIXELS];
    // A wall on the far side of the last tiles belongs to the tile past them: it takes the sheet's last pixel.
    if (w.along === 'h') sheet.fill(left, top === sheet.height * PLAN_PIXELS ? top - 1 : top, PLAN_PIXELS, 1, wall);
    else sheet.fill(left === sheet.width * PLAN_PIXELS ? left - 1 : left, top, 1, PLAN_PIXELS, wall);
  }
  for (const s of map.stairways) {
    if (s.lower === floor || s.upper === floor) sheet.tiles(s.x, s.y, s.width, s.height, pixel(s.lower === floor ? STAIRS_UP : STAIRS_DOWN));
  }
  return sheet.piece();
}
