// A draft in the world editor draws the land again, in a real browser: a
// Steward who walked a few tiles since arriving plants a tree as a draft, and
// neither they nor the editor's camera are carried back to where they arrived
// (the camera used to jump there, even off the land drawn).

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { Tile, generateRegion, newCharacter, regionDef, type RegionMap } from '@co-mmo/shared';
import { account } from '../test/helpers.ts';
import { chooseTool, playWorld } from './harness.ts';
import { tileOnScreen } from './screen.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const clientDir = resolve(root, 'packages/client/dist');
let browser: Browser;

beforeAll(() => {
  if (!existsSync(resolve(clientDir, 'index.html'))) execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
}, 180_000);
beforeAll(async () => {
  browser = await chromium.launch();
});
afterAll(async () => {
  await browser?.close();
});

/** The open ground tile nearest `near` with this many open tiles all around it. */
function openGround(map: RegionMap, near: { x: number; y: number }, room: number): { x: number; y: number } {
  const ground = (x: number, y: number) => map.tiles[y * map.width + x] === Tile.Ground;
  for (let r = 0; r < 60; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const [x, y] = [Math.floor(near.x) + dx, Math.floor(near.y) + dy];
        let clear = true;
        for (let j = -room; j <= room && clear; j++) for (let i = -room; i <= room && clear; i++) clear = ground(x + i, y + j);
        if (clear) return { x, y };
      }
    }
  }
  throw new Error('no open ground');
}

type Seen = { x: number; y: number; scrollX: number; scrollY: number };
/** Where we stand, as predicted, and where the camera looks. */
const seen = (page: Page) => page.evaluate((): Seen => {
  const scene = (window as unknown as { scene: { standing: { x: number; y: number }; cameras: { main: { scrollX: number; scrollY: number } } } }).scene;
  const { x, y } = scene.standing;
  const { scrollX, scrollY } = scene.cameras.main;
  return { x, y, scrollX, scrollY };
});

describe('a draft in the world editor', () => {
  it('leaves the player and the camera where they are', async () => {
    const world = await playWorld({ clientDir, buildingPieces: resolve(root, 'assets/building-pieces') });
    const map = generateRegion(regionDef('sanctum')!);
    const spot = openGround(map, map.spawn, 4);
    const { id, token } = account(world.store, 'Sten', 'steward');
    world.store.savePosition(id, spot.x + 0.5, spot.y + 0.5, 'sanctum', newCharacter());
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await context.addInitScript((t) => localStorage.setItem('co-mmo.token', t), token);
    await page.goto(`${world.base}/`);
    await page.waitForSelector('#game canvas', { timeout: 20_000 });
    await page.waitForFunction(() => !!(window as unknown as { scene?: { standing?: unknown } }).scene?.standing, undefined, { timeout: 20_000 });
    await page.waitForTimeout(1000);

    // Walk a few tiles from where we arrived: the welcome still says the arrival spot.
    // A slow runner draws few frames, so the key is held until we are far enough, not for a set time.
    const away = async () => {
      const at = await seen(page);
      return Math.hypot(at.x - (spot.x + 0.5), at.y - (spot.y + 0.5));
    };
    await page.keyboard.down('ArrowRight');
    await expect.poll(away, { message: 'we walked away from where we arrived', timeout: 30_000 }).toBeGreaterThan(3);
    await page.keyboard.up('ArrowRight');
    // Until the server has heard every step and agrees where we stand.
    await page.waitForTimeout(1500);
    const walked = await seen(page);

    await page.click('#edit-world-button');
    await page.waitForSelector('#editor:not([hidden]) .editor-rail');
    await chooseTool(page, 'paint');
    await page.selectOption('#editor select[name="tile"]', 'tree');
    await page.waitForTimeout(1500);
    const before = await seen(page);

    const tree = openGround(map, { x: walked.x, y: walked.y + 2 }, 0);
    const at = await tileOnScreen(page, tree.x, tree.y);
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => world.store.worldEdits('sanctum').edits.length, { message: 'the tree was planted as a draft' }).toBe(1);
    await page.waitForTimeout(1500);
    const after = await seen(page);
    expect(Math.hypot(after.x - before.x, after.y - before.y), 'we were carried back to where we arrived').toBeLessThan(0.5);
    expect(Math.abs(after.scrollX - before.scrollX) + Math.abs(after.scrollY - before.scrollY), 'the camera moved').toBeLessThan(2);
    await context.close();
  });
});
