// Scratch probe (never committed): a big fight, profiled, with one thing at a time taken away to size what it costs.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it } from 'vitest';
import { chromium } from 'playwright';
import { startCharacter } from '@co-mmo/shared';
import { findPath } from './paths.ts';
import { account, app } from '../test/helpers.ts';
import { playWorld } from './harness.ts';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const E = process.env;
const REGION = E.AT_REGION ?? 'frostpeak';
const OUT = E.OUT ?? '/tmp/perf/fight/out';
const PLAYERS = Number(E.PLAYERS ?? 7), MONSTERS = Number(E.MONSTERS ?? 10);
const MS = Number(E.MS ?? 6000), SETTLE = Number(E.SETTLE ?? 90_000), ROUNDS = Number(E.ROUNDS ?? 1);
const ONLY = E.ONLY?.split(',');
const RACES = ['falcon', 'cervid', 'canid', 'feline', 'ursine'];
const CALLINGS = Object.keys((await import('@co-mmo/shared') as any).CALLINGS);
const PEOPLES = Object.keys((await import('@co-mmo/shared') as any).RACES) ?? RACES;

it('fight', async () => {
  const clientDir = resolve(root, 'packages/client/dist');
  if (!existsSync(resolve(clientDir, 'index.html'))) throw new Error('build first');
  mkdirSync(resolve(OUT, '..'), { recursive: true });
  const world = await playWorld({ clientDir });
  const steward = account(world.store, 'Robo', 'steward');
  const make = (i: number) => { const c = startCharacter(PEOPLES[i % PEOPLES.length] as any, CALLINGS[i % CALLINGS.length] as any); return c; };
  const def = (await import('@co-mmo/shared') as any).regionDef(REGION);
  const spawn = (await import('@co-mmo/shared') as any).generateRegion(def).spawn;
  const at = { x: Number(E.AT_X ?? spawn.x), y: Number(E.AT_Y ?? spawn.y) };
  world.store.savePosition(steward.id, at.x, at.y, REGION, make(1));
  const browser = await chromium.launch(E.CLOUD ? { executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : { headless: false, args: ['--start-maximized'] });
  const context = await browser.newContext({ viewport: { width: 1920, height: 919 } });
  await context.addInitScript((t) => { localStorage.setItem('co-mmo.token', t); Object.defineProperty(navigator, 'webdriver', { get: () => false }); }, steward.token);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${world.base}/`);
  await page.waitForSelector('#game canvas', { timeout: 60_000 });
  const bots = [];
  for (let i = 0; i < PLAYERS; i++) bots.push(await world.bot(`Friend ${i + 1}`, { region: REGION, character: make(i) }));
  await pause(6000);
  const s: any = [...(app!.world as any).regions.values()].map((r: any) => r.s).find((x: any) => x?.players?.has(steward.id));
  if (!s) throw new Error('the watched player is in no land');
  s.map.safe = [];
  const me = s.players.get(steward.id);
  Object.assign(me, { x: Math.floor(at.x) + 0.5, y: Math.floor(at.y) + 0.5 }); delete me.to;
  // Free tiles near us that can be walked to, nearest first.
  const free: { x: number; y: number }[] = [];
  for (let r = 2; r <= 6; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || Math.abs(dx - dy) > 9 || (dx + dy) % 2) continue;
    const p = { x: me.x + dx, y: me.y + dy };
    const path = findPath(s.map, { x: me.x, y: me.y, floor: 0 } as any, p as any, 0.3);
    if (path && path.length < 14) free.push(p);
  }
  const deal = free.sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
  const others = [...s.players.values()].filter((p: any) => p !== me) as any[];
  const foes = s.creatures.filter((c: any) => c.respawnAt === null && !c.floor && (c.width ?? 1) === 1).slice(0, MONSTERS);
  const crowd: any[] = []; for (let i = 0; i < Math.max(others.length, foes.length); i++) { if (foes[i]) crowd.push(foes[i]); if (others[i]) crowd.push(others[i]); }
  crowd.forEach((w, i) => { const p = deal[i % deal.length]!; Object.assign(w, { x: p.x, y: p.y, floor: 0 }); delete w.to; });
  const all = [me, ...others];
  foes.forEach((c: any, i: number) => {
    const foe = all[i % all.length];
    Object.assign(c, { home: { x: c.x, y: c.y, floor: 0 }, aggro: foe.info.id, threat: { [foe.info.id]: 1 }, chased: 0, returning: false, asleep: false, fleeing: null, calmUntil: 0, hp: 1e9 });
    c.def = { ...c.def, behavior: 'chase', breakOff: 'edge', damage: 1, active: 'always' };
  });
  let over = false;
  const keep = setInterval(() => { for (const p of all) { p.character.hp = 200; p.character.energy = 100; } for (const c of foes) if (c.respawnAt === null) c.hp = 1e9; }, 200);
  const fights = bots.map(async (b, i) => { while (!over) { await b.fight(() => true, 2500 + i * 300).catch(() => undefined); const a = b.character?.abilities ?? []; if (a.length) b.send({ t: 'ability', ability: a[Math.floor(Math.random() * a.length)]! }); await pause(150); } });
  const mine = (async () => { let i = 0; await page.locator('#game canvas').click({ position: { x: 1400, y: 200 } }).catch(() => {}); while (!over) { await page.keyboard.down(' ').catch(() => {}); await pause(1500); await page.keyboard.press(String((i++ % 3) + 1)).catch(() => {}); const k = ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown'][i % 4]!; await page.keyboard.down(k).catch(() => {}); await pause(350); await page.keyboard.up(k).catch(() => {}); } })();
  console.log('--- fight set: players', all.length, 'monsters', foes.length, foes.map((c: any) => c.def.id ?? c.kind).join(','));

  await page.evaluate(() => {
    const w = window as any, scene = w.scene, game = scene.game, gl = game.renderer.gl;
    const t: Record<string, number> = {}; const f: any = (w.__p = { t, frames: [] as number[], work: [] as number[], gpu: [] as number[], on: false });
    const wrap = (obj: any, name: string, label: string) => { const g = obj?.[name]; if (typeof g !== 'function') return; obj[name] = function (...a: any[]) { const s = performance.now(); try { return g.apply(this, a); } finally { t[label] = (t[label] ?? 0) + performance.now() - s; } }; };
    wrap(game.scene, 'update', 'scenes update'); wrap(game.scene, 'render', 'scenes render'); wrap(scene, 'update', ' world update()'); wrap(scene, 'onSnapshot', ' onSnapshot (between frames)');
    for (const m of ['revealBuildings', 'placeAvatar', 'drawNear']) wrap(scene, m, '  ' + m);
    wrap(scene.sys.displayList, 'depthSort', ' depthSort'); wrap(scene.sys.cameras, 'render', ' cameras render');
    for (const l of scene.events.listeners('prerender')) if (String(l).includes('review')) { scene.events.off('prerender', l); w.__cull = l; w.__cullOn = true; scene.events.on('prerender', () => { if (!w.__cullOn) return; const s = performance.now(); l(); t[' cull+park'] = (t[' cull+park'] ?? 0) + performance.now() - s; }); }
    for (const e of scene.time._active) if (e.loop && e.delay > 60 && e.delay < 100) { const g = e.callback; e.callback = function (...a: any[]) { const s = performance.now(); g.apply(this, a); t[' water repaint'] = (t[' water repaint'] ?? 0) + performance.now() - s; t[' water repaints (count)'] = (t[' water repaints (count)'] ?? 0) + 1; }; }
    const ext = gl.getExtension('EXT_disjoint_timer_query') ?? gl.getExtension('EXT_disjoint_timer_query_webgl2'); f.gpuExt = !!ext;
    const two = typeof gl.createQuery === 'function'; const pend: any[] = [];
    const born = performance.now(); w.__sizes = []; setInterval(() => { const l = w.__sizes, c = game.canvas.width; if (l[l.length - 1]?.[1] !== c) l.push([Math.round((performance.now() - born) / 1000), c]); }, 200);
    const cb = game.loop.callback; let last = 0;
    game.loop.callback = function (...a: any[]) {
      const s = performance.now(); if (f.on && last) f.frames.push(s - last); last = s;
      let q: any; if (ext && f.on && pend.length < 8) { q = two ? gl.createQuery() : ext.createQueryEXT(); two ? gl.beginQuery(ext.TIME_ELAPSED_EXT, q) : ext.beginQueryEXT(ext.TIME_ELAPSED_EXT, q); }
      try { return cb.apply(this, a); } finally {
        if (f.on) f.work.push(performance.now() - s);
        if (q) { two ? gl.endQuery(ext.TIME_ELAPSED_EXT) : ext.endQueryEXT(ext.TIME_ELAPSED_EXT); pend.push(q); }
        while (pend.length) { const p = pend[0]; const ok = two ? gl.getQueryParameter(p, gl.QUERY_RESULT_AVAILABLE) : ext.getQueryObjectEXT(p, ext.QUERY_RESULT_AVAILABLE_EXT); if (!ok) break; pend.shift(); const ns = two ? gl.getQueryParameter(p, gl.QUERY_RESULT) : ext.getQueryObjectEXT(p, ext.QUERY_RESULT_EXT); if (f.on && !gl.getParameter(ext.GPU_DISJOINT_EXT)) f.gpu.push(ns / 1e6); two ? gl.deleteQuery(p) : ext.deleteQueryEXT(p); }
      }
    };
    // Calls to the graphics card, counted only when asked.
    w.__count = async () => { const n: any = {}; const back: any[] = []; let frames = 0;
      for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'bindTexture', 'useProgram', 'bufferSubData', 'bufferData', 'texImage2D', 'texSubImage2D', 'bindFramebuffer', 'uniform1i', 'uniform1f', 'uniform2f', 'uniform3f', 'uniform4f', 'uniform1fv', 'uniform2fv', 'uniform3fv', 'uniform4fv', 'uniform1iv', 'uniformMatrix4fv', 'uniformMatrix3fv']) { const own = Object.prototype.hasOwnProperty.call(gl, k); const g = gl[k]; if (!g) continue; gl[k] = function (...a: any[]) { n[k] = (n[k] ?? 0) + 1; if (k === 'bufferSubData' || k === 'bufferData') n.bytes = (n.bytes ?? 0) + (a[1]?.byteLength ?? a[2]?.byteLength ?? 0); return g.apply(gl, a); }; back.push(() => { if (own) gl[k] = g; else delete gl[k]; }); }
      const pre = () => frames++; game.events.on('prestep', pre); await new Promise((r) => setTimeout(r, 2000)); game.events.off('prestep', pre); for (const b of back) b(); for (const k of Object.keys(n)) n[k] = Math.round(n[k] / frames * 10) / 10; return n; };
    const V: Record<string, { on(): void; off(): void }> = (w.__v = {});
    const each = (fn: (o: any) => void) => { const walk = (l: any[]) => { for (const o of l) { if (o.list) walk(o.list); fn(o); } }; walk(scene.children.list); };
    V.base = { on() {}, off() {} };
    V['no-cull-step'] = { on() { w.__cullOn = false; }, off() { w.__cullOn = true; } };
    let lit: any[] = [];
    V['unlit'] = { on() { lit = []; each((o) => { if (o.lighting) { lit.push(o); o.setLighting(false); } }); }, off() { for (const o of lit) if (o.scene) o.setLighting(true); } };
    let L: any; V['no-lights'] = { on() { L = scene.lights.getLights; scene.lights.getLights = () => []; }, off() { scene.lights.getLights = L; } };
    let sm: any; V['no-shade-sort'] = { on() { sm = scene.sys.displayList.depthSort; scene.sys.displayList.depthSort = () => {}; }, off() { scene.sys.displayList.depthSort = sm; } };
    const hidden: any[] = []; const hide = (o: any) => { if (!o) return; hidden.push([o, o.renderFlags]); o.setVisible = function () { return this; }; o.visible = false; };
    const restore = () => { for (const [o] of hidden) { delete o.setVisible; o.visible = true; } hidden.length = 0; };
    const them = () => [...scene.remotes.values(), ...scene.creatures.values(), ...scene.npcs.values()];
    V['no-labels'] = { on() { for (const r of them()) { hide(r.label); hide(r.bar?.bg); hide(r.bar?.fill); } }, off: restore };
    V['no-others'] = { on() { for (const r of them()) for (const p of [r.body, r.shadow, r.label, r.bar?.bg, r.bar?.fill, r.held?.image, r.offHeld?.image]) hide(p); }, off: restore };
    let up: any; V['no-update'] = { on() { up = scene.sys.sceneUpdate; scene.sys.sceneUpdate = () => {}; }, off() { scene.sys.sceneUpdate = up; } };
    V['no-water-paint'] = { on() { w.__paused = scene.time._active.filter((e: any) => e.loop && e.delay > 60 && e.delay < 100 && !e.paused); for (const e of w.__paused) e.paused = true; }, off() { for (const e of w.__paused) e.paused = false; } };
    let st: any; V['no-hud'] = { on() { st = document.createElement('style'); st.textContent = 'body > *:not(#game){display:none!important}'; document.head.append(st); }, off() { st.remove(); } };
    V['no-atmosphere'] = { on() { const a = scene.atmosphere; w.__atm = a.update; a.update = () => {}; each((o) => { if (o.type === 'ParticleEmitter' && o.visible) hide(o); }); }, off() { scene.atmosphere.update = w.__atm; restore(); } };
    V['half-pixels'] = { on() { const z = scene.cameras.main.zoom; w.__z = z; game.scale.resize(960, 460); game.canvas.style.width = '1920px'; game.canvas.style.height = '919px'; scene.cameras.main.setZoom(z / 2); }, off() { game.scale.resize(1920, 919); game.canvas.style.width = ''; game.canvas.style.height = ''; scene.cameras.main.setZoom(w.__z); } };
    const nodes = () => ['CoMmoLit', 'CoMmoLitFigure', 'CoMmoLitTiles'].map((n) => game.renderer.renderNodes.getNode(n));
    const swap = (name: string, to: string, edit: (a: any) => any) => { const back: any[] = []; return { on() { for (const n of nodes()) { const pm = n.programManager; const a = pm.getAddition(name); if (!a) throw new Error('no ' + name); const b = { ...a, name: to, additions: edit({ ...a.additions }) }; pm.replaceAddition(name, b); back.push(() => pm.replaceAddition(to, a)); } }, off() { for (const b of back.splice(0)) b(); } }; };
    V['lamps4'] = swap('CoMmoLighting', 'CoMmoLighting4', (a) => ({ ...a, fragmentHeader: a.fragmentHeader.replace('index < kMaxLights', 'index < 4') }));
    const reach = (stop: string) => (a: any) => { const h = a.fragmentHeader; const i = h.indexOf('    for (int index'), j = h.indexOf('    // The rim'); return { ...a, fragmentHeader: h.slice(0, i) + `    vec2 here = gl_FragCoord.xy / res;
    for (int index = 0; index < kMaxLights; ++index)
    {
        ${stop}
        vec3 lampDir = vec3(uLights[index].position.xy / res - here, 0.1);
        float far2 = dot(lampDir, lampDir) * uCamera.w * uCamera.w;
        float radius = (uLights[index].radius / res.x * uCamera.w) * uCamera.w;
        if (far2 < radius * radius) light += uLights[index].color * max(dot(normal, normalize(lampDir)), 0.0) * (1.0 - far2 / (radius * radius)) * uLights[index].intensity;
    }

` + h.slice(j) }; };
    V['stop'] = swap('CoMmoLighting', 'CoMmoLightingStop', reach('if (index >= uLightCount) break;'));
    const nest = (lamp: (i: number) => string) => { let b = ''; for (let i = 15; i >= 0; i--) b = `if (uLightCount > ${i}) { ${lamp(i)} ${b} }`; return b; };
    const oneLamp = (i: string) => `{ vec3 lampDir = vec3(uLights[${i}].position.xy / res - here, 0.1); float far2 = dot(lampDir, lampDir) * uCamera.w * uCamera.w; float radius = (uLights[${i}].radius / res.x * uCamera.w) * uCamera.w; if (far2 < radius * radius) light += uLights[${i}].color * max(dot(normal, normalize(lampDir)), 0.0) * (1.0 - far2 / (radius * radius)) * uLights[${i}].intensity; }`;
    const lampsAs = (body: string) => (a: any) => { const h = a.fragmentHeader; const i = h.indexOf('    for (int index'), j = h.indexOf('    // The rim'); return { ...a, fragmentHeader: h.slice(0, i) + 'vec2 here = gl_FragCoord.xy / res;\n' + body + '\n' + h.slice(j) }; };
    V['guard'] = swap('CoMmoLighting', 'CoMmoLightingGuard', lampsAs(`if (uLightCount > 0) { for (int index = 0; index < kMaxLights; ++index) { if (index >= uLightCount) break; ${oneLamp('index')} } }`));
    V['nested'] = swap('CoMmoLighting', 'CoMmoLightingNested', lampsAs(nest((i) => oneLamp(String(i)))));
    V['lamps0'] = swap('CoMmoLighting', 'CoMmoLighting0', (a) => ({ ...a, fragmentHeader: a.fragmentHeader.replace('index < kMaxLights', 'index < 0') }));
    V['flat'] = swap('CoMmoNormalMap', 'CoMmoNormalFlat', (a) => ({ ...a, fragmentProcess: 'vec4 normTex = vec4(0.5, 0.5, 1.0, 1.0); vec3 normal = vec3(0.0, 0.0, 1.0);' }));
    const pics = () => { const l: any[] = []; each((o) => { if (o.type === 'Image') l.push(o); }); return l; };
    const kindHide = (test: (o: any) => boolean) => ({ on() { const l: any[] = []; each((o) => { if (o.visible && test(o)) l.push(o); }); l.forEach(hide); }, off: restore });
    V['no-ground'] = kindHide((o) => o.type === 'TilemapLayer');
    V['no-scenery'] = kindHide((o) => o.type === 'Image' && o.lighting);
    V['no-shadows'] = kindHide((o) => o.type === 'Image' && o.texture.key === 'atmo-contact-shadow');
    V['no-mist'] = kindHide((o) => o.type === 'Image' && /^atmo-(mote|mist)/.test(o.texture.key));
    // Prototypes: every shadow on the ground in one go; scenery sharing one sheet (stood in for by one picture).
    const depths: any[] = []; V['shadows-together'] = { on() { for (const o of pics()) if (o.texture.key === 'atmo-contact-shadow') { depths.push([o, o.depth]); o.setDepth(-499_990); } }, off() { for (const [o, d] of depths.splice(0)) if (o.scene) o.setDepth(d); } };
    const looks: any[] = []; V['one-sheet'] = { on() { for (const o of pics()) if (o.lighting && /^(frostpeak|woods)-(tree|rock)/.test(o.texture.key)) { const k = o.texture.key.split('-')[0] + '-rock'; if (o.texture.key === k) continue; const [w, h] = [o.displayWidth, o.displayHeight]; looks.push([o, o.texture.key, o.scaleX, o.scaleY]); o.setTexture(k); o.setDisplaySize(w, h); } }, off() { for (const [o, k, x, y] of looks.splice(0)) if (o.scene) { o.setTexture(k); o.setScale(x, y); } } };
    V['quarter-area'] = { on() { const sc = game.scale; w.__mode = sc.scaleMode; w.__z2 = scene.cameras.main.zoom; sc.scaleMode = 0; sc.resize(960, 460); game.canvas.style.cssText += ';width:1920px!important;height:919px!important'; scene.cameras.main.setZoom(w.__z2 / 2); }, off() { const sc = game.scale; game.canvas.style.cssText = ''; sc.scaleMode = w.__mode; sc.resize(1920, 919); sc.refresh(); scene.cameras.main.setZoom(w.__z2); } };
    V['sharp75'] = { on() { const sc = game.scale; w.__mode = sc.scaleMode; w.__z2 = scene.cameras.main.zoom; sc.scaleMode = 0; sc.resize(1440, 690); game.canvas.style.cssText += ';width:1920px!important;height:919px!important'; scene.cameras.main.setZoom(w.__z2 * 0.75); }, off() { const sc = game.scale; game.canvas.style.cssText = ''; sc.scaleMode = w.__mode; sc.resize(1920, 919); sc.refresh(); scene.cameras.main.setZoom(w.__z2); } };
    delete V['half-pixels'];
    V['no-render'] = { on() { w.__cr = scene.sys.cameras.render; scene.sys.cameras.render = () => {}; }, off() { delete scene.sys.cameras.render; scene.sys.cameras.render = w.__cr; } };
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable'); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m: any) => [m.name, m.value]));
  const pc = (l: number[], p: number) => { const a = [...l].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(a.length * p))]! : NaN; };
  const avg = (l: number[]) => l.reduce((a, b) => a + b, 0) / (l.length || 1);
  const rows: any[] = [];
  const sample = async (label: string, detail = false, profile = false) => {
    await page.evaluate(() => { const p = (window as any).__p; for (const k of Object.keys(p.t)) p.t[k] = 0; p.frames.length = p.work.length = p.gpu.length = 0; p.on = true; });
    const a = await metrics(); if (profile) await cdp.send('Profiler.start');
    await pause(MS);
    if (profile) { const r = await cdp.send('Profiler.stop'); writeFileSync(`${OUT}-${label}.cpuprofile`, JSON.stringify(r.profile)); }
    const b = await metrics();
    const p: any = await page.evaluate(() => { const p = (window as any).__p; p.on = false; return JSON.parse(JSON.stringify(p)); });
    const n = p.frames.length || 1;
    const per = (k: string) => +(((b[k] as number) - (a[k] as number)) * 1000 / n).toFixed(2);
    const row = { label, fps: +(1000 / avg(p.frames)).toFixed(1), low1: +(1000 / pc(p.frames, 0.99)).toFixed(1), workAvg: +avg(p.work).toFixed(2), workP95: +pc(p.work, 0.95).toFixed(2), gpuAvg: +avg(p.gpu).toFixed(2), gpuP95: +(pc(p.gpu, 0.95) || 0).toFixed(2), script: per('ScriptDuration'), layout: per('LayoutDuration'), style: per('RecalcStyleDuration'), task: per('TaskDuration'), over17: +(p.frames.filter((x: number) => x > 18).length / n).toFixed(2), over50: p.frames.filter((x: number) => x > 50).length };
    console.log('--- canvas', JSON.stringify(await page.evaluate(() => { const g = (window as any).game; return [g.canvas.width, g.canvas.height, (window as any).__sizes]; })));
    rows.push(row); console.log('---', JSON.stringify(row));
    if (detail) console.log(Object.entries(p.t as Record<string, number>).map(([k, v]) => `${(v / n).toFixed(2).padStart(8)} ms  ${k}`).join('\n'));
  };
  await pause(3000);
  await sample('early', true);
  if (E.NOWATER) await page.evaluate(() => { for (const e of (window as any).scene.time._active) if (e.loop && e.delay > 60 && e.delay < 100) e.paused = true; });
  // Light maps finish long after the land shows: wait, saying when they stop coming.
  let had = -1, since = Date.now(); const t0 = Date.now();
  while (Date.now() - t0 < SETTLE) { const m = await page.evaluate(() => { let m = 0; for (const x of Object.values<any>((window as any).scene.textures.list)) if (x.dataSource?.length) m++; return m; }); if (m !== had) { had = m; since = Date.now(); } else if (Date.now() - since > 12_000) break; await pause(2000); }
  console.log('--- light maps', had, 'after', Math.round((Date.now() - t0) / 1000), 's');
  const info = await page.evaluate(() => {
    const w = window as any, scene = w.scene, v = scene.cameras.main.worldView, kinds: any = {}; let total = 0;
    const walk = (l: any[]) => { for (const o of l) { total++; if (o.list) walk(o.list); const drawn = o.visible && !(o.cameraFilter & scene.cameras.main.id); const k = o.type + (o.lighting ? ' lit' : ''); const e = (kinds[k] ??= { all: 0, drawn: 0 }); e.all++; if (drawn) e.drawn++; } }; walk(scene.children.list);
    const inView = (m: Map<string, any>) => [...m.values()].filter((r) => r.body.visible && r.body.x > v.x && r.body.x < v.right && r.body.y > v.y && r.body.y < v.bottom).length;
    const gl = scene.game.renderer.gl; const i = gl.getExtension('WEBGL_debug_renderer_info');
    const keys: any = {}; const walk2 = (l: any[]) => { for (const o of l) { if (o.list) walk2(o.list); if (o.type === 'Image' && o.visible && !(o.cameraFilter & scene.cameras.main.id)) keys[o.texture.key] = (keys[o.texture.key] ?? 0) + 1; } }; walk2(scene.children.list);
    const plain: any = {}, words: any = {}; const walk3 = (l: any[]) => { for (const o of l) { if (o.list) walk3(o.list); if (!o.visible || o.cameraFilter & scene.cameras.main.id) continue; if (o.type === 'Image') { const k = (o.lighting ? 'lit ' : 'plain ') + o.texture.key; plain[k] = (plain[k] ?? 0) + 1; } if (o.type === 'Text') words[o.text] = (words[o.text] ?? 0) + 1; } }; walk3(scene.children.list);
    w.__top = { images: Object.entries<number>(plain).sort((a, b) => b[1] - a[1]).slice(0, 14), words: Object.entries<number>(words).sort((a, b) => b[1] - a[1]).slice(0, 25) };
    return { ...w.__top, gpu: i && gl.getParameter(i.UNMASKED_RENDERER_WEBGL), gpuTimer: w.__p.gpuExt, listed: total, kinds, imageTextures: Object.keys(keys).length, playersInView: inView(scene.remotes) + 1, monstersInView: inView(scene.creatures), npcsInView: inView(scene.npcs), lights: scene.lights.lights.length, lightsInView: scene.lights.visibleLights, land: scene.landName?.(scene.welcome.region.def.id), canvas: [scene.game.canvas.width, scene.game.canvas.height], textures: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) };
  });
  console.log('--- scene', JSON.stringify(info));
  console.log('--- calls a frame', JSON.stringify(await page.evaluate(() => (window as any).__count())));
  await page.screenshot({ path: `${OUT}.jpg`, type: 'jpeg', quality: 70 });
  const names = ONLY ?? await page.evaluate(() => Object.keys((window as any).__v));

  for (let r = 0; r < ROUNDS; r++) {
    for (const n of names) {
      const e = await page.evaluate((n) => { try { for (const k of n.split('+')) (window as any).__v[k].on(); return ''; } catch (x) { return String(x); } }, n); if (e) console.log('--- could not', n, e);
      await pause(700); await sample(n, (n === 'base' && r === 0) || (n.split('+').length > 3 && r === 0)); if (r === 0 && /sheet|shadows-t/.test(n)) console.log('--- calls with', n, JSON.stringify(await page.evaluate(() => (window as any).__count())));
      await page.evaluate((n) => { for (const k of n.split('+').reverse()) try { (window as any).__v[k].off(); } catch {} }, n); await pause(500);
    }
    await sample('base-again');
  }
  await sample('profiled', true, true);
  writeFileSync(`${OUT}.json`, JSON.stringify({ info, rows }, null, 1));
  console.log('--- page errors', errors.length, [...new Set(errors)].slice(0, 4));
  over = true; clearInterval(keep); await Promise.race([Promise.all([...fights, mine]), pause(5000)]);
  await browser.close();
}, 1_500_000);
