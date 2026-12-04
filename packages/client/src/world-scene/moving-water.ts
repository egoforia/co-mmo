import Phaser from 'phaser';
import { TILE_PIXELS, Tile } from '@co-mmo/shared';
import { DIAMOND_BLEED, DIAMOND_PAD, TILE_MARGIN, biomeLook } from '../textures.ts';
import { PROJECTION } from '../projection.ts';
import { groundLayer } from './walls.ts';

// Water and lava that move (docs/ground-and-water.md, Moving pictures): the
// game sways the land's painted water picture in place, each row and column of
// it bent a few pixels by slow waves, so its painted shapes wobble as water
// does. It moves painted pixels and draws nothing new. (A first try slid the
// whole picture under a faint copy; the Owner found it read as a scrolling
// picture, not water, on 2026-12-03.) Each land's water is laid as a layer of
// its own over the ground, from a one-tile strip, so only that small texture is
// painted again and sent to the graphics card, a few times a second, one timer
// for every water picture; it holds still for players who ask for less motion,
// in automated browsers and while the page is hidden.

const T = TILE_PIXELS;

/** Seconds one sway of the waves takes: slow, so a fight on a lakeshore never feels busy; lava slower. */
export function waveSeconds(biome: string): number {
  return biome === 'ember-wastes' ? 11 : 6;
}

/** How far, in the tile's pixels, the waves bend the picture at most. */
const BEND = 2.5;

/** How often the moving water is painted again, a second. */
const STEPS_A_SECOND = 12;

/** The rows of a chunk with only its water: slot 0 of the water's own strip where the tile is water, nothing elsewhere. */
export function waterRows(tiles: readonly (readonly number[])[]): number[][] | undefined {
  let any = false;
  const rows = tiles.map((row) => row.map((t) => (t === Tile.Water ? ((any = true), 0) : -1)));
  return any ? rows : undefined;
}

/** A one-tile square strip holding the water picture `art`, for groundLayer to turn into a diamond. */
export function waterStrip(scene: Phaser.Scene, art: string): string {
  const key = `water-strip-${art}`;
  if (scene.textures.exists(key)) return key;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = T + TILE_MARGIN * 2;
  canvas.getContext('2d')!.drawImage(scene.textures.get(art).getSourceImage() as CanvasImageSource, TILE_MARGIN, TILE_MARGIN, T, T);
  scene.textures.addCanvas(key, canvas);
  return key;
}

/**
 * How far the row (or column) at `at` pixels into the tile is bent after
 * `seconds`: two slow waves whose lengths divide the tile, so the bent picture
 * still meets itself at every edge, and whose beat repeats.
 */
export function bendAt(at: number, seconds: number, biome: string, across = false): number {
  const turn = (seconds / waveSeconds(biome)) * Math.PI * 2;
  const [a, b] = across ? [at / (T / 2), at / T] : [at / T, at / (T / 2)];
  return BEND * (0.65 * Math.sin(a * Math.PI * 2 + turn * (across ? -1 : 1)) + 0.35 * Math.sin(b * Math.PI * 2 + turn * 0.6));
}

interface Moving { diamond: string; art: string; biome: string; width: number; height: number }

/** Every scene's moving water: one entry for each water picture shown, and one timer. */
class WaterMotion {
  private readonly moving = new Map<string, Moving>();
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
    this.tiled.width = this.tiled.height = T * 3;
    if (this.still) return;
    const timer = scene.time.addEvent({ delay: 1000 / STEPS_A_SECOND, loop: true, callback: () => this.step() });
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => timer.remove());
  }

  /** Moves the water of the diamond strip `diamond`, made from `art`, at its land's pace. */
  track(entry: Moving): void {
    this.moving.set(entry.diamond, entry);
  }

  private step(): void {
    if (document.visibilityState === 'hidden') return;
    const seconds = this.scene.time.now / 1000;
    for (const [key, m] of this.moving) {
      const texture = this.scene.textures.exists(key) ? (this.scene.textures.get(key) as Phaser.Textures.CanvasTexture) : undefined;
      if (!texture || !this.scene.textures.exists(m.art)) {
        this.moving.delete(key);
        continue;
      }
      this.paint(texture, m, seconds);
    }
  }

  /** Paints the strip's one diamond again with the water swayed to where it is at `seconds`. */
  private paint(texture: Phaser.Textures.CanvasTexture, m: Moving, seconds: number): void {
    const source = this.scene.textures.get(m.art).getSourceImage() as CanvasImageSource;
    const grow = DIAMOND_BLEED;
    const side = T + grow * 2;
    const margin = Math.ceil(BEND) + 1;
    // Three by three copies, so every bent row or column reads its pixels from the copy beside it.
    const tctx = this.tiled.getContext('2d')!;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) tctx.drawImage(source, i * T, j * T, T, T);
    // The rows sway sideways, then the columns up and down, two pixels at a time.
    this.rows.width = side;
    this.rows.height = side + margin * 2;
    const rctx = this.rows.getContext('2d')!;
    for (let y = 0; y < this.rows.height; y += 2) {
      const at = T - grow - margin + y;
      rctx.drawImage(this.tiled, T - grow + bendAt(at % T, seconds, m.biome), at, side, 2, 0, y, side, 2);
    }
    this.cols.width = this.cols.height = side;
    const cctx = this.cols.getContext('2d')!;
    for (let x = 0; x < side; x += 2) cctx.drawImage(this.rows, x, margin + bendAt((T - grow + x) % T, seconds, m.biome, true), 2, side, x, 0, 2, side);
    const [w, h] = [m.width, m.height];
    this.slot.width = w + DIAMOND_PAD * 2;
    this.slot.height = h + DIAMOND_PAD * 2;
    const sctx = this.slot.getContext('2d')!;
    // The same turn and squash as registerDiamondTileset, so the moving diamond lies exactly where the still one did.
    sctx.setTransform(w / 2 / T, h / 2 / T, -w / 2 / T, h / 2 / T, DIAMOND_PAD + w / 2, DIAMOND_PAD);
    sctx.drawImage(this.cols, -grow, -grow);
    const ctx = (texture.getSourceImage() as HTMLCanvasElement).getContext('2d')!;
    ctx.clearRect(0, 0, this.slot.width, this.slot.height);
    ctx.drawImage(this.slot, 0, 0);
    texture.refresh();
  }
}

const motions = new WeakMap<Phaser.Scene, WaterMotion>();

/** Moves a land's water laid from the diamond strip `diamond` (made from the picture `art`). */
export function moveWater(scene: Phaser.Scene, diamond: string, art: string, biome: string, size: { width: number; height: number }): void {
  let motion = motions.get(scene);
  if (!motion) motions.set(scene, (motion = new WaterMotion(scene)));
  motion.track({ diamond, art, biome, ...size });
}

/**
 * The moving water of a chunk whose tiles are `tiles` (top-left at world x, y),
 * laid over its ground at `depth`; undefined when it has no water or its
 * land's water is not painted.
 */
export function movingWaterLayer(scene: Phaser.Scene, tiles: readonly (readonly number[])[], x: number, y: number, biome: string, depth: number): Phaser.Tilemaps.TilemapLayer | undefined {
  const rows = waterRows(tiles);
  const art = [biomeLook(biome).water, biomeLook('sanctum').water].find((id) => scene.textures.exists(id));
  if (!rows || !art) return undefined;
  const strip = waterStrip(scene, art);
  const layer = groundLayer(scene, rows, x, y, depth, strip);
  const ground = PROJECTION.ground;
  moveWater(scene, `${strip}-diamond${ground.width === 160 && ground.height === 80 ? '' : `-${ground.width}x${ground.height}`}`, art, biome, ground);
  return layer;
}
