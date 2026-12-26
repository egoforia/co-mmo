// Takes every shot in the shot list (list.ts) in a real browser, each on its
// own fresh server with the sky pinned, and writes to SHOTS_OUT:
//   <name>.png        the screen
//   <name>.close.png  the middle enlarged 2x (game shots), for small details
//   contact-sheet.png every shot small, with its name
//   shots.json        what each shot is for, what must be seen, and what a machine found
// Run it with `npm run shots` (scripts/shots.mjs), not on its own.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, devices, type Browser, type BrowserContext, type Page } from 'playwright';
import { CALLING_IDS, RACE_IDS, collides, generateRegion, hashString, maxHp, newCharacter, regionDef, startCharacter, type RegionMap } from '@co-mmo/shared';
import { SHOTS, type Shot, type Spot } from './list.ts';
import { pinnedSky } from './sky.ts';
import { drawKitHouses, newArtDir, owner, seedRandom, shotWorld } from './world.ts';
import { linkKeptHouses } from './house-cache.ts';
import { changedShare, closeUp, contactSheet, pictureProblems } from './pictures.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const clientDir = resolve(root, 'packages/client/dist');
const out = resolve(process.env.SHOTS_OUT ?? resolve(root, 'shot-results/now'));
const only = (process.env.SHOTS_ONLY ?? '').split(',').map((s) => s.trim()).filter(Boolean);
/** The longest the page is left to settle before the picture: a browser without a graphics card draws slowly. */
const SETTLE_MS = Number(process.env.SHOTS_SETTLE_MS) || 20_000;
/** The longest the game may take to load and show the player at the spot: ~700 pictures load first, slowly on a busy machine. */
const ARRIVE_MS = Number(process.env.SHOTS_ARRIVE_MS) || 90_000;
/** The screen has settled when less than this share changes in a second (idle sway and water keep moving). */
const STILL = 0.01;

const chosen = only.length ? SHOTS.filter((s) => only.some((o) => s.name.includes(o))) : SHOTS;

/** One shot's line in shots.json. */
interface Taken {
  name: string;
  about: string;
  file: string;
  close?: string;
  region?: string;
  page?: string;
  hour?: number;
  weather?: string;
  screen: string;
  mustSee: string[];
  /** What a machine found: page errors and picture checks. Empty is good. */
  problems: string[];
}

const taken: Taken[] = [];
let browser: Browser;

beforeAll(() => {
  if (!existsSync(resolve(clientDir, 'index.html'))) execFileSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit' });
  mkdirSync(out, { recursive: true });
}, 300_000);

/** Art shared by every shot of this run: kit houses drawn once, before the first shot. */
let artDir: string;
/** Kit houses that couldn't be drawn: a finding on every shot. */
let houseProblems: string[] = [];

beforeAll(async () => {
  browser = await launch();
  artDir = await newArtDir();
  // Houses drawn by an earlier run with the same code and sheets are kept (shots/house-cache.ts); SHOTS_FRESH draws them all again.
  const kept = process.env.SHOTS_FRESH ? undefined : linkKeptHouses(root, artDir);
  const world = await shotWorld(root, clientDir, artDir);
  try {
    const regions = [...new Set(chosen.map((s) => s.region ?? 'sanctum'))];
    const started = Date.now();
    houseProblems = await drawKitHouses(world, owner(world.store).token, regions);
    console.info(`Kit houses for ${regions.join(', ')} ready in ${seconds(started)}${kept ? ` (kept in ${kept})` : ' (drawn fresh)'}.`);
  } finally {
    await world.close();
  }
}, 300_000);

/** Seconds since `started`, for the run's timing lines. */
const seconds = (started: number): string => `${((Date.now() - started) / 1000).toFixed(1)} s`;

/**
 * A Chromium to take the shots with: SHOTS_CHROME when set, else Playwright's own,
 * else the copy cloud sessions have. Says plainly what to do when there is none.
 */
async function launch(): Promise<Browser> {
  // Without a graphics card, Chromium's default software drawing leaves a see-through hole in the
  // game's canvas wherever the mini map's canvas composites; SwiftShader draws it whole. SHOTS_GL=1
  // draws with the machine's real graphics card instead: faster on a laptop, but check the mini map.
  const args = process.env.SHOTS_GL ? ['--use-angle=gl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const tries: { name: string; options: Parameters<typeof chromium.launch>[0] }[] = [];
  const own = process.env.SHOTS_CHROME;
  if (own) tries.push({ name: `SHOTS_CHROME (${own})`, options: { executablePath: own, args: [...args, '--headless=new'] } });
  tries.push({ name: "Playwright's own Chromium", options: { args } });
  const cloud = '/opt/pw-browsers/chromium';
  if (existsSync(cloud)) tries.push({ name: cloud, options: { executablePath: cloud, args: [...args, '--headless=new', '--no-sandbox'] } });
  const failed: string[] = [];
  for (const t of tries) {
    try {
      return await chromium.launch(t.options);
    } catch (err) {
      failed.push(`${t.name}: ${(err as Error).message.split('\n')[0]}`);
    }
  }
  throw new Error(`No Chromium could start for the shots. Run \`npx playwright install chromium\` once (needed after Playwright updates), or set SHOTS_CHROME to a Chrome or Chromium you have.\n${failed.join('\n')}`);
}

/** How a shot that never loaded is marked in shots.json, so the report can list it first. */
const NEVER_LOADED = 'Never loaded:';

/** Hides the game's windows and HUD, for shots of the world itself. */
const NO_UI = '#hud, #stats, #chat, #mini-map, #keys, #abilities, #quests, #party, #party-invite, #sound-panel, #toast, .window { display: none !important; }';

/**
 * The spot itself when a player can stand there, or the nearest tile middle that is
 * free: the server nudges a player out of a wall, and the picture would be off.
 */
function freeSpot(map: RegionMap, spot: Spot): Spot | undefined {
  const floor = spot.floor ?? 0;
  if (!collides(map, spot.x, spot.y, floor)) return spot;
  for (let r = 1; r <= 4; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = Math.floor(spot.x) + dx + 0.5, y = Math.floor(spot.y) + dy + 0.5;
        if (!collides(map, x, y, floor)) return { x, y, floor };
      }
    }
  }
  return undefined;
}

/**
 * Waits until the page shows the player at the spot and floor (the HUD's place line,
 * which the client writes from what it has drawn), so no shot catches the land before.
 */
async function arrived(page: Page, spot: Spot): Promise<boolean> {
  return page
    .waitForFunction(
      ({ x, y, floor }) => {
        const text = document.getElementById('hud-coords')?.textContent ?? '';
        const m = /(-?\d+),\s*(-?\d+)/.exec(text);
        if (!m) return false;
        const onFloor = floor ? text.includes(floor > 0 ? `Floor ${floor}` : `B${Math.abs(floor)}`) : !/Floor|B\d/.test(text);
        // The lands beside ours are drawn after their pictures arrive (world-scene/art-waves.ts).
        const waves = (window as { scene?: { waves?: { neighbours: number } } }).scene?.waves;
        if (waves && waves.neighbours !== Infinity) return false;
        return Math.abs(Number(m[1]) - x) <= 1 && Math.abs(Number(m[2]) - y) <= 1 && onFloor;
      },
      { x: spot.x, y: spot.y, floor: spot.floor ?? 0 },
      { timeout: ARRIVE_MS },
    )
    .then(() => true, () => false);
}

afterAll(async () => {
  await browser?.close();
  if (!taken.length) return;
  const unloaded = taken.filter((t) => t.problems.some((p) => p.startsWith(NEVER_LOADED))).map((t) => t.name);
  if (unloaded.length) console.warn(`\nThese shots never finished loading; take them again before judging them: ${unloaded.join(', ')}.`);
  writeFileSync(resolve(out, 'shots.json'), JSON.stringify({ at: new Date().toISOString(), shots: taken }, null, 2));
  await contactSheet(taken.map((t) => ({ name: t.name, file: resolve(out, t.file) })), resolve(out, 'contact-sheet.png'));
}, 120_000);

/** A browser window sized for the shot, signed in with `token`. */
async function windowFor(shot: Shot, token: string): Promise<BrowserContext> {
  const size = shot.screen === 'phone' ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 800 } };
  const context = await browser.newContext({ ...size, deviceScaleFactor: 1 });
  await context.addInitScript((t) => {
    localStorage.setItem('co-mmo.token', t);
  }, token);
  return context;
}

/** Waits until a second passes with the screen nearly the same; false when it never did. */
async function settle(page: Page): Promise<boolean> {
  const until = Date.now() + SETTLE_MS;
  await page.waitForTimeout(1500);
  let last = await page.screenshot();
  while (Date.now() < until) {
    await page.waitForTimeout(1000);
    const now = await page.screenshot();
    if ((await changedShare(last, now)) < STILL) return true;
    last = now;
  }
  return false;
}

async function take(shot: Shot): Promise<Taken> {
  const regionId = shot.region ?? 'sanctum';
  const problems = houseProblems.filter((h) => !shot.page && h.startsWith(`${regionId}:`)).map((h) => `A kit house could not be drawn (${h}).`);
  const def = regionDef(regionId);
  if (!def) throw new Error(`The shot ${shot.name} names a land that doesn't exist: ${regionId}.`);
  const hour = shot.hour ?? 12;
  const weather = shot.weather ?? 'clear';
  const sky = pinnedSky(regionId, def.biome, hour, weather);
  if (typeof sky === 'string') throw new Error(`The shot ${shot.name} can't be taken: ${sky}`);

  seedRandom(hashString(shot.name));
  const world = await shotWorld(root, clientDir, artDir, sky);
  try {
    const { id, token } = owner(world.store);
    const map = generateRegion(def);
    const wanted: Spot = shot.at ? shot.at(map) : map.spawn;
    const spot = shot.built ? wanted : freeSpot(map, wanted);
    if (!spot) throw new Error(`The shot ${shot.name} puts the player inside a wall at ${wanted.x}, ${wanted.y}, with no free tile near.`);
    // Tough, so the land's creatures can't knock the player back to a shrine before the picture.
    const hardy = { ...newCharacter(), level: 30 };
    for (const s of shot.carry ?? []) hardy.inventory.push({ ...s });
    for (const [i, skill] of (shot.skills ?? []).entries()) {
      hardy.abilities.push(skill);
      hardy.hotbar[i] = skill;
    }
    world.store.savePosition(id, spot.x, spot.y, regionId, { ...hardy, hp: maxHp(hardy) }, spot.floor ?? 0);
    if (shot.stash) world.store.saveStash(world.store.accountById(id)!, shot.stash);
    for (const edit of shot.edits?.(map, spot) ?? []) {
      const res = await fetch(`${world.base}/api/world-edits`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ region: regionId, edit, live: true }) });
      if (!res.ok) throw new Error(`The shot ${shot.name} could not lay ${edit.kind}: ${JSON.stringify(await res.json())}`);
    }
    // Older characters first, so the screen lists them in a steady order.
    for (const [i, name] of (shot.characters ?? []).entries()) {
      world.store.addCharacter(world.store.accountById(id)!, name, regionId, { ...startCharacter(RACE_IDS[(i + 1) % RACE_IDS.length]!, CALLING_IDS[(i + 1) % CALLING_IDS.length]!), level: 3 + i * 4 }, 20);
    }

    const context = await windowFor(shot, token);
    let loadTime = '';
    const page = await context.newPage();
    page.on('pageerror', (err) => problems.push(`The page threw: ${err.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`The page logged an error: ${m.text()}`);
    });
    page.on('response', (r) => {
      if (r.status() >= 400 && r.status() !== 401) problems.push(`${r.request().method()} ${new URL(r.url()).pathname} answered ${r.status()}.`);
    });
    if (shot.page) {
      await page.goto(`${world.base}${shot.page}`);
      await page.waitForLoadState('networkidle');
      await page.waitForSelector(shot.ready ?? 'body', { timeout: 20_000 });
    } else {
      const opened = Date.now();
      await page.goto(`${world.base}/`);
      await page.waitForSelector('#game canvas', { timeout: 30_000 });
      const there = await arrived(page, spot);
      loadTime = seconds(opened);
      if (!there) {
        problems.push(`${NEVER_LOADED} The page never showed the player at ${spot.x}, ${spot.y} on floor ${spot.floor ?? 0} within ${ARRIVE_MS / 1000} s: the game was still loading (a busy machine; try SHOTS_ARRIVE_MS) or the server moved them.`);
        console.warn(`${shot.name}: the game never showed the player within ${ARRIVE_MS / 1000} s; this picture may show a half-loaded or dark screen.`);
      }
      if (shot.hideUi) await page.addStyleTag({ content: NO_UI });
    }
    // Pictures load and the light eases in after the page opens; wait until the screen holds still.
    const settling = Date.now();
    const settled = await settle(page);
    console.info(`${shot.name}: ${loadTime ? `loaded in ${loadTime}, ` : ''}settled in ${seconds(settling)}.`);
    if (!settled) problems.push(`The screen was still changing after ${SETTLE_MS / 1000} s; the picture may catch something half drawn.`);
    if (shot.open) await shot.open(page);
    await page.waitForTimeout(500);
    const file = `${shot.name}.png`;
    await page.screenshot({ path: resolve(out, file), fullPage: Boolean(shot.page) });
    await context.close();

    problems.push(...(await pictureProblems(resolve(out, file))));
    let close: string | undefined;
    if (!shot.page) {
      close = `${shot.name}.close.png`;
      await closeUp(resolve(out, file), resolve(out, close));
    }
    return {
      name: shot.name,
      about: shot.about,
      file,
      ...(close ? { close } : {}),
      ...(shot.page ? { page: shot.page } : { region: regionId, hour, weather }),
      screen: shot.screen ?? 'desktop',
      mustSee: shot.mustSee,
      problems,
    };
  } finally {
    await world.close();
  }
}

describe('shots', () => {
  it.each(chosen.map((s) => [s.name, s] as const))('%s', async (_name, shot) => {
    const result = await take(shot);
    taken.push(result);
    // Findings go into shots.json for the report; a shot only fails when it couldn't be taken.
    expect(existsSync(resolve(out, result.file))).toBe(true);
  });
});
