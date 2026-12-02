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

/** What one ground or water texture measures at game size. */
export interface SurfaceStats {
  /** Average lightness, 0 to 255. */
  mean: number;
  /** Standard deviation of lightness: how strong its big shapes are. */
  spread: number;
  /** Average lightness step between neighbouring pixels: how much fine noise it has. */
  grain: number;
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
  return { mean, spread: Math.sqrt(square / n), grain: steps / (2 * side * (side - 1)) };
}

/** Why a ground or water texture is too busy to put creatures on, or undefined when it is calm enough. */
export function busyReason(stats: SurfaceStats): string | undefined {
  if (stats.grain > SURFACE_MAX_GRAIN) return 'the texture is full of fine high-contrast detail that turns to noise at game size: paint a few big calm shapes instead of many small ones with dark gaps';
  if (stats.spread > SURFACE_MAX_SPREAD) return 'the texture has too much light-and-dark contrast: keep its shapes within a few close shades so creatures and loot stand out on it';
  return undefined;
}

/** Why a biome's water would not read apart from its ground, or undefined when it does. */
export function shorelineReason(ground: SurfaceStats, water: SurfaceStats): string | undefined {
  const step = Math.abs(ground.mean - water.mean);
  if (step >= WATER_MIN_STEP) return undefined;
  return `the water is almost as light as the ground beside it (${Math.floor(step)} apart, at least ${WATER_MIN_STEP} needed), so the shore is hard to see, above all at night`;
}
