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
import { TURNTABLE_WAYS, waysFromSheet, waysSheetPrompt } from '../src/assets/walk-video.ts';
import { WalkPainter } from '../src/walk-painter.ts';
import { buildWaysRequest, sliceCheckedWaysSheet } from '../src/walk-painter/ways.ts';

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

/** Draws a directional silhouette strictly within the exact outer box `(x, y, w, h)` so mirrored left/right pairs pass direction verification without changing width/height ratios. */
const directionalBoxSvg = (
  x: number,
  y: number,
  w: number,
  h: number,
  facing: 'left' | 'right',
  fill: string,
) => {
  const noseW = Math.max(12, Math.round(w * 0.25));
  const bodyW = w - noseW;
  const noseH = Math.max(20, Math.round(h * 0.22));
  const noseY = y + Math.round(h * 0.14);
  const bodyX = facing === 'left' ? x + noseW : x;
  const noseX = facing === 'left' ? x : x + bodyW;
  const eyeX = facing === 'left' ? bodyX + Math.round(bodyW * 0.15) : bodyX + Math.round(bodyW * 0.65);
  return (
    `<rect x="${bodyX}" y="${y}" width="${bodyW}" height="${h}" fill="${fill}"/>` +
    `<rect x="${noseX}" y="${noseY}" width="${noseW}" height="${noseH}" fill="#d83030"/>` +
    `<rect x="${eyeX}" y="${y + Math.round(h * 0.18)}" width="${Math.max(6, Math.round(bodyW * 0.2))}" height="${Math.max(8, Math.round(h * 0.1))}" fill="#f5e6c8"/>`
  );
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

    const squashedSheet = await magentaCanvas(
      600,
      600,
      [
        directionalBoxSvg(100, 60, 92, 200, 'left', '#3060c0'), // 0.46 (drifted!)
        directionalBoxSvg(400, 60, 92, 200, 'right', '#3060c0'),
        directionalBoxSvg(100, 340, 92, 200, 'left', '#24489c'),
        directionalBoxSvg(400, 340, 92, 200, 'right', '#24489c'),
      ].join(''),
    );
    const matchingSheet = await magentaCanvas(
      600,
      600,
      [
        directionalBoxSvg(66, 60, 164, 200, 'left', '#3060c0'), // 0.82 (matches!)
        directionalBoxSvg(366, 60, 164, 200, 'right', '#3060c0'),
        directionalBoxSvg(66, 340, 164, 200, 'left', '#24489c'),
        directionalBoxSvg(366, 340, 164, 200, 'right', '#24489c'),
      ].join(''),
    );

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

  it('throws when no empty gutter exists in the split band', async () => {
    const crossing = await make2x2Sheet(
      512,
      [{ x: 200, y: 40, w: 120, h: 430, fill: '#3060c0' }],
      true,
    );
    await expect(findHorizontalGutter(crossing)).rejects.toThrow(/No empty gutter between/);
    await expect(cut2x2Figures(crossing)).rejects.toThrow(/No empty gutter between/);
  });

  it('throws when a quadrant contains more than 1 significant figure', async () => {
    const fiveFigures = await make2x2Sheet(
      512,
      [
        { x: 40, y: 50, w: 60, h: 140, fill: '#3060c0' }, // TL fig 1
        { x: 130, y: 50, w: 60, h: 140, fill: '#3060c0' }, // TL fig 2
        { x: 320, y: 50, w: 80, h: 140, fill: '#308040' }, // TR
        { x: 60, y: 310, w: 100, h: 140, fill: '#c06030' }, // BL
        { x: 310, y: 310, w: 120, h: 140, fill: '#d09020' }, // BR
      ],
      true,
    );
    await expect(cut2x2Figures(fiveFigures)).rejects.toThrow(
      /Top-Left \(front-left\) contains 2 figures instead of 1/,
    );
  });

  it('measures tightly cropped cutouts without re-keying opaque border pixels as backdrop', async () => {
    const refPng = await magentaCanvas(300, 300, '<rect x="100" y="50" width="100" height="200" fill="#3060c0"/>'); // 0.50
    // Tightly cropped cutout: outer blue fills the border, inner white inset is part of the figure.
    const croppedCutout = await transparentCanvas(
      100,
      200,
      '<rect x="0" y="0" width="100" height="200" fill="#3060c0"/><rect x="30" y="60" width="40" height="80" fill="#f0f0f0"/>',
    );
    const result = await checkProportionDrift(refPng, croppedCutout, 0.05);
    expect(result.ok).toBe(true);
    expect(result.referenceRatio).toBeCloseTo(0.5, 2);
    expect(result.viewRatio).toBeCloseTo(0.5, 2);
    expect(result.drift).toBeCloseTo(0, 2);
  });

  it('preserves an explicit TURNTABLE_WAYS order even on a 2x2 sheet', async () => {
    const sheet = await make2x2Sheet(600, [
      { x: 90, y: 60, w: 60, h: 160, fill: '#3060c0' }, // TL (idx 0)
      { x: 390, y: 60, w: 80, h: 140, fill: '#308040' }, // TR (idx 1)
      { x: 80, y: 350, w: 100, h: 180, fill: '#c06030' }, // BL (idx 2 -> back-right in TURNTABLE_WAYS)
      { x: 380, y: 350, w: 120, h: 150, fill: '#d09020' }, // BR (idx 3 -> back-left in TURNTABLE_WAYS)
    ]);

    const ways = await waysFromSheet(sheet, TURNTABLE_WAYS);
    const widths = await Promise.all(
      TURNTABLE_WAYS.map(async (w) => (await sharp(ways[w]).metadata()).width),
    );
    expect(widths).toEqual([60, 80, 100, 120]);
    expect((await sharp(ways['back-right']).metadata()).width).toBe(100);
    expect((await sharp(ways['back-left']).metadata()).width).toBe(120);
  });

  it('validates proportion drift against the non-guide customRef sent in paintWays', async () => {
    const root = await mkdtemp(join(tmpdir(), 'walk-custom-ref-'));
    const anchorDir = join(root, 'anchors');
    const artDir = join(root, 'art');
    await mkdir(join(anchorDir, 'raw'), { recursive: true });

    // walker.reference() is wide (0.84), while the customRef actually sent is narrow (0.46).
    const wideAnchor = await magentaCanvas(300, 300, '<rect x="66" y="50" width="168" height="200" fill="#3060c0"/>');
    const narrowCustom = await magentaCanvas(300, 300, '<rect x="104" y="50" width="92" height="200" fill="#3060c0"/>');
    await writeFile(join(anchorDir, 'raw', 'bram.png'), wideAnchor);

    const narrowRowSheet = await magentaCanvas(
      1200,
      300,
      [
        directionalBoxSvg(60, 50, 92, 200, 'left', '#3060c0'),
        directionalBoxSvg(360, 50, 92, 200, 'right', '#3060c0'),
        directionalBoxSvg(660, 50, 92, 200, 'right', '#24489c'),
        directionalBoxSvg(960, 50, 92, 200, 'left', '#24489c'),
      ].join(''),
    );

    const provider = {
      id: 'gemini',
      model: 'gemini-3.1-flash-image-preview',
      generate: async () => ({ mimeType: 'image/png', data: narrowRowSheet }),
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
    // Put guide and palette ref BEFORE the character ref so we verify role: 'character' is picked.
    const ok = await painter.paintWays(walker, undefined, undefined, [
      { data: wideAnchor, label: '4-way pose guide', role: 'guide' },
      { data: wideAnchor, label: 'palette approved picture, on magenta', role: 'other' },
      { data: narrowCustom, label: 'custom character ref', role: 'character' },
    ]);
    expect(ok).toBe(true);
  });

  it('prefers 2x2 over negative one-row wording in full-prompt overrides', async () => {
    const ref = await magentaCanvas(300, 300, '<rect x="104" y="50" width="92" height="200" fill="#3060c0"/>');
    const gridPrompt = 'Stylised low-poly painted 3D game character. Arrange in a 2×2 grid; do not arrange in one row.';
    const req = buildWaysRequest(
      { name: 'Bram', gear: [] },
      [{ mimeType: 'image/png', data: ref }],
      ['Bram reference'],
      gridPrompt,
      ['character'],
    );
    expect(req.aspectRatio).toBe('1:1');
    expect(req.prompt).toBe(gridPrompt);
  });

  it('keeps full-prompt row override consistent between request aspectRatio and 1x4 extraction', async () => {
    const ref = await magentaCanvas(300, 300, '<rect x="104" y="50" width="92" height="200" fill="#3060c0"/>');
    const rowPrompt = 'Stylised low-poly painted 3D game character. Show the character four times side by side in one row on #FF00FF.';
    const req = buildWaysRequest(
      { name: 'Bram', gear: [] },
      [{ mimeType: 'image/png', data: ref }],
      ['Bram reference'],
      rowPrompt,
    );
    expect(req.aspectRatio).toBe('16:9');
    expect(req.prompt).toBe(rowPrompt);

    const rowSheet = await magentaCanvas(
      1200,
      300,
      [
        directionalBoxSvg(60, 50, 92, 200, 'left', '#3060c0'),
        directionalBoxSvg(360, 50, 92, 200, 'right', '#3060c0'),
        directionalBoxSvg(660, 50, 92, 200, 'right', '#24489c'),
        directionalBoxSvg(960, 50, 92, 200, 'left', '#24489c'),
      ].join(''),
    );
    const checked = await sliceCheckedWaysSheet('bram', rowSheet, ref, req.aspectRatio === '16:9' ? '1x4' : '2x2');
    expect('ways' in checked).toBe(true);
  });
});
