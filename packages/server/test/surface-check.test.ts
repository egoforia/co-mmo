import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { busyReason, shorelineReason, surfaceStats } from '../src/assets/surface-check.ts';
import { buildPrompt, TILE_FRAMING, WATER_FRAMING } from '../src/assets/style.ts';
import { BIOME_KIT } from '../src/assets/kit.ts';
import { wildKit } from '../src/assets/wild-kit.ts';

// The ground and water rules (docs/ground-and-water.md): calm at game size,
// water apart from the ground beside it, and water painted by its own words.

const plain = (hex: string) => sharp({ create: { width: 256, height: 256, channels: 3, background: hex } }).png().toBuffer();

/** Leaves with dark gaps, as fine as the Sanctum meadow that hid its creature: 2-pixel checks at game size. */
async function fineNoise(): Promise<Buffer> {
  const size = 256;
  const data = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = (Math.floor(x / 4) + Math.floor(y / 4)) % 2 ? 90 : 25;
    data.fill(v, (y * size + x) * 3, (y * size + x) * 3 + 3);
  }
  return sharp(data, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
}

/** Four big calm patches two shades apart. */
async function bigPatches(): Promise<Buffer> {
  const size = 256;
  const data = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) data.fill((x < 128) !== (y < 128) ? 62 : 70, (y * size + x) * 3, (y * size + x) * 3 + 3);
  return sharp(data, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
}

describe('ground and water checks', () => {
  it('turns down fine high-contrast noise and passes big calm shapes', async () => {
    expect(busyReason(await surfaceStats(await fineNoise()))).toMatch(/fine high-contrast detail/);
    expect(busyReason(await surfaceStats(await bigPatches()))).toBeUndefined();
    expect(busyReason(await surfaceStats(await plain('#3a3f4a')))).toBeUndefined();
  });

  it('wants water clearly lighter or darker than its ground', async () => {
    const ground = await surfaceStats(await plain('#34493e'));
    expect(shorelineReason(ground, await surfaceStats(await plain('#2f4440')))).toMatch(/shore is hard to see/);
    expect(shorelineReason(ground, await surfaceStats(await plain('#1b2a3b')))).toBeUndefined();
  });

  it('paints every water tile with the water words and every ground tile with the ground words', () => {
    const tiles = [...BIOME_KIT, ...wildKit('mushroom-hollow'), ...wildKit('frostpeak')].filter((a) => a.kind === 'tile');
    const water = tiles.filter((a) => a.id.endsWith('-water') || /pond|pool|sea|oasis/.test(a.id));
    expect(water.length).toBeGreaterThan(5);
    for (const tile of tiles) {
      const prompt = buildPrompt(tile);
      const isWater = water.includes(tile);
      expect(prompt.includes(WATER_FRAMING), tile.id).toBe(isWater);
      expect(prompt.includes(TILE_FRAMING), tile.id).toBe(!isWater);
    }
  });
});
