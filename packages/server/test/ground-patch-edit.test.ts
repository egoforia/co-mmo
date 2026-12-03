import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { editSource, patchEditPrompt, patchesFromEdit, tilesAcross } from '../src/assets/ground-patch-edit.ts';
import { PATCH_SIZE } from '../src/assets/ground-patches.ts';

/** A plain grey picture with a little even grain, like a calm ground. */
async function ground(): Promise<Buffer> {
  const raw = Buffer.alloc(1024 * 1024 * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = 70 + ((i * 7919) % 9);
  return sharp(raw, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toBuffer();
}

/** `png` with darker squares at `places` (top-left corners, `side` pixels), and a slight change everywhere, as a model's repaint has. */
async function edited(png: Buffer, places: [number, number][], side: number): Promise<Buffer> {
  const raw = await sharp(png).removeAlpha().raw().toBuffer();
  for (let i = 0; i < raw.length; i++) raw[i] = raw[i]! + 2;
  for (const [x0, y0] of places) {
    for (let y = y0; y < y0 + side; y++) for (let x = x0; x < x0 + side; x++) for (let c = 0; c < 3; c++) raw[(y * 1024 + x) * 3 + c] = 40;
  }
  return sharp(raw, { raw: { width: 1024, height: 1024, channels: 3 } }).png().toBuffer();
}

describe('ground patches painted from the ground', () => {
  it('lays a one-tile ground three tiles across, and keeps a wide ground its own', async () => {
    expect(tilesAcross(1)).toBe(3);
    expect(tilesAcross(4)).toBe(4);
    expect((await sharp(await editSource(await ground(), 1)).metadata()).width).toBe(1024);
  });

  it('asks to keep the picture and change three places, without rims', () => {
    const words = patchEditPrompt('a damp place', 1);
    expect(words).toContain('Keep the whole picture exactly as it is');
    expect(words).toContain('In three places');
    expect(words).toContain('no rim, ring, outline or border');
  });

  it('keeps only what changed, each place a patch at the ground\'s own scale, and drops one touching the edge', async () => {
    const before = await ground();
    const after = await edited(before, [[150, 150], [600, 300], [300, 650], [0, 900]], 200);
    const patches = await patchesFromEdit(before, after, 1);
    expect(patches).toHaveLength(3);
    for (const p of patches) {
      const { width = 0, channels } = await sharp(p).metadata();
      // 200 pixels of a picture 3 tiles across is about two thirds of a tile, plus a margin.
      expect(width).toBeGreaterThan(PATCH_SIZE * 0.6);
      expect(width).toBeLessThan(PATCH_SIZE * 1.2);
      expect(channels).toBe(4);
      const stats = await sharp(p).stats();
      expect(stats.channels[3]!.min).toBe(0);
      expect(stats.channels[3]!.max).toBe(255);
    }
  });
});
