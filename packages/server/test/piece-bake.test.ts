import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { buildingKit } from '@co-mmo/shared';
import { account, api, start } from './helpers.ts';

// The Art Studio's Building pieces page: the Owner's Bake button and the
// "3D kit houses" switch.

const repo = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

describe('baking pieces from the Art Studio', () => {
  it('bakes a look into the art folder, where it wins over the shipped pieces', async () => {
    const { base, store, artDir } = await start({ kitSheets: join(repo, 'assets/kit-sheets'), buildingPieces: join(repo, 'assets/building-pieces') });
    const owner = account(store, 'Ego', 'owner');
    const steward = account(store, 'Sam', 'steward');
    expect((await api(base, '/api/admin/art/pieces/bake', steward.token, 'POST', { look: 'zephyr-marble' })).status).toBe(403);
    let page = (await api(base, '/api/admin/art/pieces', owner.token)).body;
    expect(page.kit3d).toBe(false);
    const before = page.looks.find((l: { look: string }) => l.look === 'zephyr-marble');
    expect(before).toMatchObject({ own: false });

    expect((await api(base, '/api/admin/art/pieces/bake', owner.token, 'POST', { look: 'no-such-look' })).status).toBe(409);
    const baked = await api(base, '/api/admin/art/pieces/bake', owner.token, 'POST', { look: 'zephyr-marble' });
    expect(baked.status).toBe(200);
    // Every house of the look standing in this world, those the shipped bake had and any it lacked.
    expect(baked.body).toMatchObject({ houses: before.houses.length + before.missing, failed: {} });
    const index = JSON.parse(await readFile(join(artDir, 'building-pieces', 'zephyr-marble', 'pieces.json'), 'utf8')) as { houses: Record<string, unknown> };
    expect(Object.keys(index.houses)).toEqual(expect.arrayContaining(before.houses));

    page = (await api(base, '/api/admin/art/pieces', owner.token)).body;
    expect(page.looks.find((l: { look: string }) => l.look === 'zephyr-marble')).toMatchObject({ own: true, missing: 0, pieces: baked.body.pieces });
    // The game stands its houses from the new bake.
    const sheet = await fetch(`${base}/building-pieces/zephyr-marble/pieces.png`);
    expect(sheet.status).toBe(200);
  }, 180_000);

  it('switches the 3D kit on and off for the Owner only', async () => {
    const { base, store } = await start();
    const owner = account(store, 'Ego', 'owner');
    const steward = account(store, 'Sam', 'steward');
    expect((await api(base, '/api/admin/art/pieces/kit3d', steward.token, 'POST', { on: true })).status).toBe(403);
    expect((await api(base, '/api/admin/art/pieces/kit3d', owner.token, 'POST', { on: 'yes' })).status).toBe(400);
    expect((await api(base, '/api/admin/art/pieces/kit3d', owner.token, 'POST', { on: true })).body).toEqual({ kit3d: true });
    expect(store.settings.houses).toEqual({ kit3d: true });
    const player = account(store, 'Pip');
    const res = await fetch(`${base}/api/kit-houses?region=sanctum`, { headers: { authorization: `Bearer ${player.token}` } });
    const { houses } = (await res.json()) as { houses: buildingKit.KitHouseInfo[] };
    // The 3D kit draws them now: none waits for pieces.
    for (const h of houses) expect(h.failed?.[0] ?? '').not.toMatch(/2D pieces/);
  });
});
