import sharp from 'sharp';

// The free checks for the ground and water a land is laid with
// (docs/ground-and-water.md). They measure a texture at the size the game
// shows it, one 128-pixel tile, because detail that reads as a surface at
// 1024 pixels turns into fizz once shrunk onto a diamond under a creature.

/** The size the game shows one ground or water tile at, in pixels. */
const GAME_TILE = 128;

/**
 * How busy a texture may be at game size (lightness 0 to 255). `spread` is
 * the standard deviation of lightness: big light-and-dark shapes. `grain` is
 * the average lightness step between neighbouring pixels: fine noise, such
 * as hundreds of leaves with dark gaps. Set from the shipped tiles on
 * 2026-12-02: calm ones (woods moss, Mushroom Hollow, the Sanctum pond) sit
 * near spread 6 and grain 2; the Sanctum meadow that swallowed its creature
 * measured spread 20 and grain 11.
 */
export const SURFACE_MAX_SPREAD = 14;
export const SURFACE_MAX_GRAIN = 7;

/** How far apart a biome's water and ground must be in average lightness, so water reads as not-walkable even at night. */
export const WATER_MIN_STEP = 12;

/**
 * How far apart in colour (CIELAB a*b*, lightness left out) a biome's water
 * and ground may instead be. The Owner's water target, the first Pillars of
 * Eternity's mill race at night, has its teal water only 5 lighter than the
 * dusky earth beside it yet reads at once: the two are 12 apart in colour.
 */
export const WATER_MIN_HUE_STEP = 10;

/** What one ground or water texture measures at game size. */
export interface SurfaceStats {
  /** Average lightness, 0 to 255. */
  mean: number;
  /** Standard deviation of lightness: how strong its big shapes are. */
  spread: number;
  /** Average lightness step between neighbouring pixels: how much fine noise it has. */
  grain: number;
  /** Average CIELAB a* (green below zero, red above) and b* (blue below zero, yellow above): its colour, apart from lightness. */
  a: number;
  b: number;
}

const linear = (c: number) => (c <= 10.31475 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const labF = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** CIELAB a* and b* of one sRGB colour (D65). */
export function labColour(r: number, g: number, b: number): { a: number; b: number } {
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const x = labF((0.4124 * lr + 0.3576 * lg + 0.1805 * lb) / 0.95047);
  const y = labF(0.2126 * lr + 0.7152 * lg + 0.0722 * lb);
  const z = labF((0.0193 * lr + 0.1192 * lg + 0.9505 * lb) / 1.08883);
  return { a: 500 * (x - y), b: 200 * (y - z) };
}

/** How far apart two textures are in colour, lightness left out (CIELAB a*b* distance). */
export function hueStep(one: SurfaceStats, other: SurfaceStats): number {
  return Math.hypot(one.a - other.a, one.b - other.b);
}

/**
 * Measures a texture as the game shows it; `centerCrop` keeps only that
 * central share first, as the kit does for water, and `span` is how many
 * tiles each way one picture covers (measured at that many tiles' pixels).
 */
export async function surfaceStats(png: Buffer, centerCrop?: number, span = 1): Promise<SurfaceStats> {
  const side = GAME_TILE * span;
  let img = sharp(png).removeAlpha();
  if (centerCrop) {
    const { width = 0, height = 0 } = await sharp(png).metadata();
    const w = Math.round(width * centerCrop);
    const h = Math.round(height * centerCrop);
    img = img.extract({ left: Math.round((width - w) / 2), top: Math.round((height - h) / 2), width: w, height: h });
  }
  const { data } = await img.resize(side, side, { fit: 'cover', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const n = side * side;
  const light = new Float32Array(n);
  for (let i = 0; i < n; i++) light[i] = 0.299 * data[i * 3]! + 0.587 * data[i * 3 + 1]! + 0.114 * data[i * 3 + 2]!;
  let sum = 0;
  for (const v of light) sum += v;
  let a = 0;
  let b = 0;
  for (let i = 0; i < n; i++) {
    const lab = labColour(data[i * 3]!, data[i * 3 + 1]!, data[i * 3 + 2]!);
    a += lab.a;
    b += lab.b;
  }
  const mean = sum / n;
  let square = 0;
  for (const v of light) square += (v - mean) ** 2;
  let steps = 0;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const v = light[y * side + x]!;
      if (x + 1 < side) steps += Math.abs(v - light[y * side + x + 1]!);
      if (y + 1 < side) steps += Math.abs(v - light[(y + 1) * side + x]!);
    }
  }
  return { mean, spread: Math.sqrt(square / n), grain: steps / (2 * side * (side - 1)), a: a / n, b: b / n };
}

/** Why a ground or water texture is too busy to put creatures on, or undefined when it is calm enough. */
export function busyReason(stats: SurfaceStats): string | undefined {
  if (stats.grain > SURFACE_MAX_GRAIN) return 'the texture is full of fine high-contrast detail that turns to noise at game size: paint a few big calm shapes instead of many small ones with dark gaps';
  if (stats.spread > SURFACE_MAX_SPREAD) return 'the texture has too much light-and-dark contrast: keep its shapes within a few close shades so creatures and loot stand out on it';
  return undefined;
}

/** True when water and ground read apart: far enough in lightness, or far enough in colour. */
export function shoreReads(ground: SurfaceStats, water: SurfaceStats): boolean {
  return Math.abs(ground.mean - water.mean) >= WATER_MIN_STEP || hueStep(ground, water) >= WATER_MIN_HUE_STEP;
}

/** Why a biome's water would not read apart from its ground, or undefined when it does. */
export function shorelineReason(ground: SurfaceStats, water: SurfaceStats): string | undefined {
  if (shoreReads(ground, water)) return undefined;
  const step = Math.abs(ground.mean - water.mean);
  return `the water is almost the same lightness and colour as the ground beside it (${Math.floor(step)} apart in lightness, at least ${WATER_MIN_STEP} needed, or ${Math.floor(hueStep(ground, water))} apart in colour, at least ${WATER_MIN_HUE_STEP} needed), so the shore is hard to see, above all at night`;
}

/**
 * How visibly a texture repeats once laid tile after tile. Set from the game
 * copies on 2026-12-03: the grounds the Owner liked sit near blotch 0.3 to 4,
 * the cut-wrong Sunken Drafts floor measured 6; the woods cave floor shows a
 * seam of 14 where its edges meet.
 */
export const REPEAT_MAX_BLOTCH = 5.5;
export const REPEAT_MAX_SEAM = 4;
export const REPEAT_MAX_EDGE = 5;

/** What repeating one ground or water texture measures, on lightness 0 to 255. */
export interface RepeatStats {
  /** Spread of the picture shrunk to 8 × 8: big light or dark patches that show as a grid when tiled. */
  blotch: number;
  /** Average lightness jump where the picture meets its own copy, right to left and bottom to top. */
  seam: number;
  /** How much darker (below zero) or lighter (above) its edges are than its middle. */
  edge: number;
}

async function lightness(png: Buffer, side: number): Promise<Float32Array> {
  const { data } = await sharp(png).removeAlpha().resize(side, side, { fit: 'cover', kernel: 'lanczos3' }).raw().toBuffer({ resolveWithObject: true });
  const light = new Float32Array(side * side);
  for (let i = 0; i < light.length; i++) light[i] = 0.299 * data[i * 3]! + 0.587 * data[i * 3 + 1]! + 0.114 * data[i * 3 + 2]!;
  return light;
}

/** Measures how a game copy repeats, at the size the game shows it (`span` tiles each way). */
export async function repeatStats(png: Buffer, span = 1): Promise<RepeatStats> {
  const side = GAME_TILE * span;
  const light = await lightness(png, side);
  let seam = 0;
  for (let i = 0; i < side; i++) {
    seam += Math.abs(light[i * side]! - light[i * side + side - 1]!);
    seam += Math.abs(light[i]! - light[(side - 1) * side + i]!);
  }
  let edge = 0;
  let edges = 0;
  let middle = 0;
  let middles = 0;
  const band = side / 8;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const inset = Math.min(x, y, side - 1 - x, side - 1 - y);
      if (inset < band) (edge += light[y * side + x]!), edges++;
      else if (inset >= side / 4) (middle += light[y * side + x]!), middles++;
    }
  }
  const small = await lightness(png, 8);
  const mean = small.reduce((a, v) => a + v, 0) / small.length;
  const blotch = Math.sqrt(small.reduce((a, v) => a + (v - mean) ** 2, 0) / small.length);
  return { blotch, seam: seam / (2 * side), edge: edge / edges - middle / middles };
}

/** Why a texture shows a grid when it repeats, or undefined when it lies smoothly. */
export function repeatReason(stats: RepeatStats): string | undefined {
  if (stats.seam > REPEAT_MAX_SEAM) return 'its edges do not meet: a line shows where each copy joins the next';
  if (Math.abs(stats.edge) > REPEAT_MAX_EDGE) return `its edges are ${stats.edge < 0 ? 'darker' : 'lighter'} than its middle, so every tile shows as a square`;
  if (stats.blotch > REPEAT_MAX_BLOTCH) return 'it has a big light or dark patch that shows again on every tile';
  return undefined;
}
