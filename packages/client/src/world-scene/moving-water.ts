import Phaser from 'phaser';
import { TILE_PIXELS, Tile } from '@co-mmo/shared';
import { DIAMOND_BLEED, DIAMOND_PAD, biomeLook } from '../textures.ts';
import { addPicture, repaintPicture } from '../canvas-picture.ts';
import { reliefFrom } from '../normal-maps.ts';
import { PROJECTION } from '../projection.ts';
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
// texture, swayed as one picture and painted again a few times a second, one
// timer for every water picture; it holds still for players who ask for less
// motion, in automated browsers and while the page is hidden. The light's map
// is worked out from the same pieces running on to fill their slots, as the
// ground's is (registerDiamondTileset), so a water tile's edge never reads as
// an outline: worked out from the cut diamonds, each tile rounded off like a
// pillow, and lanterns at night lit every tile's rim apart.

const T = TILE_PIXELS;

/** Seconds one sway of the waves takes: slow, so a fight on a lakeshore never feels busy; lava slower. */
export function waveSeconds(biome: string): number {
  return biome === 'ember-wastes' ? 11 : 6;
}

/** How far, in the tile's pixels, the waves bend the picture at most. */
const BEND = 2.5;

/** How often the moving water is painted again, a second. */
const STEPS_A_SECOND = 12;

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
 * How far the row (or column) at `at` pixels into a tile is bent after
 * `seconds`: two slow waves whose lengths divide the tile, so the bent picture
 * still meets itself at every edge, and whose beat repeats.
 */
export function bendAt(at: number, seconds: number, biome: string, across = false): number {
  const turn = (seconds / waveSeconds(biome)) * Math.PI * 2;
  const [a, b] = across ? [at / (T / 2), at / T] : [at / T, at / (T / 2)];
  return BEND * (0.65 * Math.sin(a * Math.PI * 2 + turn * (across ? -1 : 1)) + 0.35 * Math.sin(b * Math.PI * 2 + turn * 0.6));
}

interface Water { grid: string; art: string; biome: string; span: number; width: number; height: number }

/** Every scene's water grids: painted once, and moved by one timer unless the water holds still. */
class WaterMotion {
  private readonly moving = new Map<string, Water>();
  private readonly tiled = document.createElement('canvas');
  private readonly rows = document.createElement('canvas');
  private readonly cols = document.createElement('canvas');
  private readonly slot = document.createElement('canvas');
  /**
   * Held still for players who ask for less motion, and in automated browsers
   * (the screenshot runner and robot playtests), whose pictures must hold still to compare.
   */
  private readonly still = (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || navigator.webdriver;

  constructor(private readonly scene: Phaser.Scene) {
    if (this.still) return;
    const timer = scene.time.addEvent({ delay: 1000 / STEPS_A_SECOND, loop: true, callback: () => this.step() });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => timer.remove());
  }

  /** The grid texture of water picture `art` laid as diamonds of `size`, made (and set moving) the first time it is asked for. */
  grid(art: string, biome: string, span: number, size: { width: number; height: number }): string {
    const grid = `water-grid-${art}-${size.width}x${size.height}`;
    if (this.scene.textures.exists(grid)) return grid;
    const canvas = document.createElement('canvas');
    canvas.width = span * (size.width + DIAMOND_PAD * 2);
    canvas.height = span * (size.height + DIAMOND_PAD * 2);
    const water = { grid, art, biome, span, ...size };
    const shape = document.createElement('canvas');
    [shape.width, shape.height] = [canvas.width, canvas.height];
    this.paint(shape, water, undefined, slotFill(size));
    this.paint(canvas, water, undefined);
    // Before the texture is added, so its map is worked out from the filled slots.
    reliefFrom(canvas, shape);
    addPicture(this.scene.textures, grid, canvas);
    if (!this.still) this.moving.set(grid, water);
    return grid;
  }

  private step(): void {
    if (document.visibilityState === 'hidden') return;
    const seconds = this.scene.time.now / 1000;
    for (const [key, w] of this.moving) {
      if (!this.scene.textures.exists(key) || !this.scene.textures.exists(w.art)) {
        this.moving.delete(key);
        continue;
      }
      this.paint(this.scene.textures.get(key).getSourceImage() as HTMLCanvasElement, w, seconds);
      repaintPicture(this.scene.textures, key);
    }
  }

  /**
   * Paints every piece of the grid `out` again: the whole water picture swayed
   * to where it is at `seconds` (or held flat), then cut into its tiles'
   * diamonds, each running `grow` pixels past its edges.
   */
  private paint(out: HTMLCanvasElement, w: Water, seconds: number | undefined, grow = DIAMOND_BLEED): void {
    const source = this.scene.textures.get(w.art).getSourceImage() as CanvasImageSource;
    const side = w.span * T;
    const margin = Math.ceil(BEND) + 1;
    const edge = grow + margin + 2;
    // The picture with a band of itself around it, so every bent row or column reads on past its edges.
    this.tiled.width = this.tiled.height = side + edge * 2;
    const tctx = this.tiled.getContext('2d')!;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) tctx.drawImage(source, edge + i * side, edge + j * side, side, side);
    this.cols.width = this.cols.height = side + grow * 2;
    const cctx = this.cols.getContext('2d')!;
    if (seconds === undefined) {
      // Held flat, nothing is bent: the picture goes over in one piece, not row by row.
      cctx.drawImage(this.tiled, grow - edge, grow - edge);
    } else {
      // The rows sway sideways, then the columns up and down, two pixels at a time.
      const bend = (at: number, across = false) => bendAt(wrap(at, T), seconds, w.biome, across);
      this.rows.width = side + grow * 2;
      this.rows.height = side + (grow + margin) * 2;
      const rctx = this.rows.getContext('2d')!;
      for (let y = 0; y < this.rows.height; y += 2) {
        const at = y - grow - margin;
        rctx.drawImage(this.tiled, edge - grow + bend(at), edge + at, this.rows.width, 2, 0, y, this.rows.width, 2);
      }
      for (let x = 0; x < this.cols.width; x += 2) cctx.drawImage(this.rows, x, margin + bend(x - grow, true), 2, this.cols.height, x, 0, 2, this.cols.height);
    }
    // Each tile's piece turned and squashed as registerDiamondTileset does, into its own slot of the grid.
    const [dw, dh] = [w.width, w.height];
    this.slot.width = dw + DIAMOND_PAD * 2;
    this.slot.height = dh + DIAMOND_PAD * 2;
    const sctx = this.slot.getContext('2d')!;
    const ctx = out.getContext('2d')!;
    ctx.clearRect(0, 0, w.span * this.slot.width, w.span * this.slot.height);
    for (let j = 0; j < w.span; j++) {
      for (let i = 0; i < w.span; i++) {
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, this.slot.width, this.slot.height);
        sctx.setTransform(dw / 2 / T, dh / 2 / T, -dw / 2 / T, dh / 2 / T, DIAMOND_PAD + dw / 2, DIAMOND_PAD);
        sctx.drawImage(this.cols, i * T, j * T, T + grow * 2, T + grow * 2, -grow, -grow, T + grow * 2, T + grow * 2);
        ctx.drawImage(this.slot, i * this.slot.width, j * this.slot.height);
      }
    }
  }
}

const motions = new WeakMap<Phaser.Scene, WaterMotion>();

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
  let motion = motions.get(scene);
  if (!motion) motions.set(scene, (motion = new WaterMotion(scene)));
  const ground = PROJECTION.ground;
  const grid = motion.grid(art, biome, span, ground);
  return diamondLayer(scene, rows, PROJECTION.toScreen(x, y), grid, ground).setDepth(depth);
}
