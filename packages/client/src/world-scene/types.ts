// Shared types, constants and pure spatial/floor helpers for WorldScene and
// its submodules in world-scene/.

import Phaser from 'phaser';
import {
  piecePicture,
  FLAME_LIGHT,
  ISO_WAY_STEPS,
  TILE_PIXELS,
  type ArtManifest,
  type ArtPointsManifest,
  type Building,
  type buildingKit,
  type ClientMessage,
  type Facing,
  type Interpolator,
  type Light,
  type RegionMap,
  type Storey,
  type TileRect,
  type WelcomeMessage,
} from '@co-mmo/shared';
import type { HouseSource } from '../kit-house-view.ts';
import type { LitPoint } from '../lights.ts';
import type { EdgeWallView } from './edge-walls.ts';
import type { SpotView } from './spot-views.ts';
import type { TileBuildingView } from './tile-buildings.ts';
import { PROJECTION } from '../projection.ts';

export interface Avatar {
  body: Phaser.GameObjects.Sprite;
  /** The texture this avatar should wear, once it has loaded. */
  art: string;
  /** The way it faces, among the camera's ways. */
  facing: Facing;
  /** The way the picture it wears now faces, for which hand is in front; none for its own picture, which faces us. */
  worn?: Facing;
  /** Where it was last placed, in our region's tiles. */
  at?: { x: number; y: number };
  /** The floor it is on (floors.ts), when not the ground. */
  floor?: number;
  /** Its size on screen when it wears its own picture. */
  scale: number;
  /**
   * Walks and standing pictures are sized to the figure in its own picture
   * (creatures, whose pictures are not all one height); otherwise only
   * standing pictures are, and walks are drawn as painted.
   */
  fit?: boolean;
  /**
   * How tall its figure stands, in pixels, whatever picture it wears: a
   * creature's size (creature-size.ts), so a picture painted bigger or
   * smaller than its size is fitted to it. None: sized by `scale`.
   */
  height?: number;
  /** How fast it walks, as a share of a player's speed, so its feet keep up with the ground. */
  pace?: number;
  /** The contact-shadow pad under its feet, while that picture is painted. */
  shadow?: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  /** Its painted status icons (status-icons.ts), and which they are. */
  icons?: { keys: string; images: Phaser.GameObjects.Image[] };
  /** Health bar, shown once hurt. */
  bar?: { bg: Phaser.GameObjects.Rectangle; fill: Phaser.GameObjects.Rectangle };
  /** Offset for lunges and recoils, in pixels; tweened. */
  nudge: { x: number; y: number };
  /** The weapon or charm shown in its right hand, drawn once its hand and the item's grip are known. */
  held?: Held;
  /** The shield or other off-hand item shown in its left hand, the same way. */
  offHeld?: Held;
}

export interface Held {
  item: string;
  image?: Phaser.GameObjects.Image;
  /** The light it casts, when it burns or glows. */
  lit?: LitPoint;
}

/** Which hand an item is held in. */
export type Hand = 'right' | 'left';

export interface Remote extends Avatar {
  interp: Interpolator;
  /** What is still being smoothed away of a jump a new snapshot made, tiles (near-present.ts). */
  settle?: { x: number; y: number };
}

/** A building drawn as its exterior art until we come close, then its inside. */
export interface BuildingView {
  building: Building;
  /** The region's top-left corner in the world, in tiles. */
  ox: number;
  oy: number;
  /** Its outside: empty until the building's outside is painted, and then its inside always shows. A kit house's comes in strips. */
  outside: (Phaser.GameObjects.Image | Phaser.Tilemaps.TilemapLayer)[];
  /** Floor, walls and furniture: hidden while the outside shows. */
  inside: (Phaser.GameObjects.Image | Phaser.GameObjects.Text | Phaser.Tilemaps.TilemapLayer)[];
  open: boolean;
  /** True while its outside fades back over its inside, which still shows underneath until then (building-fade.ts). */
  closing?: boolean;
  /** True once a kit house stands in place of its painted picture. */
  kit?: boolean;
  /** Loads and stands its upper storeys' cutaways (world-scene/kit-floors.ts), while some still wait for someone to come near. */
  loadFloors?: () => void;
  /** The kit house's outside picture and where it stands, so its ground storey can be stood again on its own (world-scene/below.ts). */
  kitOutside?: { texture: string; frame: { width: number; height: number; origin: [number, number]; u: number }; floor: { left: number; top: number; right: number; bottom: number }; spec: buildingKit.BuildingSpec };
}

/** A region drawn into the world: its layout and everything that pictures it. */
export interface DrawnRegion {
  /** The layout it was drawn from, to tell when it changed. */
  layout: string;
  objects: Phaser.GameObjects.GameObject[];
  tilemaps: Phaser.Tilemaps.Tilemap[];
  buildings: BuildingView[];
  /** Its buildings drawn tile by tile (tile-buildings.ts). */
  tileBuildings: TileBuildingView[];
  /** Art ids of its biome kit: when one is painted, it is drawn again. */
  kit: Set<string>;
  map: RegionMap;
  /** The ground tiles to draw, buildings and landmarks taken out. */
  ground: number[][];
  /** Its ground and scenery near us, in chunks, by chunk index. */
  chunks: Map<number, Chunk>;
  /** Fires, lanterns, shrines and lit windows standing in it. */
  lamps: Lamp[];
  /** Its floors above and below the ground, each shown only while we are on it. */
  floors: FloorView[];
  /** Stair pictures and labels on the ground out in the open, shown while we are on the ground. */
  stairs: Phaser.GameObjects.GameObject[];
  /** Walls standing on one side of a tile, each see-through while it stands in front of us. */
  edgeWalls: EdgeWallView[];
  /** Its gathering spots, each in the state we see it in (spot-views.ts). */
  spots: SpotView[];
}

/** A storey drawn over its rectangle: its tiles, its furniture, and its stairs' pictures and labels. */
export interface FloorView {
  storey: Storey;
  objects: Phaser.GameObjects.GameObject[];
  visible?: boolean;
}

/** A light standing in the world, at a screen point; windows light up only after dark. */
export interface Lamp {
  lit: LitPoint;
  x: number;
  y: number;
  window: boolean;
  /** The floor it burns on and the tile it stands on, so it is out of sight from other floors. */
  floor: number;
  tile: { x: number; y: number };
  /** True while we are on a floor it cannot be seen from. */
  hidden?: boolean;
}

/** A square of a region's ground and its trees and rocks, drawn only while we are near. */
export interface Chunk {
  tilemap: Phaser.Tilemaps.Tilemap;
  layer: Phaser.Tilemaps.TilemapLayer;
  objects: Phaser.GameObjects.GameObject[];
  /** The moving water laid over the ground (moving-water.ts), when the chunk has water. */
  water?: Phaser.Tilemaps.Tilemap;
}

/**
 * Lands are big (256 tiles a side), so their ground, trees and rocks are
 * drawn in chunks this many tiles across, only those near us: chunks within
 * DRAW_REACH tiles are drawn and those beyond FORGET_REACH let go.
 */
export const CHUNK = 32;
export const DRAW_REACH = 36;
export const FORGET_REACH = 60;

export interface WorldSceneOptions {
  welcome: WelcomeMessage;
  art: ArtManifest;
  /** Where hands and grips are in painted pictures, for held items. */
  points: ArtPointsManifest;
  send: (message: ClientMessage) => void;
  /** True while the player is typing, so keys go to the chat box. */
  typing: () => boolean;
  /** The kit houses of a region, for the isometric camera. */
  houses?: HouseSource;
  /** True while the world editor is open: clicks are its tools', not choosing a target. */
  editing?: () => boolean;
  /** Whether someone has something the player has not heard yet (dialogue/news.ts), at this point of the day. */
  npcNews?: (npc: string, phase: number) => boolean;
  /** How many of the pictures the world waits for have arrived, for the loading screen. */
  loading?: (done: number, total: number) => void;
  /** The world is drawn and the player stands in it: the loading screen can go. */
  ready?: () => void;
}

export const T = TILE_PIXELS;
/** A Firebolt's flame, smaller than a torch's. */
export const BOLT_LIGHT: Light = { ...FLAME_LIGHT, radius: 2 };
export { LABEL_DEPTH, FLOOR_DEPTH, GROUND_DEPTH, floorLift, floorDepthOffset, roomFloorDepth, wallCapDepth, GROUND_SHADOW_DEPTH, floorShadowDepth } from './depth.ts';
/** How high low-cut cutaway walls stand in the isometric camera, as a share of a ground diamond's height (~20px). */
export const WALL_RISE = 0.25;
/** Subtle cool-grey directional shade applied to east-facing walls so 90° corners read clearly. */
export const EAST_WALL_TINT = 0xd4d4dc;

/** How often the isometric camera asks for kit houses the server is still drawing, and how many times. */
export const HOUSE_RETRY_MS = 5000;
export const HOUSE_TRIES = 36;

/** Someone the mini map shows: where they stand in our region's tiles. */
export interface MapFigure {
  x: number;
  y: number;
  kind: 'me' | 'player' | 'creature' | 'npc' | 'spot';
}

/** What the mini map needs to draw our floor and look at the others. */
export interface MiniMapView {
  map: RegionMap;
  /** The floor we are on. */
  floor: number;
  /** Us first, then everyone near us on our floor. */
  figures: MapFigure[];
  /** Where the map is centred instead of on us: the world editor's free camera, in our land's tiles. */
  centre?: { x: number; y: number };
}

/** What the world scene holds right now, for the performance overlay. */
export interface SceneCounts {
  players: number;
  creatures: number;
  npcs: number;
  bodies: number;
  /** Regions drawn (ours and those beside it), and their chunks of ground and scenery drawn near us. */
  regions: number;
  chunks: number;
  lamps: number;
  /** The tile we stand on. */
  tile?: { x: number; y: number };
  /** How far behind the server others are drawn, ms (SnapshotClock.delay). */
  drawnBehindMs: number;
  /** How much the network delays snapshots unevenly, ms (SnapshotClock.jitter). */
  wobbleMs: number;
}

/** An isometric way as a step on screen, one long. */
export function wayOnScreen(way: Facing): { x: number; y: number } {
  const step = ISO_WAY_STEPS[way];
  const from = PROJECTION.toScreen(0, 0);
  const to = PROJECTION.toScreen(step.dx, step.dy);
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  return { x: (to.x - from.x) / length, y: (to.y - from.y) / length };
}

/** Where a landmark stands: the middle of the bottom of the tiles it blocks (piecePicture). */
export function landmarkFeet(l: { x: number; y: number; footprint: { width: number; height: number } }, ox: number, oy: number): { x: number; y: number } {
  const pic = piecePicture(l);
  return PROJECTION.stand(ox + pic.left, oy + pic.top, pic.width, pic.height);
}

/** The drawn storey of a floor over a tile. */
export function floorAt(floors: FloorView[], x: number, y: number, floor: number): FloorView | undefined {
  return floors.find(({ storey: s }) => s.floor === floor && within(s, x, y) && s.covers?.[(y - s.y) * s.width + (x - s.x)] !== 0);
}

/** True when two tile rectangles share a tile. */
export function overlaps(a: TileRect, b: { x: number; y: number; width: number; height: number }): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Shows or hides anything drawn that can be. */
export function setShown(o: Phaser.GameObjects.GameObject, shown: boolean): void {
  (o as Partial<Phaser.GameObjects.Components.Visible>).setVisible?.(shown);
}

/** Sets a depth only when it differs: setting one, even the same, sorts every object drawn before the next frame. */
export function keepDepth<T extends Phaser.GameObjects.Components.Depth>(o: T, depth: number): T {
  if (o.depth !== depth) o.setDepth(depth);
  return o;
}

/**
 * The shade each object was last given. The floor view asks again every frame,
 * and tinting a tile layer walks every one of its tiles, so a shade already
 * given is not given again.
 */
const shades = new WeakMap<Phaser.GameObjects.GameObject, string>();

/** Forget an object's shade after something else re-tinted it (a hover, a hit flash), so the next floor view gives it again. */
export function forgetShade(o: Phaser.GameObjects.GameObject): void {
  shades.delete(o);
}

/**
 * Dims/darkens a game object when it belongs to a floor below the player's current floor,
 * and lightens the ground of a floor above it: its far edges have no cliff facing the
 * camera, so without a step in brightness they melt into the floor we stand on.
 * deltaFloors: player floor - object floor (e.g. 1 floor below -> 1, 2 floors above -> -2)
 */
export function setDepthShade(o: Phaser.GameObjects.GameObject, deltaFloors: number, keepAlpha = false): void {
  if (!o.scene) return;
  const ground = o instanceof Phaser.Tilemaps.TilemapLayer ? o : undefined;
  if (ground && !ground.layer) return;
  // A contact shadow keeps its own dark tint and see-through alpha on every floor.
  if (typeof o.getData === 'function' && o.getData('keepLook')) return;
  const alphaObj = o as Partial<Phaser.GameObjects.Components.Alpha>;
  const tintObj = o as Partial<Phaser.GameObjects.Components.Tint>;
  const tint = deltaFloors > 0 ? lowerFloorTint(deltaFloors) : undefined;
  const lift = ground && deltaFloors < 0 ? upperFloorLift(-deltaFloors) : undefined;
  const shade = `${lift === undefined ? '' : 'lift '}${lift ?? tint ?? 'base'}${keepAlpha ? '' : ' solid'}`;
  const before = shades.get(o);
  if (before === shade) return;
  shades.set(o, shade);
  if (!keepAlpha) alphaObj.setAlpha?.(1.0);
  if (ground && lift !== undefined) {
    ground.setTint(lift).setTintMode(Phaser.TintModes.ADD);
    return;
  }
  if (before?.startsWith('lift')) ground?.setTintMode(Phaser.TintModes.MULTIPLY);
  if (tint !== undefined) {
    tintObj.setTint?.(tint);
    return;
  }
  const baseTint = typeof o.getData === 'function' ? (o.getData('baseTint') as number | undefined) : undefined;
  if (baseTint !== undefined) tintObj.setTint?.(baseTint);
  else if (typeof tintObj.clearTint === 'function') tintObj.clearTint();
  else tintObj.setTint?.(0xffffff);
}

/** Gently cool-shift lower floors for atmospheric depth while keeping solid rock/ground 100% opaque. */
function lowerFloorTint(deltaFloors: number): number {
  const factor = Math.max(0.75, 1 - deltaFloors * 0.04);
  const r = Math.round(255 * factor * 0.95);
  const g = Math.round(255 * factor * 0.97);
  const b = Math.round(255 * Math.min(1, factor * 1.02));
  return (r << 16) | (g << 8) | b;
}

/** The light added to the ground of a floor above ours: a step for each floor up, as pale as haze. */
function upperFloorLift(floorsUp: number): number {
  const step = Math.min(3, floorsUp);
  return ((14 * step) << 16) | ((15 * step) << 8) | (18 * step);
}

/** True when tile (x, y) lies within a building's walls (or a floor's rectangle). */
export function within(b: Pick<Building, 'x' | 'y' | 'width' | 'height'>, x: number, y: number): boolean {
  return x >= b.x && y >= b.y && x < b.x + b.width && y < b.y + b.height;
}

/**
 * About 77 px per tile on a laptop or desktop screen, smaller on phones. Each
 * is a fifth closer than it was before 2026-11-24 (the Owner's choice): a
 * slow computer draws about 40% fewer draw calls, for about 30% less ground.
 */
export function cameraZoom(): number {
  if (window.innerWidth < 700) return 0.36;
  return window.innerWidth < 1280 ? 0.48 : 0.6;
}
