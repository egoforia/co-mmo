// The world editor draws a land again on every change, in a real browser:
// a Steward beside a kit house plants a tree as a draft, and no frame shows
// the house fallen back to its plain shell (the screen "blinked" there
// before), while the ground near them is kept rather than drawn again.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser, type Page } from 'playwright';
import { Tile, buildingKit, generateRegion, newCharacter, regionDef, type RegionMap } from '@co-mmo/shared';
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

/** A tile of open ground near `near` with this many open tiles all around it. */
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

type Frame = { houses: number; chunks: unknown[] };
/** Notes, after every frame the game draws, how many kit houses stand and which chunks of ground are drawn. */
const watchFrames = (page: Page) => page.evaluate(() => {
  type Drawn = { buildings: { kit?: boolean }[]; chunks: Map<number, unknown> };
  const w = window as unknown as { scene: { drawn: Map<string, Drawn>; game: { events: { on(e: string, f: () => void): void } } }; frames: Frame[] };
  w.frames = [];
  w.scene.game.events.on('postrender', () => {
    const lands = [...w.scene.drawn.values()];
    w.frames.push({ houses: lands.flatMap((l) => l.buildings).filter((b) => b.kit).length, chunks: lands.flatMap((l) => [...l.chunks.values()]) });
  });
});
/** Per frame: kit houses standing, and how many of the chunks drawn when watching began are still the same ones. */
const frames = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { frames: Frame[] };
  const first = new Set(w.frames[0]?.chunks);
  return w.frames.map((f) => ({ houses: f.houses, kept: f.chunks.filter((c) => first.has(c)).length, chunks: f.chunks.length }));
});

describe('the world editor drawing a land again', () => {
  it('keeps the houses standing and the untouched ground drawn', async () => {
    const world = await playWorld({ clientDir, buildingPieces: resolve(root, 'assets/building-pieces') });
    const map = generateRegion(regionDef('sanctum')!);
    const house = map.buildings.find((b) => buildingKit.kitHouse(b))!;
    const spot = openGround(map, { x: house.x + house.width / 2, y: house.y + house.height + 5 }, 2);
    const { id, token } = account(world.store, 'Sten', 'steward');
    world.store.savePosition(id, spot.x + 0.5, spot.y + 0.5, 'sanctum', newCharacter());
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    await context.addInitScript((t) => localStorage.setItem('co-mmo.token', t), token);
    await page.goto(`${world.base}/`);
    await page.waitForSelector('#game canvas', { timeout: 20_000 });
    const houses = () => page.evaluate(() => [...(window as unknown as { scene: { drawn: Map<string, { buildings: { kit?: boolean }[] }> } }).scene.drawn.values()].flatMap((l) => l.buildings).filter((b) => b.kit).length);
    await expect.poll(houses, { message: 'the kit houses stand' }).toBeGreaterThan(0);
    await page.click('#edit-world-button');
    await page.waitForSelector('#editor:not([hidden]) .editor-rail');
    await chooseTool(page, 'paint');
    await page.selectOption('#editor select[name="tile"]', 'tree');
    await page.waitForTimeout(1500);
    const standing = await houses();

    const at = await tileOnScreen(page, spot.x - 2, spot.y + 1);
    await watchFrames(page);
    await page.waitForTimeout(300);
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => world.store.worldEdits('sanctum').edits.length, { message: 'the tree was planted as a draft' }).toBe(1);
    await page.waitForTimeout(2000);
    const seen = await frames(page);
    expect(seen.length, 'frames were drawn').toBeGreaterThan(3);
    expect(Math.min(...seen.map((f) => f.houses)), 'a house fell back to its shell while the land was drawn again').toBe(standing);
    // The tree's chunk is drawn anew; the others are the same chunks as before.
    const last = seen.at(-1)!;
    expect.soft(last.kept, 'the untouched chunks of ground were kept').toBeGreaterThanOrEqual(last.chunks - 1);
    expect.soft(last.kept).toBeLessThan(last.chunks);
    await context.close();
  });
});
