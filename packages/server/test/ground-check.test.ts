import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { groundCheck, groundInfo } from '../src/art-studio/ground-check.ts';
import { ANCHORS } from '../src/assets/anchors.ts';
import { BIOME_KIT, type KitAsset } from '../src/assets/kit.ts';
import { repeatReason, repeatStats } from '../src/assets/surface-check.ts';
import { account, api, start, stop } from './helpers.ts';

const art = join(resolve(fileURLToPath(new URL('../../../', import.meta.url))), 'packages/client/public/art');
const anchorDir = join(resolve(fileURLToPath(new URL('../../../', import.meta.url))), 'assets/anchors');
const flat = (r: number, g: number, b: number, size = 128) => sharp({ create: { width: size, height: size, channels: 3, background: { r, g, b } } }).png().toBuffer();

describe('ground checks', () => {
  it('knows grounds, waters and building floors from other pictures', () => {
    const kit = (id: string) => [...BIOME_KIT, ...ANCHORS].find((k) => k.id === id) as KitAsset | undefined;
    expect(groundInfo('woods-moss', kit('woods-moss'))).toMatchObject({ kind: 'ground', neighbour: 'woods-pool' });
    expect(groundInfo('woods-path', kit('woods-path'))).toEqual({ kind: 'ground', main: expect.stringMatching(/#4a4038/), span: 1 });
    expect(groundInfo('woods-pool', kit('woods-pool'))).toMatchObject({ kind: 'water', neighbour: 'woods-moss' });
    expect(groundInfo('frostpeak-sunken-drafts-floor', undefined)).toMatchObject({ kind: 'floor' });
    expect(groundInfo('sanctum-inn-floor', undefined)).toEqual({ kind: 'floor', span: 1 });
    expect(groundInfo('sanctum-inn-wall', undefined)).toBeUndefined();
    expect(groundInfo('woods-tree-a', kit('woods-tree-a'))).toBeUndefined();
  });

  it('finds a seam, a dark rim and a big patch that show when a picture repeats', async () => {
    expect(repeatReason(await repeatStats(await flat(60, 60, 60)))).toBeUndefined();
    const half = await sharp(await flat(40, 40, 40)).composite([{ input: await flat(80, 80, 80, 64), left: 0, top: 0 }]).png().toBuffer();
    expect(repeatReason(await repeatStats(half))).toMatch(/edges do not meet/);
    const rim = await sharp(await flat(30, 30, 30)).composite([{ input: await flat(60, 60, 60, 96), left: 16, top: 16 }]).png().toBuffer();
    expect(repeatReason(await repeatStats(rim))).toMatch(/edges are darker/);
    // The approved grounds lie smoothly.
    for (const id of ['woods-path', 'woods-moss', 'shore-sand', 'murkmire-swamp-ground', 'frostpeak-sunken-drafts-floor']) {
      expect(repeatReason(await repeatStats(await readFile(join(art, `${id}.png`)))), id).toBeUndefined();
    }
  });

  it('marks each check with what it measured and a tip when it fails', async () => {
    const pale = await groundCheck({ kind: 'ground', main: 'dark earth (#4a4038)', span: 1, neighbour: 'x' }, await flat(200, 200, 200), 'current', await flat(195, 195, 195));
    const by = Object.fromEntries(pale.rows.map((r) => [r.id, r]));
    expect(by.pale).toMatchObject({ pass: false, tip: expect.stringMatching(/darker colour codes/) });
    expect(by.darkness).toMatchObject({ pass: false, value: expect.stringMatching(/#4a4038/) });
    expect(by.water).toMatchObject({ pass: false, label: 'Apart from its water' });
    expect(by.seam).toEqual({ id: 'seam', label: 'Edges meet', value: expect.any(String), pass: true });
  });

  it('answers the Studio Inspector, and nothing for a picture that is no ground', async () => {
    try {
      const { base, store } = await start({ anchorDir, shippedArt: join(art, 'manifest.json') });
      const owner = account(store, 'Ego', 'owner');
      const got = (await api(base, '/api/admin/art/ground-check?asset=woods-path', owner.token)).body;
      expect(got.kind).toBe('ground');
      expect(got.rows.map((r: { id: string }) => r.id)).toEqual(['spread', 'grain', 'pale', 'darkness', 'seam', 'edge', 'blotch']);
      expect((await api(base, '/api/admin/art/ground-check?asset=woods-tree-a', owner.token)).body).toEqual({ none: true });
    } finally {
      await stop();
    }
  }, 30_000);
});
