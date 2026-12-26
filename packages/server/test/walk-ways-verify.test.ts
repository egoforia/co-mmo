import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { ISO_WAYS, type IsoWay } from '@co-mmo/shared';
import type { ArtJob, ArtJobHandle } from '../src/art-jobs.ts';
import { RecipeBook } from '../src/art-recipes.ts';
import type { ImageProvider } from '../src/assets/provider.ts';
import { WalkPainter } from '../src/walk-painter.ts';
import {
  extractAndVerifyWays,
  TURNAROUND_BODY_HEIGHT,
  TURNAROUND_PADDING,
  TurnaroundDirectionError,
} from '../src/walk-painter/verify-ways.ts';

const MAGENTA = { r: 255, g: 0, b: 255 };

/**
 * Builds an asymmetric nose-pointing / L-booted silhouette sprite on a magenta tile
 * using pure sharp composites (zero external API calls).
 * When `facing === 'left'`, the nose beak and extended boot toe point left;
 * when `facing === 'right'`, it is horizontally flipped to point right.
 */
async function directionalSprite(opts: {
  facing: 'left' | 'right';
  bodyHeight?: number;
  footY?: number;
  tileWidth?: number;
  tileHeight?: number;
  coat?: { r: number; g: number; b: number };
}): Promise<Buffer> {
  const tileWidth = opts.tileWidth ?? 300;
  const tileHeight = opts.tileHeight ?? 360;
  const bodyHeight = opts.bodyHeight ?? 200;
  const footY = opts.footY ?? 320;
  const coat = opts.coat ?? { r: 48, g: 96, b: 192 };

  const topY = footY - bodyHeight;
  const headH = Math.round(bodyHeight * 0.25);
  const torsoH = Math.round(bodyHeight * 0.5);
  const legH = bodyHeight - headH - torsoH;

  const head = await sharp({ create: { width: 38, height: headH, channels: 3, background: { r: 224, g: 176, b: 144 } } }).png().toBuffer();
  const nose = await sharp({ create: { width: 34, height: Math.max(12, Math.round(headH * 0.45)), channels: 3, background: { r: 216, g: 48, b: 48 } } }).png().toBuffer();
  const torso = await sharp({ create: { width: 46, height: torsoH, channels: 3, background: coat } }).png().toBuffer();
  const cape = await sharp({ create: { width: 28, height: Math.round(torsoH * 0.8), channels: 3, background: { r: 220, g: 180, b: 40 } } }).png().toBuffer();
  const leg = await sharp({ create: { width: 26, height: legH, channels: 3, background: { r: 96, g: 64, b: 32 } } }).png().toBuffer();
  const bootToe = await sharp({ create: { width: 24, height: Math.max(10, Math.round(legH * 0.35)), channels: 3, background: { r: 96, g: 64, b: 32 } } }).png().toBuffer();

  // Base sprite points LEFT: red nose/visor protrudes to the left, golden cape trails on the right, boot toe points left.
  const centerX = Math.round(tileWidth / 2);
  const leftFacing = await sharp({ create: { width: tileWidth, height: tileHeight, channels: 3, background: MAGENTA } })
    .composite([
      { input: head, left: centerX - 19, top: topY },
      { input: nose, left: centerX - 19 - 34, top: topY + Math.round(headH * 0.25) },
      { input: torso, left: centerX - 23, top: topY + headH },
      { input: cape, left: centerX + 23, top: topY + headH + 6 },
      { input: leg, left: centerX - 13, top: topY + headH + torsoH },
      { input: bootToe, left: centerX - 13 - 24, top: footY - Math.max(10, Math.round(legH * 0.35)) },
    ])
    .png()
    .toBuffer();

  return opts.facing === 'left' ? leftFacing : sharp(leftFacing).flop().png().toBuffer();
}

/** Joins 4 single-column magenta tiles left-to-right into one 4-way turnaround sheet (turntable order: FL, FR, BR, BL). */
async function buildSheet(columns: [Buffer, Buffer, Buffer, Buffer]): Promise<Buffer> {
  const metas = await Promise.all(columns.map((c) => sharp(c).metadata()));
  const colWidths = metas.map((m) => m.width ?? 300);
  const height = Math.max(...metas.map((m) => m.height ?? 360));
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);

  let x = 0;
  const composites = columns.map((input, i) => {
    const left = x;
    x += colWidths[i]!;
    return { input, left, top: 0 };
  });

  return sharp({ create: { width: totalWidth, height, channels: 3, background: MAGENTA } })
    .composite(composites)
    .png()
    .toBuffer();
}

/** Joins 4 single-column magenta tiles into a 2x2 grid (reading order: TL=FL, TR=FR, BL=BL, BR=BR). */
async function build2x2Sheet(quadrants: [Buffer, Buffer, Buffer, Buffer]): Promise<Buffer> {
  const metas = await Promise.all(quadrants.map((c) => sharp(c).metadata()));
  const colW = Math.max(...metas.map((m) => m.width ?? 300));
  const rowH = Math.max(...metas.map((m) => m.height ?? 360));
  const size = Math.max(colW * 2, rowH * 2);
  const half = Math.floor(size / 2);
  const positions = [
    { left: 0, top: 0 },
    { left: half, top: 0 },
    { left: 0, top: half },
    { left: half, top: half },
  ];
  const composites = quadrants.map((input, i) => ({
    input,
    left: positions[i]!.left + Math.floor((half - (metas[i]!.width ?? 300)) / 2),
    top: positions[i]!.top + Math.floor((half - (metas[i]!.height ?? 360)) / 2),
  }));
  return sharp({ create: { width: size, height: size, channels: 3, background: MAGENTA } })
    .composite(composites)
    .png()
    .toBuffer();
}

/** Finds the top and bottom opaque pixel row (alpha > 0) of a transparent PNG. */
async function opaqueVerticalBounds(png: Buffer): Promise<{ width: number; height: number; top: number; bottom: number }> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let top = info.height;
  let bottom = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3]! > 0) {
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  return { width: info.width, height: info.height, top, bottom };
}

function createJobRecorder(): {
  handle: ArtJobHandle;
  events: { started: number; doneUsd?: number; failedReason?: string; skippedReason?: string };
} {
  const events: { started: number; doneUsd?: number; failedReason?: string; skippedReason?: string } = { started: 0 };
  const job: ArtJob = {
    id: 'job-ways-1',
    asset: 'zephyr-falcon-ways',
    label: 'Zephyr Falcon 4-way turnaround',
    media: 'picture',
    source: 'gods-view',
    status: 'queued',
    estimateUsd: 0.08,
    queuedAt: Date.now(),
  };
  const handle: ArtJobHandle = {
    job,
    start: () => {
      events.started++;
      job.status = 'painting';
    },
    wait: () => {
      job.status = 'waiting';
    },
    done: (usd) => {
      events.doneUsd = usd;
      job.usd = usd;
      job.status = 'done';
    },
    fail: (reason) => {
      events.failedReason = reason;
      job.reason = reason;
      job.status = 'failed';
    },
    skip: (reason) => {
      events.skippedReason = reason;
      job.reason = reason;
      job.status = 'skipped';
    },
  };
  return { handle, events };
}

describe('extractAndVerifyWays & WalkPainter.paintWays', () => {
  it('normalizes uneven-height figures onto an identical canvas size and shared foot baseline', async () => {
    const fl = await directionalSprite({ facing: 'left', bodyHeight: 160, footY: 290 });
    const fr = await directionalSprite({ facing: 'right', bodyHeight: 210, footY: 335 });
    const br = await directionalSprite({ facing: 'right', bodyHeight: 185, footY: 310, coat: { r: 36, g: 72, b: 156 } });
    const bl = await directionalSprite({ facing: 'left', bodyHeight: 230, footY: 345, coat: { r: 36, g: 72, b: 156 } });

    const sheet = await buildSheet([fl, fr, br, bl]);
    const ways = await extractAndVerifyWays(sheet);

    const bounds = await Promise.all(ISO_WAYS.map((way) => opaqueVerticalBounds(ways[way])));
    const expectedCanvasHeight = TURNAROUND_BODY_HEIGHT + 2 * TURNAROUND_PADDING;
    const expectedFootY = TURNAROUND_PADDING + TURNAROUND_BODY_HEIGHT - 1;

    const firstWidth = bounds[0]!.width;
    for (const b of bounds) {
      expect(b.width).toBe(firstWidth);
      expect(b.height).toBe(expectedCanvasHeight);
      expect(b.top).toBe(TURNAROUND_PADDING);
      expect(b.bottom).toBe(expectedFootY);
    }
  });

  it('rejects sheets where front-right duplicates front-left or back-left duplicates back-right', async () => {
    const fl = await directionalSprite({ facing: 'left' });
    const fr = await directionalSprite({ facing: 'right' });
    const br = await directionalSprite({ facing: 'right', coat: { r: 36, g: 72, b: 156 } });
    const bl = await directionalSprite({ facing: 'left', coat: { r: 36, g: 72, b: 156 } });

    // Bad front pair: front-right faces left (duplicating front-left)
    const dupFrontSheet = await buildSheet([fl, fl, br, bl]);
    let frontErr: unknown;
    try {
      await extractAndVerifyWays(dupFrontSheet);
    } catch (err) {
      frontErr = err;
    }
    expect(frontErr).toBeInstanceOf(TurnaroundDirectionError);
    const typedFrontErr = frontErr as TurnaroundDirectionError;
    expect(typedFrontErr.failedPairs).toEqual(['front-left vs front-right']);
    expect(typedFrontErr.message).toContain('front-left vs front-right faced the same direction');
    expect(typedFrontErr.message).toContain('frontDiffFlop=');
    expect(typedFrontErr.diagnostics.frontsOpposite).toBe(false);
    expect(typedFrontErr.diagnostics.backsOpposite).toBe(true);
    expect(typedFrontErr.diagnostics.frontDiffFlop).toBeGreaterThan(typedFrontErr.diagnostics.frontDiffSame);

    // Bad back pair: back-left faces right (duplicating back-right)
    const dupBackSheet = await buildSheet([fl, fr, br, br]);
    let backErr: unknown;
    try {
      await extractAndVerifyWays(dupBackSheet);
    } catch (err) {
      backErr = err;
    }
    expect(backErr).toBeInstanceOf(TurnaroundDirectionError);
    const typedBackErr = backErr as TurnaroundDirectionError;
    expect(typedBackErr.failedPairs).toEqual(['back-left vs back-right']);
    expect(typedBackErr.message).toContain('back-left vs back-right faced the same direction');
    expect(typedBackErr.message).toContain('backDiffFlop=');
    expect(typedBackErr.diagnostics.frontsOpposite).toBe(true);
    expect(typedBackErr.diagnostics.backsOpposite).toBe(false);
  });

  it('retries in WalkPainter.paintWays when attempt 1 has duplicate front-right facing and succeeds on attempt 2', async () => {
    const root = await mkdtemp(join(tmpdir(), 'ways-retry-'));
    const anchorDir = join(root, 'anchors');
    const artDir = join(root, 'art');
    await mkdir(join(anchorDir, 'raw'), { recursive: true });

    const fl = await directionalSprite({ facing: 'left', bodyHeight: 175, footY: 300 });
    const fr = await directionalSprite({ facing: 'right', bodyHeight: 215, footY: 335 });
    const br = await directionalSprite({ facing: 'right', bodyHeight: 190, footY: 315, coat: { r: 36, g: 72, b: 156 } });
    const bl = await directionalSprite({ facing: 'left', bodyHeight: 205, footY: 325, coat: { r: 36, g: 72, b: 156 } });
    await writeFile(join(anchorDir, 'raw', 'zephyr-falcon.png'), fl);

    const badSheet = await build2x2Sheet([fl, fl, bl, br]);
    const goodSheet = await build2x2Sheet([fl, fr, bl, br]);

    let calls = 0;
    const spent: number[] = [];
    const paintedIds: string[][] = [];
    const provider: ImageProvider = {
      id: 'gemini',
      model: 'gemini-3.1-flash-image',
      generate: async () => {
        calls++;
        return { mimeType: 'image/png', data: calls === 1 ? badSheet : goodSheet };
      },
    };

    const painter = new WalkPainter({
      provider: () => provider,
      video: () => undefined,
      overBudget: () => false,
      spend: (usd) => spent.push(usd),
      spendVideo: () => {},
      anchorDir,
      artDir,
      shipped: async () => ({}),
      onPainted: (ids) => paintedIds.push(ids),
      recipes: new RecipeBook(artDir),
    });
    await painter.load();

    const walker = painter.anchorWalker('zephyr-falcon');
    const preview = await painter.previewWays(walker);
    expect(preview.notes?.join(' ')).toMatch(/normalized to a uniform body height/i);
    expect(preview.notes?.join(' ')).toMatch(/opposite-diagonal direction verification/i);

    const { handle, events } = createJobRecorder();
    const ok = await painter.paintWays(walker, handle);
    expect(ok).toBe(true);
    expect(calls).toBe(2);
    expect(spent).toHaveLength(2);
    expect(events.started).toBe(1);
    expect(events.failedReason).toBeUndefined();
    expect(events.doneUsd).toBeCloseTo(spent[0]! + spent[1]!);
    expect(paintedIds).toHaveLength(4);

    // Verify all 4 saved views on disk are normalized to the shared canvas & foot baseline
    const savedBounds = await Promise.all(
      (['front-left', 'front-right', 'back-right', 'back-left'] as IsoWay[]).map(async (way) => {
        const png = await readFile(join(artDir, 'walks', 'views', `zephyr-falcon-${way}.png`));
        return opaqueVerticalBounds(png);
      }),
    );
    const w0 = savedBounds[0]!.width;
    for (const b of savedBounds) {
      expect(b.width).toBe(w0);
      expect(b.height).toBe(TURNAROUND_BODY_HEIGHT + 2 * TURNAROUND_PADDING);
      expect(b.top).toBe(TURNAROUND_PADDING);
      expect(b.bottom).toBe(TURNAROUND_PADDING + TURNAROUND_BODY_HEIGHT - 1);
    }
  });

  it('fails cleanly with a descriptive error message after 2 duplicate-facing sheets without saving broken views', async () => {
    const root = await mkdtemp(join(tmpdir(), 'ways-fail-'));
    const anchorDir = join(root, 'anchors');
    const artDir = join(root, 'art');
    await mkdir(join(anchorDir, 'raw'), { recursive: true });

    const fl = await directionalSprite({ facing: 'left' });
    const br = await directionalSprite({ facing: 'right', coat: { r: 36, g: 72, b: 156 } });
    await writeFile(join(anchorDir, 'raw', 'zephyr-falcon.png'), fl);

    // Both front-right and back-left duplicate their opposite view's facing
    const duplicateSheet = await build2x2Sheet([fl, fl, br, br]);

    let calls = 0;
    const provider: ImageProvider = {
      id: 'gemini',
      model: 'gemini-3.1-flash-image',
      generate: async () => {
        calls++;
        return { mimeType: 'image/png', data: duplicateSheet };
      },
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
    });
    await painter.load();

    const walker = painter.anchorWalker('zephyr-falcon');
    const { handle, events } = createJobRecorder();

    await expect(painter.paintWays(walker, handle)).rejects.toThrow(
      /No clean sheet of Zephyr Falcon's four ways after 2 attempts:.*front-left vs front-right faced the same direction.*back-left vs back-right faced the same direction/,
    );
    expect(calls).toBe(2);
    expect(events.doneUsd).toBeUndefined();
    expect(events.failedReason).toMatch(/front-left vs front-right faced the same direction/);
    expect(events.failedReason).toMatch(/back-left vs back-right faced the same direction/);

    // No broken standing views were written to disk
    for (const way of ISO_WAYS) {
      const exists = await stat(join(artDir, 'walks', 'views', `zephyr-falcon-${way}.png`)).then(
        () => true,
        () => false,
      );
      expect(exists).toBe(false);
    }
  });
});
