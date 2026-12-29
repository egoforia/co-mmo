import Phaser from 'phaser';
import { TILE_PIXELS, Tile } from '@co-mmo/shared';
import { DIAMOND_BLEED, DIAMOND_PAD, biomeLook } from '../textures.ts';
import { addPicture } from '../canvas-picture.ts';
import { reliefFrom } from '../normal-maps.ts';
import { PROJECTION } from '../projection.ts';
import { litWater } from '../lights.ts';
import { setWaterClock } from '../water-node.ts';
import { groundSpan } from '../ground-cells.ts';
import { diamondLayer } from './walls.ts';

// Water and lava that move (docs/ground-and-water.md, Moving pictures): the
// game sways the land's painted water picture in place, each row and column of
// it bent a few pixels by slow waves, so its painted shapes wobble as water
// does. It moves painted pixels and draws nothing new. (A first try slid the
// whole picture under a faint copy; the Owner found it read as a scrolling
// picture, not water, on 2026-12-03.) Each land's water is laid as a layer of
// its own over the ground. A water picture may cover up to 8 tiles each way,
// as a big ground picture does (ground-cells.ts): each water tile shows its own
// piece of it, by its place in the world, so the currents run on from tile to
// tile and repeat only every few tiles. Its pieces sit in one small grid
// texture, painted once; the graphics card sways it as it draws the tiles
// (water-node.ts). It holds still for players who ask for less motion, in
// automated browsers and without WebGL. The light's map is worked out from the
// same pieces running on to fill their slots, as the ground's is
// (registerDiamondTileset), so a water tile's edge never reads as an outline:
// worked out from the cut diamonds, each tile rounded off like a pillow, and
// lanterns at night lit every tile's rim apart.

const T = TILE_PIXELS;

const wrap = (n: number, span: number) => ((n % span) + span) % span;

/** How far a diamond `size` must run past its square's edges to fill its whole slot, corners too (as registerDiamondTileset fills its stand-in). */
export function slotFill(size: { width: number; height: number }): number {
  return Math.ceil(T / 2 + DIAMOND_PAD * T * (1 / size.width + 1 / size.height)) + 2;
}

/**
 * The rows of a chunk with only its water, its top-left tile at world (wx, wy):
 * where the tile is water, its piece of a water picture `span` tiles wide;
 * nothing elsewhere.
 */
export function waterRows(tiles: readonly (readonly number[])[], span = 1, wx = 0, wy = 0): number[][] | undefined {
  let any = false;
  const rows = tiles.map((row, y) => row.map((t, x) => (t === Tile.Water ? ((any = true), wrap(wx + x, span) + span * wrap(wy + y, span)) : -1)));
  return any ? rows : undefined;
}

/**
 * Held still for players who ask for less motion, and in automated browsers
 * (the screenshot runner and robot playtests), whose pictures must hold still to compare.
 */
const still = (): boolean => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || navigator.webdriver;

interface Water { art: string; span: number; width: number; height: number }

/**
 * Paints every piece of a water grid: the whole picture cut into its tiles'
 * diamonds, turned and squashed as registerDiamondTileset does, each running
 * `grow` pixels past its edges.
 */
function paintGrid(scene: Phaser.Scene, w: Water, grow: number): HTMLCanvasElement {
  const source = scene.textures.get(w.art).getSourceImage() as CanvasImageSource;
  const side = w.span * T;
  const canvas = (width: number, height: number) => Object.assign(document.createElement('canvas'), { width, height });
  // The picture with a band of itself around it, so a tile at its edge reads on past it.
  const tiled = canvas(side + grow * 2, side + grow * 2);
  const tctx = tiled.getContext('2d')!;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) tctx.drawImage(source, grow + i * side, grow + j * side, side, side);
  const [dw, dh] = [w.width, w.height];
  // Each piece is drawn in a slot of its own first, whose edges keep it out of its neighbours' slots.
  const slot = canvas(dw + DIAMOND_PAD * 2, dh + DIAMOND_PAD * 2);
  const sctx = slot.getContext('2d')!;
  const out = canvas(w.span * slot.width, w.span * slot.height);
  const ctx = out.getContext('2d')!;
  for (let j = 0; j < w.span; j++) {
    for (let i = 0; i < w.span; i++) {
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, slot.width, slot.height);
      sctx.setTransform(dw / 2 / T, dh / 2 / T, -dw / 2 / T, dh / 2 / T, DIAMOND_PAD + dw / 2, DIAMOND_PAD);
      sctx.drawImage(tiled, i * T, j * T, T + grow * 2, T + grow * 2, -grow, -grow, T + grow * 2, T + grow * 2);
      ctx.drawImage(slot, i * slot.width, j * slot.height);
    }
  }
  return out;
}

/**
 * The grid texture of a water picture, made the first time it is asked for.
 * Swaying water keeps its pieces running on to fill their slots, for the waves
 * to read from; still water has its diamonds cut out here.
 */
function waterGrid(scene: Phaser.Scene, w: Water, sways: boolean): string {
  // A player may ask for less motion partway: each way keeps its own picture, as only the sway cuts the diamonds itself.
  const grid = `water-grid-${sways ? 'sways-' : ''}${w.art}-${w.width}x${w.height}`;
  if (scene.textures.exists(grid)) return grid;
  const filled = paintGrid(scene, w, slotFill(w));
  if (sways) addPicture(scene.textures, grid, filled);
  else {
    const cut = paintGrid(scene, w, DIAMOND_BLEED);
    // Before the texture is added, so its map is worked out from the filled slots.
    reliefFrom(cut, filled);
    addPicture(scene.textures, grid, cut);
  }
  return grid;
}

/** The scenes whose clock the water follows. */
const clocked = new WeakSet<Phaser.Scene>();

/** Keeps the water moving by the scene's own clock. */
function followClock(scene: Phaser.Scene): void {
  if (clocked.has(scene)) return;
  clocked.add(scene);
  const tick = () => setWaterClock(scene.time.now / 1000);
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, tick);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, tick);
    clocked.delete(scene);
  });
}

/**
 * The moving water of a chunk whose tiles are `tiles` (top-left at world x, y),
 * laid over its ground at `depth`; undefined when it has no water or its
 * land's water is not painted.
 */
export function movingWaterLayer(scene: Phaser.Scene, tiles: readonly (readonly number[])[], x: number, y: number, biome: string, depth: number): Phaser.Tilemaps.TilemapLayer | undefined {
  const art = [biomeLook(biome).water, biomeLook('sanctum').water].find((id) => scene.textures.exists(id));
  if (!art) return undefined;
  const span = groundSpan(scene, art);
  const rows = waterRows(tiles, span, x, y);
  if (!rows) return undefined;
  const ground = PROJECTION.ground;
  const sways = scene.lights.active && !still();
  const grid = waterGrid(scene, { art, span, ...ground }, sways);
  const layer = diamondLayer(scene, rows, PROJECTION.toScreen(x, y), grid, ground).setDepth(depth);
  if (sways) {
    followClock(scene);
    litWater(layer, biome === 'ember-wastes');
  }
  return layer;
}
