import sharp from 'sharp';
import type { IsoWay } from '@co-mmo/shared';
import { removeKeyBackground, removeKeySpill } from './postprocess.ts';
import { countFigures, cutFigures } from './walk-frames.ts';

/**
 * Reading order for a 1:1 square 2×2 character turnaround sheet:
 * Top-Left: front-left, Top-Right: front-right,
 * Bottom-Left: back-left, Bottom-Right: back-right.
 */
export const GRID_2X2_WAYS: readonly IsoWay[] = [
  'front-left',
  'front-right',
  'back-left',
  'back-right',
];

/** Layout geometry of a 4-way isometric character turnaround sheet. */
export type SheetLayout = '1x4' | '2x2';

/** Quadrant headings matching `GRID_2X2_WAYS` in reading order (TL, TR, BL, BR). */
export const GRID_2X2_QUADRANTS = [
  'Top-Left',
  'Top-Right',
  'Bottom-Left',
  'Bottom-Right',
] as const;

/** Result of comparing a generated turnaround view's width/height ratio against its character reference. */
export interface ProportionDriftResult {
  ok: boolean;
  referenceRatio: number;
  viewRatio: number;
  drift: number;
}

const OCCUPIED_ALPHA = 16;

interface RawRgba {
  data: Buffer;
  width: number;
  height: number;
}

async function toRawRgba(png: Buffer): Promise<RawRgba> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/**
 * Picks the index in `[minIdx..maxIdx]` with minimal occupied pixels,
 * preferring rows/columns inside an empty gutter (neither immediate neighbour occupied)
 * and closest to `mid`.
 */
function pickBestGutterLine(counts: Int32Array, minIdx: number, maxIdx: number, mid: number): number {
  let bestIdx = Math.round(mid);
  let bestCount = Infinity;
  let bestEdgePenalty = Infinity;
  let bestDist = Infinity;

  for (let idx = minIdx; idx <= maxIdx; idx++) {
    const count = counts[idx]!;
    const prev = idx > 0 ? counts[idx - 1]! : 0;
    const next = idx + 1 < counts.length ? counts[idx + 1]! : 0;
    const edgePenalty = count === 0 && (prev > 0 || next > 0) ? 1 : 0;
    const dist = Math.abs(idx - mid);

    const better =
      count < bestCount ||
      (count === bestCount && edgePenalty < bestEdgePenalty) ||
      (count === bestCount && edgePenalty === bestEdgePenalty && dist < bestDist);

    if (better) {
      bestIdx = idx;
      bestCount = count;
      bestEdgePenalty = edgePenalty;
      bestDist = dist;
    }
  }

  if (bestCount > 0) {
    throw new Error(`No empty gutter between ${minIdx} and ${maxIdx}; the split would cut a figure.`);
  }

  return bestIdx;
}

/**
 * Scans alpha (`a > 16`) occupancy across `[minFrac..maxFrac]` of the sheet height
 * and returns the horizontal split row closest to the midpoint with minimal occupied pixels.
 */
export async function findHorizontalGutter(
  cleanPng: Buffer,
  minFrac = 0.38,
  maxFrac = 0.62,
): Promise<number> {
  const { data, width, height } = await toRawRgba(cleanPng);
  if (height < 2) return 0;

  const minRow = Math.max(1, Math.min(height - 1, Math.floor(height * minFrac)));
  const maxRow = Math.max(minRow, Math.min(height - 1, Math.ceil(height * maxFrac)));
  const mid = ((minFrac + maxFrac) / 2) * height;

  const rowCounts = new Int32Array(height);
  for (let y = Math.max(0, minRow - 1); y <= Math.min(height - 1, maxRow + 1); y++) {
    let occupied = 0;
    const rowOffset = y * width;
    for (let x = 0; x < width; x++) {
      if (data[(rowOffset + x) * 4 + 3]! > OCCUPIED_ALPHA) occupied++;
    }
    rowCounts[y] = occupied;
  }

  return pickBestGutterLine(rowCounts, minRow, maxRow, mid);
}

/**
 * Scans alpha (`a > 16`) occupancy across `[minFrac..maxFrac]` of the sheet width
 * and returns the vertical split column closest to the midpoint with minimal occupied pixels.
 */
export async function findVerticalGutter(
  cleanPng: Buffer,
  minFrac = 0.38,
  maxFrac = 0.62,
): Promise<number> {
  const { data, width, height } = await toRawRgba(cleanPng);
  if (width < 2) return 0;

  const minCol = Math.max(1, Math.min(width - 1, Math.floor(width * minFrac)));
  const maxCol = Math.max(minCol, Math.min(width - 1, Math.ceil(width * maxFrac)));
  const mid = ((minFrac + maxFrac) / 2) * width;

  const colCounts = new Int32Array(width);
  const startCol = Math.max(0, minCol - 1);
  const endCol = Math.min(width - 1, maxCol + 1);
  for (let y = 0; y < height; y++) {
    const rowOffset = y * width;
    for (let x = startCol; x <= endCol; x++) {
      if (data[(rowOffset + x) * 4 + 3]! > OCCUPIED_ALPHA) colCounts[x]!++;
    }
  }

  return pickBestGutterLine(colCounts, minCol, maxCol, mid);
}

/**
 * Splits a despilled transparent 2×2 turnaround sheet along its horizontal gutter into
 * top/bottom halves, splits each half along its vertical gutter into quadrants (TL, TR, BL, BR),
 * and extracts the single trimmed character figure from each quadrant.
 */
export async function cut2x2Figures(cleanPng: Buffer): Promise<Buffer[]> {
  const { width = 0, height = 0 } = await sharp(cleanPng).metadata();
  if (width < 4 || height < 4) {
    throw new Error(`The 2x2 sheet is too small to split (${width}x${height}).`);
  }

  const hSplit = await findHorizontalGutter(cleanPng);
  const topH = hSplit;
  const bottomH = height - hSplit;

  const [topHalf, bottomHalf] = await Promise.all([
    sharp(cleanPng).extract({ left: 0, top: 0, width, height: topH }).png().toBuffer(),
    sharp(cleanPng).extract({ left: 0, top: hSplit, width, height: bottomH }).png().toBuffer(),
  ]);

  const [topVSplit, bottomVSplit] = await Promise.all([
    findVerticalGutter(topHalf),
    findVerticalGutter(bottomHalf),
  ]);

  const quadrants = await Promise.all([
    sharp(topHalf).extract({ left: 0, top: 0, width: topVSplit, height: topH }).png().toBuffer(),
    sharp(topHalf).extract({ left: topVSplit, top: 0, width: width - topVSplit, height: topH }).png().toBuffer(),
    sharp(bottomHalf).extract({ left: 0, top: 0, width: bottomVSplit, height: bottomH }).png().toBuffer(),
    sharp(bottomHalf).extract({ left: bottomVSplit, top: 0, width: width - bottomVSplit, height: bottomH }).png().toBuffer(),
  ]);

  return Promise.all(
    quadrants.map(async (quadrantPng, idx) => {
      const label = `${GRID_2X2_QUADRANTS[idx]} (${GRID_2X2_WAYS[idx]})`;
      const count = await countFigures(quadrantPng, { dropEdgeBits: false });
      if (count === 0) {
        throw new Error(`Quadrant ${label} contains 0 figures.`);
      }
      if (count > 1) {
        throw new Error(`Quadrant ${label} contains ${count} figures instead of 1.`);
      }
      const cut = await cutFigures(quadrantPng, { count: 1, dropEdgeBits: false }).catch(() => []);
      if (!cut.length || !cut[0]) {
        throw new Error(`Quadrant ${label} contains 0 figures.`);
      }
      return cut[0].png;
    }),
  );
}

/** Computes the bounding-box W/H ratio of pixels with `alpha > OCCUPIED_ALPHA` without re-keying. */
function measureOpaqueBoundsRatio(raw: RawRgba): number {
  let minX = raw.width;
  let minY = raw.height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < raw.height; y++) {
    const rowOffset = y * raw.width;
    for (let x = 0; x < raw.width; x++) {
      if (raw.data[(rowOffset + x) * 4 + 3]! > OCCUPIED_ALPHA) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return raw.width / Math.max(1, raw.height);
  }
  return (maxX - minX + 1) / Math.max(1, maxY - minY + 1);
}

/** Measures the opaque bounding-box W/H ratio of a character reference, keying out an opaque backdrop first. */
async function measureReferenceRatio(referencePng: Buffer): Promise<number> {
  let raw = await toRawRgba(referencePng);
  let borderTotal = 0;
  let borderTransparent = 0;

  for (let x = 0; x < raw.width; x++) {
    borderTotal += 2;
    if (raw.data[x * 4 + 3]! <= OCCUPIED_ALPHA) borderTransparent++;
    if (raw.data[((raw.height - 1) * raw.width + x) * 4 + 3]! <= OCCUPIED_ALPHA) borderTransparent++;
  }
  for (let y = 1; y < raw.height - 1; y++) {
    borderTotal += 2;
    if (raw.data[y * raw.width * 4 + 3]! <= OCCUPIED_ALPHA) borderTransparent++;
    if (raw.data[(y * raw.width + raw.width - 1) * 4 + 3]! <= OCCUPIED_ALPHA) borderTransparent++;
  }

  // Solid or magenta-backed references have opaque borders; key out the backdrop before measuring.
  if (borderTotal > 0 && borderTransparent < borderTotal * 0.5) {
    const { png, key } = await removeKeyBackground(await sharp(referencePng).png().toBuffer(), undefined, { holes: false });
    const clean = await removeKeySpill(png, undefined, key);
    raw = await toRawRgba(clean);
  }

  return measureOpaqueBoundsRatio(raw);
}

/**
 * Compares the trimmed bounding-box aspect ratio (W/H) of a sliced `front-left` view
 * against the character's reference image to catch horizontal squashing.
 */
export async function checkProportionDrift(
  referencePng: Buffer,
  frontLeftPng: Buffer,
  maxDrift = 0.15,
): Promise<ProportionDriftResult> {
  const [referenceRatio, viewRatio] = await Promise.all([
    measureReferenceRatio(referencePng),
    toRawRgba(frontLeftPng).then(measureOpaqueBoundsRatio),
  ]);
  const drift = referenceRatio > 0 ? Math.abs(viewRatio / referenceRatio - 1) : 0;
  return {
    ok: drift <= maxDrift,
    referenceRatio,
    viewRatio,
    drift,
  };
}

/**
 * Scales cut turnaround figures proportionally to a shared target height
 * and composites them onto identical canvas frames anchored to the same baseline.
 */
export async function normalizeSheetFigures(
  figurePngs: Buffer[],
  options: { padding?: number; bodyHeight?: number } = {},
): Promise<Buffer[]> {
  const pad = options.padding ?? 24;
  const dims = await Promise.all(figurePngs.map(async (buf) => {
    const m = await sharp(buf).metadata();
    return { png: buf, rawW: m.width ?? 1, rawH: m.height ?? 1 };
  }));
  const targetH = options.bodyHeight ?? Math.round(dims.reduce((a, d) => a + d.rawH, 0) / dims.length);
  const scaled = await Promise.all(dims.map(async (d) => {
    const newW = Math.max(1, Math.round(d.rawW * (targetH / d.rawH)));
    return { png: await sharp(d.png).resize(newW, targetH).png().toBuffer(), w: newW };
  }));
  const canvasW = Math.max(...scaled.map((s) => s.w)) + 2 * pad;
  const canvasH = targetH + 2 * pad;
  return Promise.all(scaled.map(async (s) =>
    sharp({ create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: s.png, left: Math.round((canvasW - s.w) / 2), top: pad }])
      .png()
      .toBuffer()));
}
