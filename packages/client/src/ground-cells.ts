import Phaser from 'phaser';
import { TILE_PIXELS, Tile, rand2 } from '@co-mmo/shared';
import { addPicture } from './canvas-picture.ts';
import { PROJECTION } from './projection.ts';
import { GROUND_DEPTH } from './world-scene/depth.ts';

// Ground that does not read as one picture stamped over and over
// (docs/ground-and-water.md, Breaking up the repeat). A biome's ground may be
// painted as one big seamless picture covering several tiles each way: each
// tile then shows its own cell of it, so the pattern repeats only every few
// tiles. Small painted patches are scattered over the ground on top. Both are
// painted pictures placed by the game; nothing is drawn here.

const T = TILE_PIXELS;

/** Tile slots after the Tile values, where a big ground picture's cells go. */
export const CELL_BASE = Tile.Bridge + 1;

/** The most tiles a ground picture may cover each way (its cells must fit a strip texture). */
const MAX_SPAN = 8;

/** Tiles drawn as the biome's ground. */
const GROUND_TILES: ReadonlySet<number> = new Set([Tile.Ground, Tile.Tree, Tile.Rock, Tile.Blocked]);

/** How many tiles each way a ground picture covers: its width in tiles, or 1 for a one-tile picture. */
export function groundSpan(scene: Phaser.Scene, art: string | undefined): number {
  if (!art || !scene.textures.exists(art)) return 1;
  const { width, height } = scene.textures.get(art).getSourceImage() as { width: number; height: number };
  const span = Math.round(width / T);
  return span > 1 && span <= MAX_SPAN && width === height && width === span * T ? span : 1;
}

const wrap = (n: number, span: number) => ((n % span) + span) % span;

/** The strip slot of world tile (wx, wy)'s cell of a ground picture `span` tiles wide. */
export function cellSlot(span: number, wx: number, wy: number): number {
  return CELL_BASE + wrap(wx, span) + span * wrap(wy, span);
}

/**
 * Rows of tile values with the ground tiles turned into their cells of a big
 * ground picture, by world tile; paths too when they are drawn in the ground's picture.
 */
export function groundCells(rows: number[][], span: number, wx: number, wy: number, pathsAreGround = false): number[][] {
  if (span <= 1) return rows;
  const cell = (tile: number) => GROUND_TILES.has(tile) || (pathsAreGround && tile === Tile.Path);
  return rows.map((row, y) => row.map((tile, x) => (cell(tile) ? cellSlot(span, wx + x, wy + y) : tile)));
}

/** Big ground pictures behind each tile strip that holds their cells, so the strip's diamonds can bleed into the cells around them. */
const bigGrounds = new Map<string, { art: string; span: number }>();

/** How many tiles each way the ground picture behind tile strip `key` covers (1 when it holds no big ground picture). */
export function stripSpan(key: string): number {
  return bigGrounds.get(key)?.span ?? 1;
}

/** Notes that strip `key` holds the cells of ground picture `art`. */
export function noteBigGround(key: string, art: string, span: number): void {
  bigGrounds.set(key, { art, span });
}

/**
 * Fills `ctx` (three tiles by three) with the cells around slot `slot` of
 * strip `strip` when that slot is a big ground picture's cell, so its diamond
 * runs on into the right neighbours; false for any other slot.
 */
export function drawCellNeighbourhood(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, strip: string, slot: number): boolean {
  const big = bigGrounds.get(strip);
  if (!big || slot < CELL_BASE || slot >= CELL_BASE + big.span * big.span) return false;
  const source = scene.textures.get(big.art).getSourceImage() as CanvasImageSource;
  const cx = (slot - CELL_BASE) % big.span;
  const cy = Math.floor((slot - CELL_BASE) / big.span);
  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      ctx.drawImage(source, wrap(cx + i - 1, big.span) * T, wrap(cy + j - 1, big.span) * T, T, T, i * T, j * T, T, T);
    }
  }
  return true;
}

/** Share of plain ground tiles that get a patch. */
export const PATCH_SHARE = 0.07;

/**
 * A painted ground patch laid flat for the isometric camera: the square,
 * seen-from-above picture turned 45 degrees and squashed onto a diamond
 * `width` by `height` per tile, as the ground tiles are.
 */
export function flatPatch(scene: Phaser.Scene, art: string, width: number, height: number): string | undefined {
  if (!scene.textures.exists(art)) return undefined;
  const key = `${art}-flat-${width}x${height}`;
  if (scene.textures.exists(key)) return key;
  const source = scene.textures.get(art).getSourceImage() as CanvasImageSource & { width: number; height: number };
  const side = Math.max(source.width, source.height);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.ceil(width * side / T), Math.ceil(height * side / T)];
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(width / 2 / T, height / 2 / T, -width / 2 / T, height / 2 / T, canvas.width / 2, 0);
  ctx.drawImage(source, 0, 0);
  addPicture(scene.textures, key, canvas);
  return key;
}

/** The patch picture for world tile (wx, wy) of plain ground, if it gets one. */
export function patchAt(patches: readonly string[], wx: number, wy: number): string | undefined {
  if (!patches.length || rand2(wx, wy, 11) >= PATCH_SHARE) return undefined;
  return patches[Math.floor(rand2(wx, wy, 12) * patches.length)];
}

/** A painted ground patch lying flat on world tile (wx, wy), if the seed gives that tile one. */
export function layPatch(scene: Phaser.Scene, patches: readonly string[], wx: number, wy: number): Phaser.GameObjects.Image | undefined {
  const art = patchAt(patches, wx, wy);
  const ground = PROJECTION.ground;
  const key = art && ground.kind === 'diamond' ? flatPatch(scene, art, ground.width, ground.height) : undefined;
  if (!key) return undefined;
  const at = PROJECTION.toScreen(wx + 0.3 + rand2(wx, wy, 13) * 0.4, wy + 0.3 + rand2(wx, wy, 14) * 0.4);
  // Flat on the ground, under every shadow and anything standing; mirrored at random, as only walkers may not be.
  return scene.add.image(at.x, at.y, key).setScale(0.8 + rand2(wx, wy, 15) * 0.5).setFlipX(rand2(wx, wy, 16) > 0.5).setDepth(GROUND_DEPTH + 0.5);
}
