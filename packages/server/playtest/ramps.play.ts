// Walking a ramp in a real browser: down the one-tile east ramp of
// Frostpeak's Crag Ridge, back up it from its side, and off again. The walker is drawn on the slope all the way, the
// screen never fades, and the ramp shows from the floor above.
// Screenshots land in playtest-results/.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { generateRegion, newCharacter, regionDef } from '@co-mmo/shared';
import { account, app } from '../test/helpers.ts';
import { playWorld } from './harness.ts';
import { holdKey } from './keys.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const clientDir = resolve(root, 'packages/client/dist');
const shots = resolve(root, 'playtest-results');
let browser: Browser;

beforeAll(async () => {
  if (!existsSync(resolve(clientDir, 'index.html'))) execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
  mkdirSync(shots, { recursive: true });
  browser = await chromium.launch();
}, 180_000);

afterAll(async () => {
  await browser?.close();
});

/** What the page notes on every frame while the player walks. */
interface Seen {
  floor: number;
  x: number;
  y: number;
  /** Where the walker's feet are drawn, in the scene. */
  drawnY: number;
  fading: boolean;
}

describe('a ramp', () => {
  it('is walked down and up without a blink or a jump', async () => {
    const world = await playWorld({ clientDir });
    const ramp = generateRegion(regionDef('frostpeak')!).stairways.find((s) => s.kind === 'ramp' && s.lower === 0 && s.climbs === 'west')!;
    const { id, token } = account(world.store, 'Robo', 'owner');
    world.store.savePosition(id, ramp.bottom.x, ramp.bottom.y, 'frostpeak', newCharacter());
    const context = await browser.newContext({ viewport: { width: 1000, height: 640 } });
    const page = await context.newPage();
    const problems: string[] = [];
    page.on('pageerror', (err) => problems.push(`The page threw: ${err.message}`));
    await context.addInitScript((t) => localStorage.setItem('co-mmo.token', t), token);
    await page.goto(`${world.base}/`);
    await page.waitForFunction(() => {
      const scene = (window as unknown as { scene?: { shown?: boolean; me?: { body?: unknown } } }).scene;
      return Boolean(scene?.shown && scene.me?.body);
    }, undefined, { timeout: 45_000 });
    const land = app!.world.local('frostpeak')!;
    land.placePlayer(id, ramp.top.x, ramp.top.y, 1);
    await page.waitForTimeout(2500);
    // Being set down up here fades the screen in; only what follows is the walk.
    await page.waitForFunction(() => {
      const scene = (window as unknown as { scene: { currentFloor: number; cameras: { main: { fadeEffect: { isRunning: boolean } } } } }).scene;
      return scene.currentFloor === 1 && !scene.cameras.main.fadeEffect.isRunning;
    });
    await page.evaluate(() => {
      const w = window as unknown as { seen: unknown[]; scene: { currentFloor: number; playerPosition: { x: number; y: number }; me: { body: { y: number } }; events: { on(e: string, f: () => void): void }; cameras: { main: { fadeEffect: { isRunning: boolean } } } } };
      w.seen = [];
      w.scene.events.on('postupdate', () => w.seen.push({ floor: w.scene.currentFloor, ...w.scene.playerPosition, drawnY: w.scene.me.body.y, fading: w.scene.cameras.main.fadeEffect.isRunning }));
    });
    const at = () => land.position(id)!;
    const shoot = (name: string) => page.screenshot({ path: resolve(shots, `ramp-${name}.png`) });
    await shoot('top');
    // Down, half a tile at a time.
    for (const [name, x] of [['middle', ramp.x], ['ground', ramp.x + 1]] as const) {
      await holdKey(page, 'ArrowRight', () => at().x >= x + 0.05, 20_000);
      await page.waitForTimeout(700);
      await shoot(name);
    }
    expect(at().floor ?? 0).toBe(0);
    // Round to its side, and onto it from there.
    await holdKey(page, 'ArrowDown', () => at().y >= ramp.y + 1.05, 20_000);
    await holdKey(page, 'ArrowLeft', () => at().x <= ramp.x + 0.95, 20_000);
    await page.waitForTimeout(700);
    await shoot('side');
    await holdKey(page, 'ArrowUp', () => at().y <= ramp.y + 0.95, 20_000);
    await page.waitForTimeout(700);
    await shoot('from-side');
    expect(at()).toMatchObject({ x: ramp.x + 0.5, y: ramp.y + 0.5 });
    await holdKey(page, 'ArrowLeft', () => (at().floor ?? 0) === 1 && at().x <= ramp.top.x + 0.1, 30_000);
    await page.waitForTimeout(700);
    expect(at().floor).toBe(1);

    const seen = await page.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
    expect(seen.some((s) => s.fading), 'the screen faded').toBe(false);
    expect(new Set(seen.map((s) => s.floor))).toEqual(new Set([0, 1]));
    // A storey is climbed over one tile, 160 pixels and 40 on the screen: the drawing follows the walk, whatever the floor says.
    for (let i = 1; i < seen.length; i++) {
      const [a, b] = [seen[i - 1]!, seen[i]!];
      expect(Math.abs(b.drawnY - a.drawnY), `frame ${i}`).toBeLessThanOrEqual(Math.hypot(b.x - a.x, b.y - a.y) * 340 + 2);
    }
    expect(problems).toEqual([]);
    await context.close();
  });
});
