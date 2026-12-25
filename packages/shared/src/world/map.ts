// The region map and its tiles (docs/architecture.md): the tile kinds, what a
// laid-out region holds, and the small tools that read and set its tiles. Split
// from world.ts so floors, world edits and the layouts can use them without
// importing the code that lays out a whole region (which imports them back).

import type { LoreTopic } from '../lore/types.ts';
import type { EdgeWall } from '../edge-walls.ts';
import type { BuildingSpec } from '../building-kit/spec.ts';
import type { Stairway, Storey } from '../floors.ts';
import type { ShopDef } from '../kit.ts';
import type { TileBuilding } from '../tile-buildings/standing.ts';
import type { CreatureTune } from '../creature-tune.ts';
import type { Light } from '../light.ts';
import type { Weather } from '../sky.ts';
import type { Routine } from '../routines.ts';
import type { GatherSpot } from '../gathering.ts';
import type { RegionDef } from '../world.ts';
import type { PieceAngle } from '../piece-angles.ts';
import { FIT_BLOCKS_REACH, fitOf } from '../asset-fit.ts';

export enum Tile {
  /** The biome's own ground (meadow, moss, sand, dunes). */
  Ground = 0,
  /** Old pilgrim road of Sanctum flagstones, linking regions. */
  Path = 1,
  Water = 2,
  Tree = 3,
  Rock = 4,
  /** Under a landmark: drawn as ground, never walkable. */
  Blocked = 5,
  /** Wooden floor inside a building, part of the region so players walk straight in. */
  Floor = 6,
  /** A building's timber wall. */
  Wall = 7,
  /** An open doorway in a building's wall: walk through it to go inside. */
  Door = 8,
  /** Wooden planks where a road crosses water. */
  Bridge = 9,
}

const BLOCKING = new Set<Tile>([Tile.Water, Tile.Tree, Tile.Rock, Tile.Blocked, Tile.Wall]);

export function isBlocking(tile: Tile): boolean {
  return BLOCKING.has(tile);
}

export type Side = 'north' | 'south' | 'east' | 'west';

export const OPPOSITE: Record<Side, Side> = { north: 'south', south: 'north', east: 'west', west: 'east' };

export const SIDES: Side[] = ['north', 'east', 'south', 'west'];

/** One step across the world grid toward a side. */
export const SIDE_STEP: Record<Side, { x: number; y: number }> = { north: { x: 0, y: -1 }, south: { x: 0, y: 1 }, east: { x: 1, y: 0 }, west: { x: -1, y: 0 } };

/** A large painted set piece; its footprint tiles are blocked. */
export interface Landmark {
  /** Its name on this land, the same every time it is laid out (world-edits/names.ts). */
  id?: string;
  asset: string;
  /** Bottom centre of the art, in tiles. */
  x: number;
  y: number;
  footprint: { width: number; height: number };
  /** The floor it stands on (floors.ts), when not the ground. */
  floor?: number;
  /** The way it stands (piece-angles.ts), when not as painted; `footprint` is already turned. */
  angle?: PieceAngle;
}

/** Where an NPC starts; on the server, where they stand now as they stroll. */
export interface NpcPlacement {
  id: string;
  name: string;
  asset: string;
  x: number;
  y: number;
  /** The floor they live on (floors.ts), when not the ground. */
  floor?: number;
  /** Their own words, shop and hours, given in the world editor; else the game's tables by their id (NPC_GREETINGS, SHOPS, NPC_ROUTINES). */
  greeting?: string;
  shop?: ShopDef;
  routine?: Partial<Routine>;
  /** Stories they tell when asked, after any the launch world gives them (lore/stories.ts). */
  stories?: LoreTopic[];
}

/** A monster's home; the world editor may change its level, ways and hours, and give it a patrol path (creature-tune.ts). */
export interface CreatureSpawn extends CreatureTune {
  kind: string;
  name: string;
  asset: string;
  x: number;
  y: number;
  /** The floor it lives on (floors.ts), when not the ground. */
  floor?: number;
  /** The edit whose spawn it belongs to, so the editor changes and takes away the spawn as one. */
  spawn?: string;
  /** The camp it stands in (camps.ts): its camp mates all join a fight one of them is in. */
  camp?: string;
  /** It leads its camp (champions.ts): born a champion, and its camp hits harder while it stands. */
  leads?: boolean;
}

/**
 * A walled building. From afar players see its exterior art; close by, the
 * art fades to show the floor and furniture inside.
 */
export interface Building {
  /** Its name on this land, the same every time it is laid out (world-edits/names.ts). */
  id?: string;
  /** Top-left corner of the walls, in tiles; the size includes the walls. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Left tile of the two-tile doorway, in the south wall. */
  door: { x: number; y: number };
  /** Its look, outside and in: a key of BUILDING_STYLES. */
  style: string;
  /**
   * How wide the outside art is drawn, in tiles. The art's door is painted at
   * the middle of its bottom edge, so it is drawn centred on the doorway.
   */
  exteriorWidth: number;
  /**
   * Picture ids its floor, walls and walkways are drawn in instead of its
   * style's tiles: a building put together from a kit's pieces (the sea
   * cave), which shows no outside picture, its rock seen from above.
   */
  art?: TileArt;
  /** Built to this kit spec (the world editor's kit building designer) instead of the one its style gives. */
  kit?: BuildingSpec;
  /** Wall tiles drawn in a look of their own ("x,y" → a key of BUILDING_STYLES; wall-looks.ts). */
  wallLooks?: Record<string, string>;
}

/** Kit pictures drawn for a building's or a storey's tiles: its floor, its walls, and planks or paths across it. */
export interface TileArt {
  floor?: string;
  wall?: string;
  path?: string;
  /** The upright face of its walls, which the isometric camera shows on their edges facing it. */
  face?: string;
}

/** Where a building's outside art is drawn: left edge and width, in tiles, bottom on the doorway's outer edge. */
export function exteriorSpan(b: Building): { left: number; width: number; bottom: number } {
  return { left: b.door.x + 1 - b.exteriorWidth / 2, width: b.exteriorWidth, bottom: b.door.y + 1 };
}

/** How close, in tiles, a player must come before a building shows its inside. */
export const REVEAL_REACH = 3;

/** True when (x, y) is close enough to a building to see inside it. */
export function nearBuilding(b: Building, x: number, y: number, reach = REVEAL_REACH): boolean {
  const dx = Math.max(b.x - x, 0, x - (b.x + b.width));
  const dy = Math.max(b.y - y, 0, y - (b.y + b.height));
  return Math.hypot(dx, dy) <= reach;
}

export interface RegionMap {
  def: RegionDef;
  width: number;
  height: number;
  seed: number;
  tiles: Uint8Array;
  /** Where new and respawning players appear. */
  spawn: { x: number; y: number };
  /** Where a player arriving through each open edge appears. */
  entries: Partial<Record<Side, { x: number; y: number }>>;
  landmarks: Landmark[];
  buildings: Building[];
  /** Buildings drawn tile by tile, of any shape (tile-buildings/), laid by the world editor. */
  tileBuildings?: TileBuilding[];
  /** Floors above and below the ground, each over its own rectangle (floors.ts). */
  storeys: Storey[];
  /** The stairs and ladders between floors. */
  stairways: Stairway[];
  npcs: NpcPlacement[];
  creatures: CreatureSpawn[];
  /** Gathering spots on the ground floor (gathering.ts); each blocks its tile. */
  spots: GatherSpot[];
  /**
   * Where along an edge its road meets it, in tiles, when not the middle: a
   * layout sets one when a building stands in the middle road's way, and the
   * land beyond sets the same, so the road runs on across the border.
   */
  gates?: Partial<Record<Side, number>>;
  /** The world editor's edits that no longer fit this land and were passed over, by id. */
  unlaid?: string[];
  /** Named places to look from, laid by bookmark edits: the editor goes there, the screenshot list reads them. */
  bookmarks?: Bookmark[];
  /** Weather the world editor set for the land, whatever the sky does elsewhere; it turns with the sky when missing. */
  weather?: Weather;
  /** Quests the world editor gave its people, by id (QUESTS): only these of the editor's are offered here. */
  quests?: string[];
  /** Lights standing on their own (no piece to glow), laid by light edits. */
  lights?: PlacedLight[];
  /** Walls standing on one side of a tile (edge-walls.ts), laid by wall edits. */
  edgeWalls?: EdgeWall[];
  /** Safe areas laid by the world editor (safe-areas.ts); the land's defaults when missing. */
  safe?: SafeArea[];
}

/** A round place where no player can hurt another, and monsters do not follow (safe-areas.ts). */
export interface SafeArea {
  x: number;
  y: number;
  radius: number;
}

/** A light standing on its own on a floor (light.ts): a glow with no picture of its own. */
export interface PlacedLight {
  /** The light edit that laid it. */
  id: string;
  x: number;
  y: number;
  floor: number;
  light: Light;
}

/** A named place to look from on a floor of a land, and what it is for. */
export interface Bookmark {
  /** The bookmark edit that laid it. */
  id: string;
  name: string;
  x: number;
  y: number;
  floor: number;
  note?: string;
}

/**
 * Tiles along each side of a region: 256, sixteen times the first lands'
 * area, so there is room to explore (egoforia, 2026-10-17).
 */
export const REGION_SIZE = 256;

/** Fills every tile of the region with what `pick` chooses for it. */
export function scatter(map: RegionMap, pick: (x: number, y: number) => Tile): void {
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) map.tiles[y * map.width + x] = pick(x, y);
  }
}

/** Sets one tile, ignoring spots outside the region. */
export function set(map: RegionMap, x: number, y: number, t: Tile): void {
  if (x >= 0 && y >= 0 && x < map.width && y < map.height) map.tiles[y * map.width + x] = t;
}

/** A round patch of one tile kind. */
export function disc(map: RegionMap, cx: number, cy: number, r: number, t: Tile): void {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) set(map, cx + x, cy + y, t);
}

/**
 * A walled building whose floor is `width` by `height` tiles, its wall's
 * top-left corner at (left, top), in a clearing a tile wide, with a two-tile
 * doorway in the south wall. Its look is a key of BUILDING_STYLES.
 */
export function building(map: RegionMap, left: number, top: number, width: number, height: number, style: string): Building {
  const right = left + width + 1;
  const bottom = top + height + 1;
  for (let y = top - 1; y <= bottom + 1; y++) {
    for (let x = left - 1; x <= right + 1; x++) {
      const inside = x > left && x < right && y > top && y < bottom;
      // The walls are the building's own edge; the ring around it is clearing.
      const within = x >= left && x <= right && y >= top && y <= bottom;
      const wall = within && !inside;
      set(map, x, y, wall ? Tile.Wall : inside ? Tile.Floor : Tile.Ground);
    }
  }
  // The doorway is in the middle of the south wall, so the outside art,
  // centred on it, covers the building evenly on both sides.
  const door = { x: left + Math.floor(width / 2), y: bottom };
  set(map, door.x, door.y, Tile.Door);
  set(map, door.x + 1, door.y, Tile.Door);
  return {
    x: left,
    y: top,
    width: width + 2,
    height: height + 2,
    door,
    style,
    exteriorWidth: width + 4,
  };
}

/** A two-tile-wide road: horizontal leg first, then vertical. Where it crosses water it becomes a bridge. */
export function road(map: RegionMap, x0: number, y0: number, x1: number, y1: number): void {
  const pave = (x: number, y: number) => {
    const here = x >= 0 && y >= 0 && x < map.width && y < map.height ? map.tiles[y * map.width + x] : undefined;
    // Roads never cut through a building's walls or floor.
    if (here === Tile.Wall || here === Tile.Floor || here === Tile.Door || here === Tile.Blocked) return;
    set(map, x, y, here === Tile.Water || here === Tile.Bridge ? Tile.Bridge : Tile.Path);
  };
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    pave(x, y0);
    pave(x, y0 + 1);
  }
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1) + 1; y++) {
    pave(x1, y);
    pave(x1 + 1, y);
  }
}

/** A tile rectangle: its top-left tile and its size in tiles. */
export interface TileBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The whole tiles a piece standing with its bottom row centred under (x, y)
 * blocks: every tile its picture (piecePicture) covers any of, so nobody
 * walks into a picture. A piece placed between tiles (a width of 3 centred
 * on a tile's edge, or 1.5) blocks the part tiles at its sides too.
 */
export function pieceBox(l: Pick<Landmark, 'x' | 'y' | 'footprint'>): TileBox {
  const pic = piecePicture(l);
  const left = Math.floor(pic.left + 1e-6);
  const top = Math.floor(pic.top + 1e-6);
  const right = Math.max(left + 1, Math.ceil(pic.left + pic.width - 1e-6));
  const bottom = Math.max(top + 1, Math.ceil(pic.top + pic.height - 1e-6));
  return { left, top, width: right - left, height: bottom - top };
}

/**
 * Where a piece's picture stands, in tiles: where its room or land put it,
 * its bottom row centred under (x, y). (Moving pictures onto rounded tiles
 * instead slid whole rooms of furniture half a tile; egoforia 2026-11-26.)
 */
export function piecePicture(l: Pick<Landmark, 'x' | 'y' | 'footprint'>): TileBox {
  const { width, height } = l.footprint;
  return { left: l.x - width / 2, top: l.y - height, width, height };
}

/** Blocks the footprint whose bottom row is centred under (x, y). */
export function block(map: RegionMap, x: number, y: number, w: number, h: number, asset?: string): void {
  for (const [tx, ty] of blockedTiles(pieceBox({ x, y, footprint: { width: w, height: h } }), asset)) set(map, tx, ty, Tile.Blocked);
}

/**
 * The tiles a piece blocks: every tile of its box, or only those its picture's
 * hitbox (asset-fit.ts, chosen in the Art Studio) names, from the box's
 * top-left. A hitbox may reach FIT_BLOCKS_REACH tiles past the box, for a
 * picture wider than its footprint; tiles further out (a footprint made
 * smaller since) are left out, and a hitbox with none left blocks the whole
 * box again.
 */
export function blockedTiles(t: TileBox, asset?: string): [number, number][] {
  const R = FIT_BLOCKS_REACH;
  const chosen = asset ? fitOf(asset)?.blocks?.filter(([dx, dy]) => dx >= -R && dy >= -R && dx < t.width + R && dy < t.height + R) : undefined;
  if (chosen?.length) return chosen.map(([dx, dy]) => [t.left + dx, t.top + dy]);
  const all: [number, number][] = [];
  for (let ty = t.top; ty < t.top + t.height; ty++) for (let tx = t.left; tx < t.left + t.width; tx++) all.push([tx, ty]);
  return all;
}

/**
 * The tile under a position on a floor (the ground unless said); outside the
 * region counts as an open or closed edge. Off the ground, wherever no storey
 * of that floor lies is solid: there is nothing there to stand on.
 */
export function tileAt(map: RegionMap, x: number, y: number, floor = 0): Tile {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (floor !== 0) {
    const s = storeyAt(map, tx, ty, floor);
    return s ? (s.tiles[(ty - s.y) * s.width + (tx - s.x)] as Tile) : Tile.Blocked;
  }
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) {
    const side = outsideSide(map, x, y);
    return side && map.def.exits[side] ? Tile.Path : Tile.Water;
  }
  return map.tiles[ty * map.width + tx] as Tile;
}

/** The storey of a floor over a tile, if any; one of a tile building's covers only that building's own tiles. */
export function storeyAt(map: RegionMap, tx: number, ty: number, floor: number): Storey | undefined {
  return map.storeys.find((s) => s.floor === floor && tx >= s.x && ty >= s.y && tx < s.x + s.width && ty < s.y + s.height && (!s.covers || s.covers[(ty - s.y) * s.width + (tx - s.x)] === 1));
}

/** Where the neighbour beyond `side` sits, in tiles, so regions can be drawn side by side. */
export function neighbourOffset(side: Side, size = REGION_SIZE): { x: number; y: number } {
  return { north: { x: 0, y: -size }, south: { x: 0, y: size }, east: { x: size, y: 0 }, west: { x: -size, y: 0 } }[side];
}

/** Which edge a position has crossed, if any. */
export function outsideSide(map: RegionMap, x: number, y: number): Side | null {
  if (x < 0) return 'west';
  if (x >= map.width) return 'east';
  if (y < 0) return 'north';
  if (y >= map.height) return 'south';
  return null;
}
