// Scratch probe (never committed to main): one player in the Sanctum, frames read every few seconds from the first picture on.
import { mkdirSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';
import { chromium } from 'playwright';
import { newCharacter } from '@co-mmo/shared';
import { account } from '../test/helpers.ts';
import { playWorld } from './harness.ts';
const root = fileURLToPath(new URL('../../../', import.meta.url));
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const E = process.env, OUT = E.OUT ?? '/tmp/perf/sanctum/out', LONG = Number(E.LONG ?? 90_000);
it('sanctum', async () => {
  mkdirSync(resolve(OUT, '..'), { recursive: true });
  const world = await playWorld({ clientDir: resolve(root, 'packages/client/dist') });
  const who = account(world.store, 'Robo', 'steward');
  world.store.savePosition(who.id, 92.5, 129.5, 'sanctum', newCharacter());
  const browser = await chromium.launch(E.CLOUD ? { executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : { headless: false, args: ['--start-maximized'] });
  const page = await (await browser.newContext({ viewport: { width: 1920, height: 919 } })).newPage();
  await page.addInitScript((t) => { localStorage.setItem('co-mmo.token', t); Object.defineProperty(navigator, 'webdriver', { get: () => false }); }, who.token);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message));
  const t0 = Date.now();
  await page.goto(`${world.base}/`);
  await page.waitForFunction(() => (window as any).scene?.children?.list?.length > 50, undefined, { timeout: 90_000 });
  await page.evaluate(() => { const w = window as any, g = w.scene.game, cb = g.loop.callback; let last = 0; w.__f = []; g.loop.callback = function (...a: any[]) { const s = performance.now(); try { return cb.apply(this, a); } finally { w.__f.push([last ? s - last : 0, performance.now() - s]); last = s; } }; });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  const line = async (label: string) => { const r = await page.evaluate(() => { const w = window as any, f = w.__f.splice(0), n = f.length || 1, sc = w.scene; let maps = 0, mb = 0; for (const t of Object.values<any>(sc.textures.list)) { if (t.dataSource?.length) maps++; for (const s of t.source ?? []) mb += (s.width * s.height * 4) / 1048576; } const sum = (i: number) => f.reduce((a: number, x: number[]) => a + x[i], 0); return { fps: +(1000 * n / sum(0)).toFixed(1), work: +(sum(1) / n).toFixed(1), worst: Math.round(Math.max(0, ...f.map((x: number[]) => x[0]))), over50: f.filter((x: number[]) => x[0] > 50).length, maps, mb: Math.round(mb) }; }); console.log('---', label, Math.round((Date.now() - t0) / 1000) + 's', JSON.stringify(r), 'load', loadavg()[0]!.toFixed(1)); };
  const profile = async (name: string, ms: number) => { await cdp.send('Profiler.start'); await pause(ms); const { profile } = await cdp.send('Profiler.stop'); writeFileSync(`${OUT}-${name}.cpuprofile`, JSON.stringify(profile)); };
  await line('begin');
  let first = true;
  while (Date.now() - t0 < LONG) { if (first && Date.now() - t0 > 15_000) { first = false; await profile('early', 5000); } else await pause(5000); await line('standing'); }
  await profile('late', 5000); await line('standing-profiled');
  await page.keyboard.down('ArrowRight'); await pause(6000); await page.keyboard.up('ArrowRight'); await line('walking');
  const gpu = await page.evaluate(() => { const gl = (window as any).game?.renderer?.gl ?? (window as any).scene.game.renderer.gl; const i = gl.getExtension('WEBGL_debug_renderer_info'); return i && gl.getParameter(i.UNMASKED_RENDERER_WEBGL); });
  await page.screenshot({ path: `${OUT}.jpg`, type: 'jpeg', quality: 60 });
  console.log('--- gpu', gpu, 'page errors', errors.length, errors.slice(0, 3));
  await browser.close();
}, 400_000);
