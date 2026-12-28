import Phaser from 'phaser';
import { TILE_PIXELS, Tile, piecePicture, tileBuildingAt, type RegionMap } from '@co-mmo/shared';
import { TILE_MARGIN, propTexture, registerBuildingTileset, registerStoreyTileset, registerTileset, stairTexture } from './textures.ts';

// The mini map's pictures of each floor, put together from the same painted
// tiles, trees, rocks and set pieces the world is drawn with, only smaller.
// Nothing here is drawn in code: every pixel is copied from painted art.

/** Pixels across one tile in a floor's picture; the map shows it smaller or larger as it zooms. */
export const PLAN_PIXELS = 8;

/** A part of a floor's picture and the tiles it covers. */
export interface PlanPiece {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  width: number;
  height: number;
}

const T = TILE_PIXELS;

/** Rows of tiles put down between two rests: a millisecond or so of work. */
const REST_ROWS = 8;

/** A tile shrunk to PLAN_PIXELS each way: its pixels, row by row. */
type Swatch = Uint32Array;

/**
 * A floor of a region as the mini map shows it: the whole land for the
 * ground (buildings as their floor plans), or each storey of a floor above
 * or below it over its own rectangle. It rests at each `yield`, so it can be
 * put together a little at a time (mini-map-keeper.ts).
 */
export function* floorPlan(scene: Phaser.Scene, map: RegionMap, floor: number): Generator<void, PlanPiece[]> {
  const swatch = swatches(scene);
  if (floor !== 0) {
    const pieces: PlanPiece[] = [];
    for (const s of map.storeys) {
      if (s.floor !== floor) continue;
      const strip = registerStoreyTileset(scene, s);
      // Furniture stands on the floor, as it is drawn in the world.
      const piece = yield* tiles(s.width, s.height, (x, y) => {
        if (s.covers?.[y * s.width + x] === 0) return undefined;
        const t = s.tiles[y * s.width + x] as Tile;
        return swatch(strip, t === Tile.Blocked ? Tile.Floor : t);
      });
      const ctx = piece.getContext('2d')!;
      landmarks(scene, ctx, map, floor, s.x, s.y);
      stairs(scene, ctx, map, floor, s.x, s.y);
      pieces.push({ canvas: piece, x: s.x, y: s.y, width: s.width, height: s.height });
      yield;
    }
    return pieces;
  }
  const land = registerTileset(scene, map.def);
  const inside = map.buildings.map((b) => ({ b, strip: registerBuildingTileset(scene, b.style) }));
  const canvas = yield* tiles(map.width, map.height, (x, y) => {
    const home = inside.find(({ b }) => x >= b.x && y >= b.y && x < b.x + b.width && y < b.y + b.height);
    const t = groundTile(map, x, y);
    const drawn = home ? undefined : tileBuildingAt(map, x, y);
    if (drawn) return swatch(registerBuildingTileset(scene, drawn.style), Tile.Floor);
    return swatch(home?.strip ?? land, home && t === Tile.Ground ? Tile.Floor : t);
  });
  const ctx = canvas.getContext('2d')!;
  const plant = stamps(ctx);
  for (let y = 0; y < map.height; y++) {
    if (y % REST_ROWS === 0) yield;
    for (let x = 0; x < map.width; x++) {
      const t = map.tiles[y * map.width + x];
      if (t !== Tile.Tree && t !== Tile.Rock) continue;
      const art = propTexture(scene, map.def.biome, t === Tile.Tree ? 'tree' : 'rock', (x * 7 + y * 13) % 3);
      if (art) plant(source(scene, art), x, y, t === Tile.Tree ? 1.4 : 1);
    }
  }
  yield;
  landmarks(scene, ctx, map, 0, 0, 0);
  stairs(scene, ctx, map, 0, 0, 0);
  return [{ canvas, x: 0, y: 0, width: map.width, height: map.height }];
}

/** The tile to show on the ground: under a tree or rock its ground, under a set piece whatever surrounds it. */
function groundTile(map: RegionMap, x: number, y: number): Tile {
  const at = (tx: number, ty: number) => (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height ? undefined : (map.tiles[ty * map.width + tx] as Tile));
  const t = at(x, y)!;
  if (t !== Tile.Blocked) return t;
  const around = [at(x, y - 1), at(x, y + 1), at(x - 1, y), at(x + 1, y)];
  return around.includes(Tile.Floor) ? Tile.Floor : around.filter((n) => n === Tile.Path).length >= 2 ? Tile.Path : Tile.Ground;
}

/**
 * A canvas `width` by `height` tiles, each copied from the swatch the
 * callback picks. The pixels are copied here and handed over once: drawing
 * a land's 65,536 tiles one by one stopped the game for half a second.
 */
function* tiles(width: number, height: number, pick: (x: number, y: number) => Swatch | undefined): Generator<void, HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = width * PLAN_PIXELS;
  canvas.height = height * PLAN_PIXELS;
  const ctx = canvas.getContext('2d')!;
  const whole = ctx.createImageData(canvas.width, canvas.height);
  const out = new Uint32Array(whole.data.buffer);
  for (let y = 0; y < height; y++) {
    if (y % REST_ROWS === 0) yield;
    for (let x = 0; x < width; x++) {
      const s = pick(x, y);
      if (!s) continue;
      for (let row = 0; row < PLAN_PIXELS; row++) {
        const from = row * PLAN_PIXELS;
        const to = (y * PLAN_PIXELS + row) * canvas.width + x * PLAN_PIXELS;
        for (let i = 0; i < PLAN_PIXELS; i++) out[to + i] = s[from + i]!;
      }
    }
  }
  yield;
  ctx.putImageData(whole, 0, 0);
  yield;
  return canvas;
}

/** Set pieces and furniture standing on a floor, on a picture whose top-left tile is (ox, oy). */
function landmarks(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, map: RegionMap, floor: number, ox: number, oy: number): void {
  for (const l of map.landmarks) {
    if ((l.floor ?? 0) !== floor || !scene.textures.exists(l.asset)) continue;
    const pic = piecePicture(l);
    stand(ctx, source(scene, l.asset), pic.left + pic.width / 2 - ox, pic.top + pic.height - oy, pic.width);
  }
}

/** Stairs and ladders on a floor, once their pictures are painted (until then the world labels them). */
function stairs(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, map: RegionMap, floor: number, ox: number, oy: number): void {
  for (const s of map.stairways) {
    if (s.lower !== floor && s.upper !== floor) continue;
    const isUp = floor === s.lower;
    const art = stairTexture(scene, map.def.biome, s, isUp);
    if (art && scene.textures.exists(art)) stand(ctx, source(scene, art), s.x - ox + s.width / 2, s.y - oy + s.height, s.width);
    drawStairBadge(ctx, s.x - ox + s.width / 2, s.y - oy + s.height / 2, isUp);
  }
}

/** Draws a high-contrast navigation badge for stairs on the mini map (gold for up, cyan for down). */
function drawStairBadge(ctx: CanvasRenderingContext2D, x: number, y: number, isUp: boolean): void {
  const px = x * PLAN_PIXELS;
  const py = y * PLAN_PIXELS;
  const r = 4;
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fillStyle = isUp ? '#1e1505' : '#041620';
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = isUp ? '#ffd359' : '#8ee8f5';
  ctx.stroke();

  ctx.fillStyle = isUp ? '#ffd359' : '#8ee8f5';
  ctx.font = 'bold 6px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(isUp ? '▲' : '▼', px, py + (isUp ? -0.5 : 0.5));
  ctx.restore();
}

/** Draws a picture `width` tiles across, its bottom middle at tile point (x, y). */
function stand(ctx: CanvasRenderingContext2D, img: CanvasImageSource & { width: number; height: number }, x: number, y: number, width: number): void {
  if (!img.width || !img.height) return;
  const w = width * PLAN_PIXELS;
  const h = (w * img.height) / img.width;
  ctx.drawImage(img, x * PLAN_PIXELS - w / 2, y * PLAN_PIXELS - h, w, h);
}

/**
 * Stands the same few pictures on many tiles (a land's trees and rocks), as
 * `stand` would with their feet at the bottom middle of tile (x, y): each is
 * shrunk once, then copied. Every tile starts on a whole pixel, so all of a
 * picture's copies fall between the pixels the same way and look the same.
 */
function stamps(ctx: CanvasRenderingContext2D): (img: HTMLImageElement | HTMLCanvasElement, x: number, y: number, width: number) => void {
  const made = new Map<string, { canvas: HTMLCanvasElement; up: number; left: number }>();
  const names = new Map<unknown, number>();
  return (img, x, y, width) => {
    if (!img.width || !img.height) return;
    if (!names.has(img)) names.set(img, names.size);
    const key = `${names.get(img)} ${width}`;
    let stamp = made.get(key);
    if (!stamp) {
      // In whole tiles, with room for all of it round the tile it stands on.
      const left = Math.ceil(width / 2);
      const up = Math.ceil((width * img.height) / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = (left * 2 + 1) * PLAN_PIXELS;
      canvas.height = (up + 1) * PLAN_PIXELS;
      stand(canvas.getContext('2d')!, img, left + 0.5, up + 1, width);
      made.set(key, (stamp = { canvas, up, left }));
    }
    ctx.drawImage(stamp.canvas, (x - stamp.left) * PLAN_PIXELS, (y - stamp.up) * PLAN_PIXELS);
  };
}

function source(scene: Phaser.Scene, key: string): HTMLImageElement | HTMLCanvasElement {
  return scene.textures.get(key).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
}

/**
 * Each painted tile of a tile strip shrunk to the plan's size once, so
 * putting a land together is copying small squares, not shrinking the
 * painting tens of thousands of times.
 */
function swatches(scene: Phaser.Scene): (strip: string, tile: Tile) => Swatch | undefined {
  const made = new Map<string, Swatch | undefined>();
  return (strip, tile) => {
    const key = `${strip}:${tile}`;
    if (made.has(key)) return made.get(key);
    const src = source(scene, strip);
    const step = T + TILE_MARGIN * 2;
    let swatch: Swatch | undefined;
    if ((tile + 1) * step <= src.width) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = PLAN_PIXELS;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(src, tile * step + TILE_MARGIN, TILE_MARGIN, T, T, 0, 0, PLAN_PIXELS, PLAN_PIXELS);
      swatch = new Uint32Array(ctx.getImageData(0, 0, PLAN_PIXELS, PLAN_PIXELS).data.buffer);
    }
    made.set(key, swatch);
    return swatch;
  };
}
