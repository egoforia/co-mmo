import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { footprintGuide, guidePatch } from '../src/assets/footprint-guide.ts';
import { removeGuideMarks, removeGuideMarksInFrame, removeKeyBackground, removeKeySpill } from '../src/assets/postprocess.ts';
import { freeChecks } from '../src/assets/style-check.ts';

const alphaAt = async (png: Buffer, x: number, y: number) => {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[(y * info.width + x) * 4 + 3]!;
};

/** A plain block standing in the middle of the guide, as a model that copied the guide would paint it. */
async function paintedOnGuide(colour: string, block = { w: 200, h: 420 }) {
  const guide = await footprintGuide({ width: 1, height: 1 });
  const body = await sharp({ create: { width: block.w, height: block.h, channels: 3, background: colour } }).png().toBuffer();
  const p = guidePatch({ width: 1, height: 1 });
  const left = Math.round(p.front.x - block.w / 2);
  const top = Math.round(p.front.y - block.h - 20);
  const png = await sharp(guide).composite([{ input: body, left, top }]).png().toBuffer();
  const cut = await removeKeyBackground(png, undefined, { holes: true });
  return { cut: await removeKeySpill(cut.png, undefined, cut.key), p, centre: { x: left + block.w / 2, y: top + block.h / 2 } };
}

describe('removeGuideMarks', () => {
  it('clears the footprint guide painted around a subject and keeps the subject', async () => {
    const { cut, p, centre } = await paintedOnGuide('#5a3a2a');
    // The guide's left and right corners stick out past the block, so they survive the key cut.
    expect(await alphaAt(cut, Math.round(p.left.x), Math.round(p.left.y))).toBeGreaterThan(0);
    const { png, removed } = await removeGuideMarks(cut);
    expect(removed).toBeGreaterThan(0);
    expect(await alphaAt(png, Math.round(p.left.x), Math.round(p.left.y))).toBe(0);
    expect(await alphaAt(png, Math.round(p.right.x), Math.round(p.right.y))).toBe(0);
    expect(await alphaAt(png, Math.round(centre.x), Math.round(centre.y))).toBe(255);
  });

  it('leaves a picture with no guide exactly as it was', async () => {
    const square = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#40608a' } }).png().toBuffer();
    const png = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#ff00ff' } }).composite([{ input: square, left: 362, top: 362 }]).png().toBuffer();
    const cut = (await removeKeyBackground(png)).png;
    const out = await removeGuideMarks(cut);
    expect(out.removed).toBe(0);
    expect(out.png).toBe(cut);
  });

  it('keeps white parts that belong to the subject: thick or small and round', async () => {
    const blob = await sharp({ create: { width: 60, height: 60, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><circle cx="30" cy="30" r="28" fill="#f4f2ee"/></svg>') }])
      .png()
      .toBuffer();
    const stem = await sharp({ create: { width: 40, height: 300, channels: 3, background: '#3d5a2a' } }).png().toBuffer();
    const big = await sharp({ create: { width: 260, height: 260, channels: 3, background: '#f6f4f0' } }).png().toBuffer();
    const png = await sharp({ create: { width: 1024, height: 1024, channels: 3, background: '#ff00ff' } })
      .composite([{ input: stem, left: 300, top: 400 }, { input: blob, left: 290, top: 350 }, { input: big, left: 600, top: 380 }])
      .png()
      .toBuffer();
    const cut = (await removeKeyBackground(png)).png;
    expect((await removeGuideMarks(cut)).removed).toBe(0);
  });

  it('cleans real paintings that came back with the guide, and spares real white things', async () => {
    const root = join(import.meta.dirname, '../../..');
    const share = async (file: string) => {
      const cut = await removeKeyBackground(await readFile(join(root, file)), undefined, { holes: true });
      return (await removeGuideMarks(await removeKeySpill(cut.png, undefined, cut.key))).removed;
    };
    expect(await share('assets/buildings/raw/sanctum-arcanum-furniture-stool.png')).toBeGreaterThan(0.01);
    expect(await share('assets/anchors/raw/galleon-wheel.png')).toBeGreaterThan(0.01);
    for (const white of ['item-sea-cotton', 'spot-shore-cotton', 'spot-desert-cotton', 'item-ancient-bone', 'item-tonic']) {
      expect(await share(`assets/anchors/raw/${white}.png`), white).toBe(0);
    }
    // White marble and ice standing on their tiles, painted without the guide.
    for (const marble of ['frostpeak-eyrie-furniture-beacon-brazier', 'frostpeak-eyrie-furniture-wind-throne', 'frostpeak-eyrie-furniture-viaduct-arch']) {
      expect(await share(`assets/buildings/raw/${marble}.png`), marble).toBe(0);
    }
  }, 60_000);
});

describe('removeGuideMarksInFrame', () => {
  it('keeps the frame the guide gave, so the piece is sized to its tiles as before', async () => {
    const { cut } = await paintedOnGuide('#5a3a2a');
    const { info: framed } = await sharp(cut).trim({ threshold: 1 }).png().toBuffer({ resolveWithObject: true });
    const { png, removed } = await removeGuideMarksInFrame(cut);
    expect(removed).toBeGreaterThan(0);
    const out = await sharp(png).metadata();
    expect([out.width, out.height]).toEqual([framed.width, framed.height]);
  });
});

describe('the free style checks and the guide', () => {
  it('turn down a picture with the placement guide painted in', async () => {
    const { cut } = await paintedOnGuide('#5a3a2a');
    expect((await freeChecks(cut, true)).why).toMatch(/placement guide/);
    expect((await freeChecks((await removeGuideMarks(cut)).png, true)).pass).toBe(true);
  });
});
