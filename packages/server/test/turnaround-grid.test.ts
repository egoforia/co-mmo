import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { ImageRequest } from '../src/assets/provider.ts';
import {
  GRID_2X2_WAYS,
  checkProportionDrift,
  cut2x2Figures,
  findHorizontalGutter,
  findVerticalGutter,
} from '../src/assets/turnaround-grid.ts';
import { waysFromSheet, waysSheetPrompt } from '../src/assets/walk-video.ts';
import { WalkPainter } from '../src/walk-painter.ts';

const MAGENTA = '#FF00FF';

const magentaCanvas = (width: number, height: number, shapes: string) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
        `<rect width="100%" height="100%" fill="${MAGENTA}"/>${shapes}</svg>`,
    ),
  )
    .png()
    .toBuffer();

const transparentCanvas = (width: number, height: number, shapes: string) =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shapes}</svg>`,
    ),
  )
    .png()
    .toBuffer();

const make2x2Sheet = (
  size: number,
  rects: { x: number; y: number; w: number; h: number; fill: string }[],
  transparent = false,
) => {
  const shapes = rects
    .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${r.fill}"/>`)
    .join('');
  return transparent ? transparentCanvas(size, size, shapes) : magentaCanvas(size, size, shapes);
};

describe('2x2 turnaround grid', () => {
  it('builds a 1:1 2x2 prompt listing quadrants in reading order and guarding proportions', () => {
    const prompt = waysSheetPrompt('Bram', [{ item: 'hammer', side: 'right' }], {
      references: 1,
      layout: '2x2',
    });

    expect(prompt).toContain('2×2 grid on a 1:1 square canvas');
    expect(prompt).toContain('Top-Left (front-left)');
    expect(prompt).toContain('Top-Right (front-right)');
    expect(prompt).toContain('Bottom-Left (back-left)');
    expect(prompt).toContain('Bottom-Right (back-right)');
    expect(prompt).toContain('Preserve the exact body width-to-height proportions');
    expect(prompt).toContain('magenta (#FF00FF)');
    expect(prompt).toContain('1x4 single row');
    expect(prompt).toContain('squashed or narrowed body proportions');
    expect(GRID_2X2_WAYS).toEqual(['front-left', 'front-right', 'back-left', 'back-right']);
  });

  it('finds horizontal and vertical gutters even when shifted off-center', async () => {
    // Top row occupies y=40..219, bottom row occupies y=280..459 -> empty horizontal gutter is y=220..279 (mid ~250)
    // Left col occupies x=40..239, right col occupies x=300..459 -> empty vertical gutter is x=240..299 (mid ~270)
    const sheet = await make2x2Sheet(
      512,
      [
        { x: 40, y: 40, w: 200, h: 180, fill: '#3060c0' },
        { x: 300, y: 40, w: 160, h: 180, fill: '#3060c0' },
        { x: 40, y: 280, w: 200, h: 180, fill: '#3060c0' },
        { x: 300, y: 280, w: 160, h: 180, fill: '#3060c0' },
      ],
      true,
    );

    const hSplit = await findHorizontalGutter(sheet);
    const vSplit = await findVerticalGutter(sheet);

    expect(hSplit).toBeGreaterThan(220);
    expect(hSplit).toBeLessThan(279);
    expect(vSplit).toBeGreaterThan(240);
    expect(vSplit).toBeLessThan(299);
  });

  it('slices all four quadrants in TL, TR, BL, BR order and rejects empty quadrants', async () => {
    const sheet = await make2x2Sheet(
      512,
      [
        { x: 70, y: 50, w: 60, h: 140, fill: '#3060c0' }, // TL: front-left
        { x: 320, y: 50, w: 80, h: 140, fill: '#308040' }, // TR: front-right
        { x: 60, y: 310, w: 100, h: 140, fill: '#c06030' }, // BL: back-left
        { x: 310, y: 310, w: 120, h: 140, fill: '#d09020' }, // BR: back-right
      ],
      true,
    );

    const sliced = await cut2x2Figures(sheet);
    const widths = await Promise.all(sliced.map(async (buf) => (await sharp(buf).metadata()).width));
    expect(widths).toEqual([60, 80, 100, 120]);

    const missingQuadrant = await make2x2Sheet(
      512,
      [
        { x: 70, y: 50, w: 60, h: 140, fill: '#3060c0' },
        { x: 320, y: 50, w: 80, h: 140, fill: '#308040' },
        { x: 60, y: 310, w: 100, h: 140, fill: '#c06030' },
      ],
      true,
    );
    await expect(cut2x2Figures(missingQuadrant)).rejects.toThrow(/Bottom-Right \(back-right\) contains 0 figures/);
  });

  it('auto-detects 1:1 2x2 sheets in waysFromSheet with normalize both false and true', async () => {
    const sheet = await make2x2Sheet(600, [
      { x: 90, y: 60, w: 60, h: 160, fill: '#3060c0' }, // TL: front-left (60x160)
      { x: 390, y: 60, w: 80, h: 140, fill: '#308040' }, // TR: front-right (80x140)
      { x: 80, y: 350, w: 100, h: 180, fill: '#c06030' }, // BL: back-left (100x180)
      { x: 380, y: 350, w: 120, h: 150, fill: '#d09020' }, // BR: back-right (120x150)
    ]);

    // Auto-detected (600 / 600 = 1.0 < 1.35) with normalize: false
    const raw = await waysFromSheet(sheet);
    const rawWidths = await Promise.all(
      GRID_2X2_WAYS.map(async (w) => (await sharp(raw[w]).metadata()).width),
    );
    expect(rawWidths).toEqual([60, 80, 100, 120]);

    // Explicit layout with normalize: true
    const norm = await waysFromSheet(sheet, undefined, { layout: '2x2', normalize: true, padding: 12 });
    const normMetas = await Promise.all(GRID_2X2_WAYS.map((w) => sharp(norm[w]).metadata()));
    const firstW = normMetas[0]!.width;
    const firstH = normMetas[0]!.height;
    expect(normMetas.every((m) => m.width === firstW && m.height === firstH)).toBe(true);
    expect(firstW).toBeGreaterThan(24);
    expect(firstH).toBeGreaterThan(24);
  });

  it('checks proportion drift accurately for matching and squashed views', async () => {
    const refPng = await magentaCanvas(300, 300, '<rect x="66" y="50" width="168" height="200" fill="#3060c0"/>'); // 0.84
    const matchingView = await transparentCanvas(220, 220, '<rect x="28" y="10" width="164" height="200" fill="#3060c0"/>'); // 0.82
    const squashedView = await transparentCanvas(220, 220, '<rect x="64" y="10" width="92" height="200" fill="#3060c0"/>'); // 0.46

    const okResult = await checkProportionDrift(refPng, matchingView, 0.22);
    expect(okResult.ok).toBe(true);
    expect(okResult.referenceRatio).toBeCloseTo(0.84, 2);
    expect(okResult.viewRatio).toBeCloseTo(0.82, 2);
    expect(okResult.drift).toBeLessThan(0.05);

    const driftResult = await checkProportionDrift(refPng, squashedView, 0.22);
    expect(driftResult.ok).toBe(false);
    expect(driftResult.referenceRatio).toBeCloseTo(0.84, 2);
    expect(driftResult.viewRatio).toBeCloseTo(0.46, 2);
    expect(driftResult.drift).toBeGreaterThan(0.4);
  });

  it('uses 1:1 2x2 by default in WalkPainter and retries sheets with excessive proportion drift', async () => {
    const root = await mkdtemp(join(tmpdir(), 'walk-2x2-'));
    const anchorDir = join(root, 'anchors');
    const artDir = join(root, 'art');
    await mkdir(join(anchorDir, 'raw'), { recursive: true });

    const stoutRef = await magentaCanvas(300, 300, '<rect x="66" y="50" width="168" height="200" fill="#3060c0"/>'); // 0.84
    await writeFile(join(anchorDir, 'raw', 'bram.png'), stoutRef);

    const squashedSheet = await make2x2Sheet(600, [
      { x: 100, y: 60, w: 92, h: 200, fill: '#3060c0' }, // 0.46 (drifted!)
      { x: 400, y: 60, w: 92, h: 200, fill: '#3060c0' },
      { x: 100, y: 340, w: 92, h: 200, fill: '#3060c0' },
      { x: 400, y: 340, w: 92, h: 200, fill: '#3060c0' },
    ]);
    const matchingSheet = await make2x2Sheet(600, [
      { x: 66, y: 60, w: 164, h: 200, fill: '#3060c0' }, // 0.82 (matches!)
      { x: 366, y: 60, w: 164, h: 200, fill: '#3060c0' },
      { x: 66, y: 340, w: 164, h: 200, fill: '#3060c0' },
      { x: 366, y: 340, w: 164, h: 200, fill: '#3060c0' },
    ]);

    const requests: ImageRequest[] = [];
    let call = 0;
    const provider = {
      id: 'gemini',
      model: 'gemini-3.1-flash-image-preview',
      generate: async (req: ImageRequest) => {
        requests.push(req);
        call++;
        return { mimeType: 'image/png', data: call === 1 ? squashedSheet : matchingSheet };
      },
    };
    const recipes = {
      imageStep: async (title: string, _p: unknown, request: ImageRequest, usd: number) => ({
        title,
        kind: 'image' as const,
        provider: 'gemini',
        model: 'gemini-3.1-flash-image-preview',
        prompt: request.prompt,
        pictures: (request.references ?? []).map((ref, i) => ({
          name: request.labels?.[i] ?? `ref-${i}`,
          data: ref.data,
          mimeType: ref.mimeType,
        })),
        usd,
      }),
      record: async () => {},
      current: async () => undefined,
    };

    const painter = new WalkPainter({
      provider: () => provider,
      video: () => undefined,
      overBudget: () => false,
      spend: () => {},
      spendVideo: () => {},
      anchorDir,
      artDir,
      shipped: async () => ({}),
      recipes: recipes as never,
    });
    await painter.load();

    const walker = painter.anchorWalker('bram');
    const ok = await painter.paintWays(walker);
    expect(ok).toBe(true);
    expect(requests).toHaveLength(2);
    expect(requests[0]!.aspectRatio).toBe('1:1');
    expect(requests[0]!.prompt).toContain('2×2 grid on a 1:1 square canvas');

    // When a pose guide ref is passed, waysRequest falls back to 16:9 1x4.
    const guidePreview = await painter.previewWays(walker, undefined, [
      { data: stoutRef, label: 'bram reference' },
      { data: stoutRef, label: '4-way pose guide' },
    ]);
    expect(guidePreview.steps[0]!.prompt).toContain('four times side by side in one row');
  });
});
