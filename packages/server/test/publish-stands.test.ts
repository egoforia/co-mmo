import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { CHARACTER_HEIGHT, ISO_WAYS, walkStandArt, type ArtManifest, type IsoWay } from '@co-mmo/shared';
import {
  detectCharacterFitHeight,
  fitStandingTurnaround,
  publishStandingTurnaround,
  renderTurnaroundReviewStrip,
} from '../src/art-studio/publish-stands.ts';
import { account, api, start, stop } from './helpers.ts';

const tempDirs: string[] = [];

async function makeTempDir(prefix = 'publish-stands-'): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await stop();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await rm(dir, { recursive: true, force: true });
  }
});

/** Creates a synthetic transparent PNG with a centered solid rectangle of size `bodyW × bodyH`. */
async function makeSpritePng(
  canvasW: number,
  canvasH: number,
  bodyW: number,
  bodyH: number,
  color = { r: 90, g: 160, b: 220, alpha: 255 },
): Promise<Buffer> {
  const body = await sharp({
    create: { width: bodyW, height: bodyH, channels: 4, background: color },
  })
    .png()
    .toBuffer();
  return sharp({
    create: { width: canvasW, height: canvasH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: body, left: Math.floor((canvasW - bodyW) / 2), top: canvasH - bodyH }])
    .png()
    .toBuffer();
}

async function makeFourViews(bodyW = 60, bodyH = 168): Promise<Record<IsoWay, Buffer>> {
  const palette: Record<IsoWay, { r: number; g: number; b: number; alpha: number }> = {
    'front-left': { r: 220, g: 90, b: 90, alpha: 255 },
    'front-right': { r: 90, g: 220, b: 90, alpha: 255 },
    'back-left': { r: 90, g: 120, b: 220, alpha: 255 },
    'back-right': { r: 220, g: 190, b: 90, alpha: 255 },
  };
  const views = {} as Record<IsoWay, Buffer>;
  for (const way of ISO_WAYS) {
    views[way] = await makeSpritePng(256, 256, bodyW, bodyH, palette[way]);
  }
  return views;
}

describe('detectCharacterFitHeight', () => {
  it('returns CHARACTER_HEIGHT (168) when undefined', async () => {
    expect(await detectCharacterFitHeight(undefined)).toBe(CHARACTER_HEIGHT);
  });

  it('returns 168 for a 168px trimmed figure inside a 192px canvas', async () => {
    const png = await makeSpritePng(128, 192, 64, 168);
    expect(await detectCharacterFitHeight(png)).toBe(168);
  });

  it('returns 192 for a 192px full-height sprite', async () => {
    const png = await makeSpritePng(128, 192, 64, 192);
    expect(await detectCharacterFitHeight(png)).toBe(192);
  });

  it('clamps out-of-range trimmed heights to [128, 192]', async () => {
    expect(await detectCharacterFitHeight(await makeSpritePng(128, 192, 40, 80))).toBe(128);
    expect(await detectCharacterFitHeight(await makeSpritePng(256, 256, 60, 240))).toBe(192);
  });
});

describe('fitStandingTurnaround', () => {
  it('widens sprites wider than 128px instead of shrinking them', async () => {
    const views = await makeFourViews(120, 150);
    const { stands, fitHeight } = await fitStandingTurnaround(views, await makeSpritePng(128, 192, 64, 192));
    expect(fitHeight).toBe(192);
    for (const way of ISO_WAYS) {
      expect(stands[way].height).toBe(192);
      expect(stands[way].width).toBeGreaterThan(128);
    }
  });
});

describe('renderTurnaroundReviewStrip', () => {
  it('renders a valid 2x dark-slate 5-card PNG with base reference', async () => {
    const basePng = await makeSpritePng(128, 192, 64, 168);
    const views = await makeFourViews(64, 168);
    const strip = await renderTurnaroundReviewStrip({ basePng, views });
    const meta = await sharp(strip).metadata();
    expect(meta.format).toBe('png');
    // 5 cards of 2x 128px (+32 pad) + 4 gaps (16px) + 2 outer pads (20px)
    expect(meta.width).toBe(5 * (128 * 2 + 32) + 4 * 16 + 2 * 20);
    // 2x 192px (+32 pad) + 2 outer pads (20px)
    expect(meta.height).toBe(192 * 2 + 32 + 2 * 20);

    // Sample outer frame (#161922) and base card (#2c3240) pixels
    const { data, info } = await sharp(strip).raw().toBuffer({ resolveWithObject: true });
    const px = (x: number, y: number) => {
      const idx = (y * info.width + x) * info.channels;
      return [data[idx], data[idx + 1], data[idx + 2]];
    };
    expect(px(2, 2)).toEqual([0x16, 0x19, 0x22]);
    expect(px(24, 24)).toEqual([0x2c, 0x32, 0x40]);
    // Second card (front-left) uses #232834
    expect(px(20 + (128 * 2 + 32) + 16 + 4, 24)).toEqual([0x23, 0x28, 0x34]);
  });

  it('renders a 4-card strip when no basePng is provided', async () => {
    const views = await makeFourViews(64, 168);
    const strip = await renderTurnaroundReviewStrip({ views });
    const meta = await sharp(strip).metadata();
    expect(meta.width).toBe(4 * (128 * 2 + 32) + 3 * 16 + 2 * 20);
    expect(meta.height).toBe(192 * 2 + 32 + 2 * 20);
  });
});

describe('publishStandingTurnaround', () => {
  it('writes all 4 stand PNGs and atomically updates manifest.json with exact dimensions', async () => {
    const root = await makeTempDir();
    const viewsDir = join(root, 'views');
    const clientArtDir = join(root, 'client-art');
    const manifestPath = join(clientArtDir, 'manifest.json');
    await mkdir(viewsDir, { recursive: true });
    await mkdir(clientArtDir, { recursive: true });

    const id = 'test-hero';
    // Base sprite fills 192px so fitHeight preserves 192.
    await writeFile(join(clientArtDir, `${id}.png`), await makeSpritePng(128, 192, 64, 192));
    // Make front-left wide enough to exceed 128px after scaling to 192px tall.
    const views = await makeFourViews(64, 168);
    views['front-left'] = await makeSpritePng(256, 256, 160, 180);
    for (const way of ISO_WAYS) {
      await writeFile(join(viewsDir, `${id}-${way}.png`), views[way]);
    }

    const initialManifest: ArtManifest = {
      'existing-prop': { file: 'art/existing-prop.png', kind: 'prop', width: 64, height: 64 },
    };
    await writeFile(manifestPath, `${JSON.stringify(initialManifest, null, 2)}\n`);

    const result = await publishStandingTurnaround({ id, viewsDir, clientArtDir, manifestPath });
    expect(result.id).toBe(id);
    expect(result.fitHeight).toBe(192);

    const updated = JSON.parse(await readFile(manifestPath, 'utf8')) as ArtManifest;
    expect(updated['existing-prop']).toEqual(initialManifest['existing-prop']);

    for (const way of ISO_WAYS) {
      const standPath = join(clientArtDir, `${id}-stand-${way}.png`);
      const meta = await sharp(await readFile(standPath)).metadata();
      expect(meta.width).toBe(result.published[way].width);
      expect(meta.height).toBe(192);
      expect(updated[walkStandArt(id, way)]).toEqual({
        file: `art/${id}-stand-${way}.png`,
        kind: 'stand',
        width: meta.width,
        height: meta.height,
      });
    }
    expect(result.published['front-left'].width).toBeGreaterThan(128);
  });

  it('throws clearly listing missing IsoWays when a view is absent', async () => {
    const root = await makeTempDir();
    const viewsDir = join(root, 'views');
    const clientArtDir = join(root, 'client-art');
    const manifestPath = join(clientArtDir, 'manifest.json');
    await mkdir(viewsDir, { recursive: true });
    await mkdir(clientArtDir, { recursive: true });

    const views = await makeFourViews();
    await writeFile(join(viewsDir, 'missing-hero-front-left.png'), views['front-left']);
    await writeFile(join(viewsDir, 'missing-hero-back-right.png'), views['back-right']);

    await expect(
      publishStandingTurnaround({ id: 'missing-hero', viewsDir, clientArtDir, manifestPath }),
    ).rejects.toThrow(/front-right.*back-left/);
  });
});

describe('Art Studio turnaround HTTP endpoints', () => {
  it('serves the 5-card review strip PNG via GET and publishes stands via POST', async () => {
    const root = await makeTempDir('art-routes-');
    const clientArtDir = join(root, 'client-art');
    const manifestPath = join(clientArtDir, 'manifest.json');
    await mkdir(clientArtDir, { recursive: true });
    await writeFile(manifestPath, '{}\n');

    const { base, store, artDir } = await start({ shippedArt: manifestPath, painter: null });
    const owner = account(store, 'Ego', 'owner');
    const viewsDir = join(artDir, 'walks', 'views');
    await mkdir(viewsDir, { recursive: true });

    const id = 'route-hero';
    await writeFile(join(clientArtDir, `${id}.png`), await makeSpritePng(128, 192, 60, 168));
    const views = await makeFourViews(60, 168);
    for (const way of ISO_WAYS) {
      await writeFile(join(viewsDir, `${id}-${way}.png`), views[way]);
    }

    const stripRes = await fetch(`${base}/api/admin/art/turnaround-strip?walker=${id}`, {
      headers: { authorization: `Bearer ${owner.token}` },
    });
    expect(stripRes.status).toBe(200);
    expect(stripRes.headers.get('content-type')).toBe('image/png');
    const stripBuf = Buffer.from(await stripRes.arrayBuffer());
    const stripMeta = await sharp(stripBuf).metadata();
    expect(stripMeta.format).toBe('png');
    expect(stripMeta.width).toBe(5 * (128 * 2 + 32) + 4 * 16 + 2 * 20);

    const missingRes = await fetch(`${base}/api/admin/art/turnaround-strip?walker=nope`, {
      headers: { authorization: `Bearer ${owner.token}` },
    });
    expect(missingRes.status).toBe(409);

    const pubRes = await api(base, '/api/admin/art/publish-stands', owner.token, 'POST', { walker: id });
    expect(pubRes.status).toBe(200);
    expect(pubRes.body).toMatchObject({ ok: true, id, fitHeight: 168 });

    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as ArtManifest;
    for (const way of ISO_WAYS) {
      expect(manifest[walkStandArt(id, way)]).toMatchObject({
        file: `art/${id}-stand-${way}.png`,
        kind: 'stand',
        height: 192,
      });
    }
  }, 30_000);
});
