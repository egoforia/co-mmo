import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { busyReason, hueStep, shorelineReason, surfaceStats } from '../src/assets/surface-check.ts';
import { buildPrompt, TILE_FRAMING, WATER_FRAMING } from '../src/assets/style.ts';
import { STYLE } from '../src/assets/style-profile.ts';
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

  it('lets water read apart by colour alone, as the mill race in the Owner\'s target does', async () => {
    // Dusky violet earth and cool teal water of nearly the same lightness, as in that shot.
    const earth = await surfaceStats(await plain('#4a3c4a'));
    const teal = await surfaceStats(await plain('#2f4a4c'));
    expect(Math.abs(earth.mean - teal.mean)).toBeLessThan(12);
    expect(hueStep(earth, teal)).toBeGreaterThanOrEqual(10);
    expect(shorelineReason(earth, teal)).toBeUndefined();
    // The same lightness and colour still fails.
    expect(shorelineReason(earth, await surfaceStats(await plain('#453a45')))).toMatch(/same lightness and colour/);
  });

  it('paints lava and cloud seas with the old water words, not the dark cool water look', () => {
    const others = [...wildKit('ember-wastes'), ...wildKit('sky-ruins')].filter((a) => a.notWater);
    expect(others).toHaveLength(2);
    for (const tile of others) expect(buildPrompt(tile)).not.toMatch(/mill race/);
    expect(buildPrompt(BIOME_KIT.find((a) => a.id === 'woods-pool')!)).toMatch(/mill race/);
  });

  it('paints every water tile with the water words and every ground tile with the ground words', () => {
    const tiles = [...BIOME_KIT, ...wildKit('mushroom-hollow'), ...wildKit('frostpeak')].filter((a) => a.kind === 'tile');
    const water = tiles.filter((a) => a.id.endsWith('-water') || /pond|pool|sea|oasis/.test(a.id));
    expect(water.length).toBeGreaterThan(5);
    for (const tile of tiles) {
      const prompt = buildPrompt(tile);
      const isWater = water.includes(tile);
      expect(prompt.includes(STYLE.waterBase), tile.id).toBe(isWater);
      expect(prompt.includes(tile.framing ?? WATER_FRAMING), tile.id).toBe(isWater);
      expect(prompt.includes(TILE_FRAMING), tile.id).toBe(!isWater);
    }
  });
});

describe('ground painted over several tiles, and its patches', () => {
  it('asks a big ground picture for broad soft areas, with no stone words, and only when it spans several tiles', async () => {
    const { BIOME_KIT } = await import('../src/assets/kit.ts');
    const meadow = BIOME_KIT.find((a) => a.id === 'sanctum-meadow')!;
    expect(meadow.span).toBe(4);
    const prompt = buildPrompt(meadow);
    expect(prompt).toContain('A large stretch of ground');
    for (const stone of ['obsidian', 'bevel', 'basalt', 'grid']) expect(prompt).not.toContain(stone);
    expect(buildPrompt({ ...meadow, span: undefined })).not.toContain('A large stretch of ground');
  });

  it('frames a patch sheet on magenta in its grid, apart from the ground and water words', async () => {
    const sheet = { id: 'test-patches', name: 'Test patches', kind: 'decal' as const, biome: 'sanctum' as const, patches: { cols: 3, rows: 2 }, silhouetteHook: 'petals', body: 'loose', colors: { main: 'green' }, mood: 'calm' };
    const prompt = buildPrompt(sheet);
    expect(prompt).toContain('A sheet of 6 separate small flat ground patches');
    expect(prompt).toContain('3 columns and 2 rows');
    expect(prompt).not.toContain(TILE_FRAMING);
  });

  it('cuts a patch sheet into one see-through patch per painted cell, each one tile', async () => {
    const { cutPatches, PATCH_SIZE } = await import('../src/assets/ground-patches.ts');
    const green = await sharp({ create: { width: 120, height: 60, channels: 3, background: '#34493e' } }).png().toBuffer();
    const sheet = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#ff00ff' } })
      .composite([{ input: green, left: 90, top: 120 }, { input: green, left: 390, top: 120 }, { input: green, left: 690, top: 420 }])
      .png().toBuffer();
    const patches = await cutPatches(sheet, { cols: 3, rows: 2 });
    expect(patches).toHaveLength(3);
    const { width, height, hasAlpha } = await sharp(patches[0]!).metadata();
    expect([width, height, hasAlpha]).toEqual([PATCH_SIZE, PATCH_SIZE, true]);
  });
});
