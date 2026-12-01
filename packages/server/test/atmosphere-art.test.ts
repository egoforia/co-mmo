import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ATMOSPHERE_ANCHORS, atmospherePrompt, processAtmosphere } from '../src/assets/atmosphere-art.ts';
import { maskChecks, maskToAlpha } from '../src/assets/postprocess/mask.ts';

/** A square picture painted as a soft white blob on black: bright in the middle, fading out by `fade` of the size. */
async function softBlob(size = 256, radius = 0.3, colour: [number, number, number] = [255, 255, 255]): Promise<Buffer> {
  const data = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - size / 2, y - size / 2) / size;
      const v = Math.max(0, 1 - d / radius);
      const i = (y * size + x) * 3;
      data[i] = Math.round(colour[0] * v);
      data[i + 1] = Math.round(colour[1] * v);
      data[i + 2] = Math.round(colour[2] * v);
    }
  }
  return sharp(data, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
}

describe('soft masks', () => {
  it('turns brightness into opacity, white all over, keeping the soft falloff', async () => {
    const png = await maskToAlpha(await softBlob(), 128, 64);
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height, info.channels]).toEqual([128, 64, 4]);
    const at = (x: number, y: number) => data[(y * info.width + x) * 4 + 3]!;
    // Solid in the middle, half way out it is partly see-through, and the corners are clear.
    expect(at(64, 32)).toBeGreaterThan(200);
    expect(at(48, 32)).toBeGreaterThan(20);
    expect(at(48, 32)).toBeLessThan(at(64, 32));
    expect(at(0, 0)).toBe(0);
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) expect(Math.min(data[i]!, data[i + 1]!, data[i + 2]!)).toBeGreaterThanOrEqual(250);
  });

  it('turns down a mask with colour, one that runs off the edge, and one that is nearly empty', async () => {
    expect(await maskChecks(await softBlob())).toEqual({ pass: true });
    expect((await maskChecks(await softBlob(256, 0.3, [255, 120, 40]))).why).toMatch(/colour/);
    expect((await maskChecks(await softBlob(256, 0.9))).why).toMatch(/edge/);
    expect((await maskChecks(await softBlob(256, 0.05))).why).toMatch(/too small/);
  });
});

describe('atmosphere pictures', () => {
  it('lists each picture once, with a size it ships at', () => {
    const ids = ATMOSPHERE_ANCHORS.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['atmo-contact-shadow', 'atmo-mist', 'atmo-mote', 'atmo-rain-streak']));
    for (const a of ATMOSPHERE_ANCHORS) expect(a.width * a.height).toBeGreaterThan(0);
  });

  it('paints masks plain white on black, and effect sprites in the game style on magenta', () => {
    const shadow = ATMOSPHERE_ANCHORS.find((a) => a.id === 'atmo-contact-shadow')!;
    expect(atmospherePrompt(shadow)).toMatch(/white shape on a plain pure black/);
    expect(atmospherePrompt(shadow)).not.toMatch(/magenta/i);
    const mote = ATMOSPHERE_ANCHORS.find((a) => a.id === 'atmo-mote')!;
    expect(atmospherePrompt(mote)).toMatch(/magenta/i);
    expect(atmospherePrompt(mote)).toMatch(/tint/);
  });

  it('ships a mask at its game size, and refuses one that fails its checks', async () => {
    const mist = ATMOSPHERE_ANCHORS.find((a) => a.id === 'atmo-mist')!;
    const made = await processAtmosphere(mist, await softBlob());
    expect('png' in made && (await sharp(made.png).metadata())).toMatchObject({ width: 256, height: 128 });
    expect(await processAtmosphere(mist, await softBlob(256, 0.9))).toEqual({ why: expect.stringMatching(/edge/) });
  });
});
