// Floors above and below the ground, in a real browser: the Owner opens the
// world editor inside the Sanctum Arcanum, gives it a floor up and one down,
// walks up the stairs and back down, and is carried into the cellar. Each
// floor is drawn on its own: upstairs over the shop, underground with the
// land above out of sight, and still upstairs after the page reloads.
// Screenshots land in playtest-results/.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { buildFloors, collides, generateRegion, newCharacter, regionDef, type Stairway } from '@co-mmo/shared';
import { account, app } from '../test/helpers.ts';
import { giveFloors, goLive, playWorld } from './harness.ts';
import { tileOnScreen } from './screen.ts';
import { holdKey } from './keys.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const clientDir = resolve(root, 'packages/client/dist');
const shots = resolve(root, 'playtest-results');
let browser: Browser;

beforeAll(() => {
  if (!existsSync(resolve(clientDir, 'index.html'))) execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
  mkdirSync(shots, { recursive: true });
}, 180_000);

beforeAll(async () => {
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
});

/** Holds a key until `done`, or a while has passed (a browser without a graphics card draws only a few frames a second). */
async function hold(page: Page, key: string, done: () => boolean, ms = 60_000): Promise<void> {
  await holdKey(page, key, done, ms);
}

describe('floors', () => {
  it('let the Owner add floors to a house, and walk up, down and into the cellar', async () => {
    const world = await playWorld({ clientDir });
    const problems: string[] = [];
    // Where the stairs will go, worked out the way the editor lays them.
    const map = generateRegion(regionDef('sanctum')!);
    const shop = map.buildings.find((b) => b.style === 'sanctum-arcanum')!;
    // The Sanctum has stairs of its own (the cathedral, the catacombs); the shop's are added after them.
    const own = map.stairways.length;
    expect(buildFloors(map, shop, 1, 1)).toBe(true);
    const shopStairs = map.stairways.slice(own);
    const up = shopStairs.find((s) => s.lower === 0)!;
    const start = { x: up.bottom.x, y: up.bottom.y + 1 };
    expect(collides(map, start.x, start.y), 'room to stand south of the stairs').toBe(false);
    const { id, token } = account(world.store, 'Robo', 'owner');
    world.store.savePosition(id, start.x, start.y, 'sanctum', newCharacter());

    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (err) => problems.push(`The page threw: ${err.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`The page logged an error: ${m.text()}`);
    });
    await context.addInitScript((t) => localStorage.setItem('co-mmo.token', t), token);
    await page.goto(`${world.base}/`);
    await page.waitForSelector('#game canvas', { timeout: 20_000 });
    // On a busy runner the land can take a while to show: wait for it, not a fixed time.
    await page.waitForFunction(() => {
      const scene = (window as unknown as { scene?: { shown?: boolean; me?: { body?: unknown } } }).scene;
      return Boolean(scene?.shown && scene.me?.body);
    }, undefined, { timeout: 30_000 });
    const floor = () => app!.world.home.position(id)?.floor ?? 0;

    // The shop we stand in, selected, gets its floors from the inspector.
    await page.click('#edit-world-button');
    await page.waitForSelector('#editor:not([hidden]) .editor-rail');
    // These changes are for everyone at once, not drafts.
    await goLive(page);
    // The tile we stand on, wherever the camera put it.
    await giveFloors(page, await tileOnScreen(page, start.x, start.y), 1, 1);
    await expect.poll(() => world.store.worldEdits('sanctum').edits.length, { timeout: 10_000 }).toBe(1);
    // The same stairs, besides the names the land gives them (world-edits/names.ts).
    const unnamed = (list: Stairway[]) => list.map(({ id: _, ...s }) => s);
    expect(unnamed(app!.world.home.map.stairways)).toEqual(unnamed(map.stairways));
    await page.click('#editor [data-done]');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: resolve(shots, 'floors-ground.png') });

    // North up the stairs.
    await hold(page, 'ArrowUp', () => floor() === 1);
    expect(floor(), 'up the stairs').toBe(1);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: resolve(shots, 'floors-upstairs.png') });

    // Back south, down again.
    await hold(page, 'ArrowDown', () => floor() === 0);
    expect(floor(), 'back down').toBe(0);

    // Into the cellar.
    const cellar = app!.world.home.map.stairways.slice(own).find((s) => s.upper === 0)!;
    app!.world.local('sanctum')!.placePlayer(id, cellar.bottom.x, cellar.bottom.y, -1);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: resolve(shots, 'floors-cellar.png') });

    // Coming back draws the floor we are on in place.
    app!.world.local('sanctum')!.placePlayer(id, up.top.x, up.top.y, 1);
    await page.waitForTimeout(500);
    await page.reload();
    await page.waitForSelector('#game canvas', { timeout: 20_000 });
    await page.waitForTimeout(3000);
    expect(floor(), 'still upstairs after coming back').toBe(1);
    await page.screenshot({ path: resolve(shots, 'floors-isometric.png') });

    expect(problems).toEqual([]);
    expect(world.problems()).toEqual([]);
    await context.close();
  });
});
