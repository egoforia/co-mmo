import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import {
  CHARACTER_HEIGHT,
  ISO_WAYS,
  walkStandArt,
  type ArtManifest,
  type IsoWay,
} from '@co-mmo/shared';
import { fitCharacter } from '../assets/wish-art.ts';
import { ArtRequestError, type ArtStudioOptions } from './types.ts';

const STAND_BOX = { width: 128, height: 192 } as const;
const MIN_FIT_HEIGHT = 128;
const MAX_FIT_HEIGHT = 192;
const REVIEW_SCALE = 2;

const FRAME_BG = '#161922';
const BASE_CARD_BG = '#2c3240';
const VIEW_CARD_BG = '#232834';
const OUTER_PAD = 20;
const CARD_GAP = 16;
const CARD_PAD_X = 16;
const CARD_PAD_TOP = 16;
const CARD_PAD_BOTTOM = 16;

const SAFE_ID = /^[a-z0-9][a-z0-9_-]*$/i;

export interface FittedStand {
  png: Buffer;
  width: number;
  height: number;
}

export interface PublishedStandEntry {
  file: string;
  width: number;
  height: number;
}

/**
 * Measures the trimmed opaque height of a character's base sprite, clamped to
 * `[128, 192]`. Defaults to `CHARACTER_HEIGHT` (168px) when no base sprite is
 * provided or trimming fails.
 */
export async function detectCharacterFitHeight(baseSpritePng?: Buffer): Promise<number> {
  if (!baseSpritePng) return CHARACTER_HEIGHT;
  try {
    const trimmed = await sharp(baseSpritePng)
      .trim({ threshold: 1 })
      .toBuffer({ resolveWithObject: true });
    const h = trimmed.info.height;
    if (!Number.isFinite(h) || h <= 0) return CHARACTER_HEIGHT;
    return Math.max(MIN_FIT_HEIGHT, Math.min(MAX_FIT_HEIGHT, h));
  } catch {
    return CHARACTER_HEIGHT;
  }
}

/**
 * Fits all four `ISO_WAYS` standing views into a `{ width: 128, height: 192 }`
 * box (widening automatically for wide sprites) at the detected canonical height
 * tier and returns each fitted PNG alongside its exact `{ width, height }`.
 */
export async function fitStandingTurnaround(
  views: Record<IsoWay, Buffer>,
  baseSpritePng?: Buffer,
): Promise<{ stands: Record<IsoWay, FittedStand>; fitHeight: number }> {
  const fitHeight = await detectCharacterFitHeight(baseSpritePng);
  const stands = {} as Record<IsoWay, FittedStand>;
  for (const way of ISO_WAYS) {
    const png = await fitCharacter(views[way], STAND_BOX, fitHeight);
    const meta = await sharp(png).metadata();
    stands[way] = {
      png,
      width: meta.width ?? STAND_BOX.width,
      height: meta.height ?? STAND_BOX.height,
    };
  }
  return { stands, fitHeight };
}

async function upscaleNearest(png: Buffer, scale: number): Promise<{ data: Buffer; width: number; height: number }> {
  const meta = await sharp(png).metadata();
  const width = Math.max(1, (meta.width ?? STAND_BOX.width) * scale);
  const height = Math.max(1, (meta.height ?? STAND_BOX.height) * scale);
  const data = await sharp(png)
    .resize(width, height, { kernel: sharp.kernel.nearest })
    .png()
    .toBuffer();
  return { data, width, height };
}

/**
 * Renders a 2× nearest-neighbor dark-slate comparison strip:
 * `[Base Reference (if present) | front-left | front-right | back-left | back-right]`
 * aligned to a shared bottom foot baseline.
 */
export async function renderTurnaroundReviewStrip(options: {
  basePng?: Buffer;
  views: Record<IsoWay, Buffer>;
}): Promise<Buffer> {
  const { stands } = await fitStandingTurnaround(options.views, options.basePng);
  const cards: { data: Buffer; width: number; height: number; bg: string }[] = [];

  if (options.basePng) {
    const scaled = await upscaleNearest(options.basePng, REVIEW_SCALE);
    cards.push({ ...scaled, bg: BASE_CARD_BG });
  }
  for (const way of ISO_WAYS) {
    const scaled = await upscaleNearest(stands[way].png, REVIEW_SCALE);
    cards.push({ ...scaled, bg: VIEW_CARD_BG });
  }

  const maxContentHeight = Math.max(...cards.map((c) => c.height));
  const cardHeight = maxContentHeight + CARD_PAD_TOP + CARD_PAD_BOTTOM;
  const cardWidths = cards.map((c) => c.width + CARD_PAD_X * 2);
  const totalWidth =
    OUTER_PAD * 2 +
    cardWidths.reduce((sum, w) => sum + w, 0) +
    CARD_GAP * Math.max(0, cards.length - 1);
  const totalHeight = OUTER_PAD * 2 + cardHeight;

  const composites: OverlayOptions[] = [];
  let cursorX = OUTER_PAD;
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i]!;
    const cardWidth = cardWidths[i]!;
    const cardBg = await sharp({
      create: { width: cardWidth, height: cardHeight, channels: 4, background: card.bg },
    })
      .png()
      .toBuffer();
    composites.push({ input: cardBg, left: cursorX, top: OUTER_PAD });
    composites.push({
      input: card.data,
      left: cursorX + Math.floor((cardWidth - card.width) / 2),
      top: OUTER_PAD + CARD_PAD_TOP + (maxContentHeight - card.height),
    });
    cursorX += cardWidth + CARD_GAP;
  }

  return sharp({
    create: { width: totalWidth, height: totalHeight, channels: 4, background: FRAME_BG },
  })
    .composite(composites)
    .png()
    .toBuffer();
}

/**
 * Reads all four `<id>-<way>.png` standing views from `viewsDir`, throwing an
 * error that lists every missing `IsoWay`.
 */
export async function readStandingViews(
  id: string,
  viewsDir: string,
): Promise<Record<IsoWay, Buffer>> {
  assertSafeId(id);
  const views = {} as Record<IsoWay, Buffer>;
  const missing: IsoWay[] = [];
  for (const way of ISO_WAYS) {
    try {
      views[way] = await readFile(resolve(viewsDir, `${id}-${way}.png`));
    } catch {
      missing.push(way);
    }
  }
  if (missing.length > 0) {
    throw new Error(`Missing standing view(s) for "${id}": ${missing.join(', ')}`);
  }
  return views;
}

/** Reads `<clientArtDir>/<id>.png` if present, otherwise returns undefined. */
export async function readBaseSprite(id: string, clientArtDir: string): Promise<Buffer | undefined> {
  assertSafeId(id);
  return readFile(resolve(clientArtDir, `${id}.png`)).catch(() => undefined);
}

/**
 * Fits all four approved standing views for `id` from `viewsDir`, writes
 * `<id>-stand-<way>.png` into `clientArtDir`, and atomically updates
 * `manifestPath` with exact image dimensions.
 */
export async function publishStandingTurnaround(options: {
  id: string;
  viewsDir: string;
  clientArtDir: string;
  manifestPath: string;
}): Promise<{ id: string; fitHeight: number; published: Record<IsoWay, PublishedStandEntry> }> {
  const { id, viewsDir, clientArtDir, manifestPath } = options;
  assertSafeId(id);

  const views = await readStandingViews(id, viewsDir);
  const basePng = await readBaseSprite(id, clientArtDir);
  const { stands, fitHeight } = await fitStandingTurnaround(views, basePng);

  await mkdir(clientArtDir, { recursive: true });
  const published = {} as Record<IsoWay, PublishedStandEntry>;
  for (const way of ISO_WAYS) {
    const filename = `${id}-stand-${way}.png`;
    const file = `art/${filename}`;
    const target = resolve(clientArtDir, filename);
    const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(tmp, stands[way].png);
    await rename(tmp, target);
    published[way] = { file, width: stands[way].width, height: stands[way].height };
  }

  const rawManifest = await readFile(manifestPath, 'utf8').catch(() => '{}');
  const manifest = JSON.parse(rawManifest) as ArtManifest;
  for (const way of ISO_WAYS) {
    const info = published[way];
    manifest[walkStandArt(id, way)] = {
      file: info.file,
      kind: 'stand',
      width: info.width,
      height: info.height,
    };
  }
  const tmpManifest = `${manifestPath}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmpManifest, `${JSON.stringify(manifest, null, 2)}\n`);
  await rename(tmpManifest, manifestPath);

  return { id, fitHeight, published };
}

/** Renders a 2× dark-slate review strip for `walkerId` using ArtStudio directory options. */
export async function reviewStripFor(walkerId: string, options: Pick<ArtStudioOptions, 'artDir' | 'clientArtDir'>): Promise<Buffer> {
  const id = walkerId.trim();
  if (!id) throw new ArtRequestError('Name a walker to review.');
  try {
    const views = await readStandingViews(id, resolve(options.artDir, 'walks', 'views'));
    const basePng = options.clientArtDir ? await readBaseSprite(id, options.clientArtDir) : undefined;
    return await renderTurnaroundReviewStrip({ basePng, views });
  } catch (err) {
    throw new ArtRequestError((err as Error).message);
  }
}

/** Publishes all 4 standing views for `walkerId` using ArtStudio directory options. */
export async function publishStandsFor(
  walkerId: string,
  options: Pick<ArtStudioOptions, 'artDir' | 'clientArtDir' | 'manifestPath'>,
  onPublished?: () => void,
): Promise<{ id: string; fitHeight: number; published: Record<IsoWay, PublishedStandEntry> }> {
  const id = walkerId.trim();
  if (!id) throw new ArtRequestError('Name a walker to publish.');
  if (!options.clientArtDir || !options.manifestPath) {
    throw new ArtRequestError('Client art directory is not configured for publishing standing views.');
  }
  try {
    const result = await publishStandingTurnaround({
      id,
      viewsDir: resolve(options.artDir, 'walks', 'views'),
      clientArtDir: options.clientArtDir,
      manifestPath: options.manifestPath,
    });
    onPublished?.();
    return result;
  } catch (err) {
    throw new ArtRequestError((err as Error).message);
  }
}

function assertSafeId(id: string): void {
  if (!SAFE_ID.test(id)) {
    throw new Error(`Invalid walker id "${id}".`);
  }
}
