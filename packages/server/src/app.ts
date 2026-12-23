import { readFile } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';
import { TICK_SECONDS, combatRules, type ArtManifest, type PhaseTimings, type SkyConfig, type SoundManifest } from '@co-mmo/shared';
import { Auth, type Mailer } from './auth.ts';
import { World } from './world.ts';
import { Region } from './region.ts';
import { TickProfiler, aggregatePhaseTimings } from './region/profiler.ts';
import { SlowTickBuffer } from './debug/slow-tick-buffer.ts';
import { WorldEditor } from './world-editor.ts';
import { workshopDef } from './workshop-lands.ts';
import { handleWorldEdits } from './world-edit-routes.ts';
import type { Account, Store } from './store.ts';
import { dailyClips, stashSlots } from './settings.ts';
import { AiServices } from './ai/services.ts';
import { shippedChanges } from './art-studio/older-repaints.ts';
import { sceneryClips } from './art-studio/scenery-clips.ts';
import { videoFrames } from './assets/walk-video.ts';
import { sceneryMotions } from './art-studio/scenery-motions.ts';
import { Budget } from './budget.ts';
import { OfflineGod } from './god.ts';
import { OfflineCompiler } from './compiler.ts';
import { Wishes, type WishOptions } from './wishes.ts';
import { Workshop } from './workshop.ts';
import { handleAdmin } from './admin.ts';
import { ProfilerManager, getProfilerConfig } from './debug/profiler-session.ts';
import { LoadMeter } from './load-meter.ts';
import { LiveRules } from './live-rules.ts';
import { Reports } from './reports.ts';
import type { Updater } from './updates.ts';
import { Builds, type BuildOptions } from './builds.ts';
import { BuildingPainter, type BuildingPainterOptions } from './building-painter.ts';
import { WalkPainter } from './walk-painter.ts';
import type { VideoProvider } from './assets/video.ts';
import { ArtJobs } from './art-jobs.ts';
import { RecipeBook } from './art-recipes.ts';
import { ArtStudio } from './art-studio.ts';
import { KitSheets } from './assets/building-kit/kit-sheets.ts';
import { PieceLibrary } from './assets/building-pieces/library.ts';
import { PieceBaker } from './assets/building-pieces/baker.ts';
import { handleKitHouses } from './kit-house-routes.ts';
import { standingHouses } from './assets/building-pieces/house-source.ts';
import { STYLE } from './assets/style-profile.ts';
import { DailyClips, MemoryPaintQueue, nextDailyReset, type PaintQueue } from './paint-queue.ts';
import { SoundMaker } from './sound-maker.ts';
import type { SoundProvider } from './assets/sound.ts';
import type { FinishedSound } from './assets/sound-finish.ts';
import { KeptPaintRequests } from './paint-requests.ts';
import { HandFinder, handAskAbove } from './hand-finder.ts';
import type { Bus } from './bus.ts';
import { RegionServers } from './region-servers.ts';
import { ApiLog, watchFetch } from './api-log.ts';
import { bearer, json, readJson, serveStatic } from './http.ts';
import { handleAccount } from './account-routes.ts';
import { handleCharacters } from './character-routes.ts';
import { Stashes } from './stash.ts';
import { serveArtFile } from './art-files.ts';
import { versionPainted, versionShipped } from './art-versions.ts';
import { openGameSocket } from './game-socket.ts';
import type { NetOptions } from './socket-net.ts';
import { tuningFor } from './region/far.ts';
import { artFileReader, pointSources } from './hand-sources.ts';
import { effectiveSky } from './sky-settings.ts';
import { watchHitboxes } from './art-studio/hitboxes.ts';

export interface AppOptions {
  store: Store;
  /** Public base URL used in invite links, e.g. http://localhost:5173 */
  publicUrl: string;
  /** Built client to serve; omitted in development, where Vite serves it. */
  clientDir?: string;
  /** How often player positions are saved, in ms. */
  autosaveMs?: number;
  /** How often idle connections are pinged, in ms. */
  heartbeatMs?: number;
  /** How the game socket uses the network (socket-net.ts, from .env); everything on when missing. */
  net?: NetOptions;
  /** Prayers and wishes: where art lives, and test overrides. */
  wishes: WishOptions;
  /** Checks GitHub for new commits and pulls them (Owner, God's View). */
  updater?: Updater;
  /** The commit this server runs, so clients can tell it restarted. */
  commit?: string | null;
  /** Building Engine wishes on GitHub: test overrides and where the checkout is. */
  builds?: BuildOptions;
  /** Sign-in by email and Google/GitHub: test overrides for sending email and calling providers. */
  auth?: { mailer?: Mailer; fetch?: typeof fetch };
  /**
   * The art manifest shipped with the client. When set, building art missing
   * from it is painted at start-up with the image model chosen in God's View.
   */
  shippedArt?: string;
  /** The sound manifest shipped with the client (`packages/client/public/sounds/manifest.json`). */
  shippedSounds?: string;
  /** The building kit's texture sheets shipped with the game, one folder per look. */
  kitSheets?: string;
  /** The houses' baked 2D pieces, one folder per look (assets/building-pieces). */
  buildingPieces?: string;
  /** The video model for painting walks; Veo through the Gemini key unless a test says otherwise. */
  videoProvider?: () => VideoProvider | undefined;
  /** Turns a clip into its frames; ffmpeg unless a test says otherwise. */
  videoFrames?: (mp4: Buffer) => Promise<Buffer[]>;
  /** Turns at the image and video models; per-model rate limits unless a test says otherwise. */
  paintQueue?: PaintQueue;
  /** Sound services: ElevenLabs and Lyria from the server's keys unless a test says otherwise. */
  sound?: {
    effects?: () => SoundProvider | undefined;
    music?: () => SoundProvider | undefined;
    shipped?: () => Promise<SoundManifest>;
    finish?: { effect: (raw: Buffer) => Promise<FinishedSound>; music: (raw: Buffer) => Promise<FinishedSound> };
    /** Make missing sounds at start-up (on whenever shipped art is given). */
    start?: boolean;
  };
  /**
   * Messages to and from region servers (Redis when REDIS_URL is set). With
   * it, regions run on whichever region servers are up; without, all here.
   */
  regionBus?: Bus;
  /** Every request to an outside service, for God's View's API Log; kept in memory unless given. */
  apiLog?: ApiLog;
  /** How the sky turns: the length of a day and of each spell of weather (from .env). */
  sky?: SkyConfig;
  /** Server clock function, for tests that freeze or advance time. */
  now?: () => number;
}

export interface App {
  server: Server;
  world: World;
  wishes: Wishes;
  /** Every AI service, chosen from settings and keys. */
  ai: AiServices;
  /** Spending against the month's budget and today's cap. */
  budget: Budget;
  rules: LiveRules;
  reports: Reports;
  builds: Builds;
  auth: Auth;
  /** God's View's Art tab: the painting log and repaint requests. */
  art: ArtStudio;
  /** Where hands and grips are, for held items. */
  hands: HandFinder;
  /** The region servers, when there is a bus to reach them. */
  regionServers?: RegionServers;
  /** How hard this process works. */
  meter: LoadMeter;
  /** Recent slow ticks captured across the fleet. */
  slowTicks: SlowTickBuffer;
  /** Every request sent to an outside service, for God's View's API Log. */
  apiLog: ApiLog;
  /** Resolves once the app listens for region servers. */
  ready: Promise<void>;
  close(): Promise<void>;
}

/** HTTP API, static client, and game WebSocket on one server. */
export function createApp(options: AppOptions): App {
  const { store } = options;
  // Each land is laid out with the world editor's saved changes over it.
  const now = options.now ?? options.wishes?.now ?? Date.now;
  const world = new World(now, Math.random, effectiveSky(options.sky, store.settings.sky), (regionId) => store.worldEdits(regionId).edits);
  world.offlineCreatorXp = (playerId, amount) => store.addCreatorXp(playerId, amount);
  world.seeAcross = options.net?.seeAcross ?? true;
  world.tuning = tuningFor(options.net ?? { compress: true });
  world.combatRules = combatRules(store.settings.combat);
  world.onJournal = (text, playerId) => store.addJournal(text, playerId);
  world.onOwner = (item, name, how) => store.addOwner(item, name, how);
  // Players' bodies outlast a restart (combat decisions, step 3).
  world.onPlayerBody = (body, gone) => store.savePlayerBody(body, gone);
  // One who quit mid-fight is saved where they were once it was over.
  world.onQuit = (place) => store.savePosition(place.id, place.x, place.y, place.regionId, place.character, place.floor);
  // The workshop lands the Owner and Stewards made in the editor.
  for (const land of store.workshopLands()) world.addRegion(workshopDef(land));
  world.restoreBodies(store.playerBodies(now()));
  const env = options.wishes.env ?? process.env;
  // Before anything that sends requests is made, so every one of them is logged.
  const apiLog = options.apiLog ?? ApiLog.memory({ env });
  const unwatchFetch = watchFetch(apiLog);
  const auth = new Auth({ store, publicUrl: options.publicUrl, env, ...options.auth, ...(options.wishes.now ? { now: options.wishes.now } : {}) });
  const rules = new LiveRules(store, world, {
    now: options.wishes.now,
    onPause: (record, reason) => {
      wishes.notifyStewards(`The rule "${record.title}" paused itself: ${reason}`);
      wishes.tellWisher(record, `Your wish "${record.title}" stopped itself after errors. The Stewards have been told.`);
      wishes.changed(record.id);
    },
  });
  world.onEvent = (type, playerId, data) => rules.fire(type, playerId, data);
  // Money first: every paid call below asks the budget and records its cost there.
  const budget = new Budget(store, options.wishes.now);
  // Every picture and clip takes its turn here, within each model's rate limit.
  const paintQueue = options.paintQueue ?? new MemoryPaintQueue();
  // Google caps Veo clips a day without saying so when it refuses, so the game counts its own.
  const clips = new DailyClips({
    cap: () => dailyClips(store.settings),
    madeSince: (model, since) => store.spendSince(since).filter((s) => s.kind === 'video' && s.model === model).length,
  });
  // Every AI service the game uses, chosen from God's View settings and the server's keys.
  const ai = new AiServices({
    settings: () => store.settings,
    env,
    overBudget: () => budget.state().over,
    offlineGod: new OfflineGod(),
    offlineCompiler: new OfflineCompiler(),
    paintQueue,
    clips,
    overrides: {
      ...pick(options.wishes, ['chatModel', 'compilerModel', 'imageProvider', 'judgeModel']),
      ...(options.videoProvider ? { videoProvider: options.videoProvider } : {}),
      ...(options.sound?.effects ? { effects: options.sound.effects } : {}),
      ...(options.sound?.music ? { music: options.sound.music } : {}),
    },
  });
  // The painting log God's View shows, paintings kept across a restart, and what was sent to make each picture.
  const artJobs = new ArtJobs(Date.now, store.kept);
  void artJobs.restore().catch((err: Error) => console.error('The painting log from before the restart could not be read:', err.message));
  const paintRequests = new KeptPaintRequests(store.kept, resolve(options.wishes.artDir, 'paint-requests.json'));
  const recipes = new RecipeBook(options.wishes.artDir, store.kept);
  const wishes = new Wishes(store, world, rules, options.wishes, { ai, budget, artJobs, paintRequests, recipes });
  const slowTicks = new SlowTickBuffer();
  const rulesProfiler = new TickProfiler();
  // Regions run on region servers when there are any (design doc, Scaling without a cap).
  const regionServers = options.regionBus ? new RegionServers(options.regionBus, world, { content: () => wishes.entries(), slowTicks, fastPath: options.net?.fastPath ?? true }) : undefined;
  if (regionServers) world.hosting = regionServers;
  const ready = regionServers ? regionServers.start() : Promise.resolve();
  // How hard this process works, for God's View's Server health tab.
  const meter = new LoadMeter();
  meter.setPhaseBreakdown(() => {
    const sources: { id: string; timings: PhaseTimings }[] = [];
    for (const unit of world.units()) {
      if (unit instanceof Region) {
        sources.push({ id: unit.key, timings: unit.profiler.timings() });
      }
    }
    sources.push({ id: 'gateway', timings: rulesProfiler.timings() });
    return aggregatePhaseTimings(sources);
  });
  meter.setOnSlowTick((totalMs, tickErr) => {
    let slowestRegion: Region | undefined;
    let maxRegionMs = -1;
    let totalPlayers = 0;
    let totalCreatures = 0;
    let totalActiveStatuses = 0;
    const currentPhases: Record<string, number> = { ...rulesProfiler.currentPhases() };

    for (const unit of world.units()) {
      if (unit instanceof Region) {
        const c = unit.counts();
        totalPlayers += c.players;
        totalCreatures += c.creatures;
        totalActiveStatuses += c.activeStatuses;

        const unitPhases = unit.profiler.currentPhases();
        let unitTotal = 0;
        for (const [p, ms] of Object.entries(unitPhases)) {
          currentPhases[p] = Math.round(((currentPhases[p] ?? 0) + ms) * 100) / 100;
          unitTotal += ms;
        }
        if (unitTotal > maxRegionMs) {
          maxRegionMs = unitTotal;
          slowestRegion = unit;
        }
      }
    }

    slowTicks.record({
      at: Date.now(),
      host: 'gateway',
      region: slowestRegion ? slowestRegion.key : 'gateway',
      ...(slowestRegion?.cell ? { cell: { index: slowestRegion.cell.index, count: slowestRegion.cell.count } } : {}),
      totalMs: Math.round(totalMs * 10) / 10,
      phases: currentPhases,
      players: slowestRegion ? slowestRegion.counts().players : totalPlayers,
      creatures: slowestRegion ? slowestRegion.counts().creatures : totalCreatures,
      activeStatuses: slowestRegion ? slowestRegion.counts().activeStatuses : totalActiveStatuses,
      ...(tickErr ? { error: (tickErr as Error).message ?? String(tickErr) } : {}),
    });
  });
  const workshop = new Workshop(store, world, wishes, { anchorDir: options.wishes.anchorDir, artDir: options.wishes.artDir, now: options.wishes.now, ai, budget });
  wishes.restore();
  // Hitboxes chosen in the Art Studio block tiles, so their lands are laid out with them.
  const stopHitboxes = watchHitboxes(world);
  const painterOptions: BuildingPainterOptions = {
    provider: () => ai.image('buildings'),
    overBudget: () => budget.paused(),
    spend: (usd, provider) => budget.spend('image', { provider: provider.id, model: provider.model }, usd),
    anchorDir: options.wishes.anchorDir,
    artDir: options.wishes.artDir,
    shipped: async () => (options.shippedArt ? JSON.parse(await readFile(options.shippedArt, 'utf8')) : {}),
    jobs: artJobs,
    recipes,
  };
  const buildingPainter = new BuildingPainter(painterOptions);
  const walkPainter = new WalkPainter({
    ...painterOptions,
    provider: () => ai.image('walks'),
    video: () => ai.video(),
    spendVideo: (usd, provider) => budget.spend('video', { provider: provider.id, model: provider.model }, usd),
    ...(options.videoFrames ? { toFrames: options.videoFrames } : {}),
    // Pages already open load the new walks without a reload.
    onPainted: (walks) => world.broadcast({ t: 'art', walks }),
  });
  // Sound effects from ElevenLabs and music from Google's Lyria, as chosen in God's View.
  const sounds = new SoundMaker({
    effects: () => ai.effects(),
    music: () => ai.music(),
    overBudget: () => budget.paused(),
    spend: (usd, provider) => budget.spend('sound', { provider: provider.id, model: provider.model }, usd),
    artDir: options.wishes.artDir,
    jobs: artJobs,
    shipped: options.sound?.shipped ?? (async () => (options.shippedSounds ? JSON.parse(await readFile(options.shippedSounds, 'utf8').catch(() => '{}')) : {})),
    ...(options.sound?.finish ? { finish: options.sound.finish } : {}),
  });
  // Buildings first: a building without its picture matters more than a stiff walk.
  if (options.shippedArt) void buildingPainter.start().then(() => walkPainter.start());
  // Sounds use other services, so they are made alongside.
  const makeSounds = options.sound?.start ?? Boolean(options.shippedArt);
  if (makeSounds) void sounds.start();
  /** Paints and makes whatever is still missing, once the budget allows: after today's cap held it back, or the Owner raised a limit. */
  const resumeArt = (): void => {
    if (budget.paused()) return;
    wishes.paintMissing();
    artStudio.resume();
    if (options.shippedArt) void buildingPainter.start().then(() => walkPainter.start());
    if (makeSounds) void sounds.start();
  };
  // A new day (UTC) frees the daily spending cap, and Google's reset (08:00 UTC) frees the day's clips.
  let dayTimer: ReturnType<typeof setTimeout> | undefined;
  const nextDay = (): void => {
    const now = Date.now();
    const midnight = new Date(now);
    midnight.setUTCHours(24, 1, 0, 0);
    const wake = Math.min(midnight.getTime(), nextDailyReset(now) + 60_000);
    dayTimer = setTimeout(() => {
      resumeArt();
      nextDay();
    }, wake - now);
    dayTimer.unref?.();
  };
  nextDay();
  // Kit buildings' texture sheets, and the houses drawn from them for the isometric camera.
  const kitSheets = new KitSheets({ shippedDir: options.kitSheets, dir: resolve(options.wishes.artDir, 'kit-sheets'), style: STYLE.kitTextures });
  const pieces = new PieceLibrary({ shippedDir: options.buildingPieces ?? resolve(options.wishes.artDir, 'building-pieces'), bakedDir: resolve(options.wishes.artDir, 'building-pieces'), url: '/building-pieces' });
  const baker = new PieceBaker({ pieces, sheets: kitSheets, world, dir: resolve(options.wishes.artDir, 'building-pieces') });
  const { houses, close: closeHouses } = standingHouses({ artDir: options.wishes.artDir, pieces, sheets: kitSheets, world, kit3d: () => store.settings.houses?.kit3d === true });
  const artStudio = new ArtStudio({
    store, wishes, ai, budget, buildings: buildingPainter, walks: walkPainter, jobs: artJobs, sounds,
    anchorDir: options.wishes.anchorDir, artDir: options.wishes.artDir, shipped: painterOptions.shipped, requests: paintRequests, recipes,
    // Pictures painted here before the game shipped a newer one are flagged (art-studio/older-repaints.ts).
    ...(options.shippedArt ? { shippedChanged: shippedChanges(dirname(dirname(options.shippedArt))) } : {}),
    readArt: artFileReader(options.wishes.artDir, options.shippedArt),
    sheets: kitSheets,
    lands: () => [...world.regions.values()].map((r) => ({ biome: r.def.biome, map: r.map })),
    // Pages already open load a newly painted normal map without a reload.
    onPainted: (ids) => world.broadcast({ t: 'art', walks: ids }),
  });
  // Held items: where each walker's free hand is and where each weapon or charm is gripped.
  const paintedArt = async (): Promise<ArtManifest> => ({ ...(await wishes.kitManifest()), ...buildingPainter.manifest(), ...(await walkPainter.standingManifest()), ...walkPainter.manifest(), ...(await artStudio.manifest()) });
  // Scenery filmed by the video model (art-studio/scenery-clips.ts), played by the game in the picture's place.
  const filmed = sceneryClips(store, { artDir: options.wishes.artDir, budget, video: () => ai.video(), toFrames: options.videoFrames ?? videoFrames });
  const handFinder = new HandFinder({
    artDir: options.wishes.artDir,
    kept: store.kept,
    model: () => ai.judgeModel(),
    paused: () => budget.paused(),
    spend: (usd, model) => budget.spend('chat', model, usd),
    sources: async () => pointSources(store, await painterOptions.shipped(), await paintedArt(), artFileReader(options.wishes.artDir, options.shippedArt)),
    // A big search (more than one walker's four walks) waits for the Owner's go in Art Studio.
    askAbove: handAskAbove(env.HAND_FINDER_ASK_ABOVE),
  });
  // Looked for after start-up painting, then now and again for what was painted since.
  if (options.shippedArt) void Promise.resolve(buildingPainter.job).then(() => walkPainter.job).then(() => handFinder.start());
  const handTimer = setInterval(() => void handFinder.start(), 5 * 60_000);
  handTimer.unref?.();
  // Paintings a restart cut short are asked for again, behind start-up painting.
  const resuming = paintRequests.resume({
    wish: (request) => wishes.resumePaint(request),
    repaint: (request) => artStudio.repaint(request.asset, request.note, request.references, request.tiles),
    view: (request) => artStudio.paintView(request.walker, request.direction, request.prompt, request.from),
    ways: (request) => artStudio.paintWays(request.walker, request.note, request.references),
    clip: (request) => artStudio.makeClip(request.walker, request.body, request.direction, request.prompt),
    sheet: (request) => artStudio.paintSheet(request.look, request.textures, request.note),
  });
  const reports = new Reports(store, world);
  // The Owner's and Stewards' in-game world editor.
  const worldEditor = new WorldEditor(store, world);
  const builds = new Builds(store, {
    changed: (id) => wishes.changed(id),
    tellWisher: (record, text) => wishes.tellWisher(record, text),
    notifyOwner: (text) => wishes.notifyStewards(text),
    announce: (text) => world.broadcast({ t: 'system', text, at: Date.now() }),
    addWish: (from, title, summary) => wishes.addStep(from, title, summary),
  }, {
    env: options.wishes.env ?? process.env,
    now: options.wishes.now,
    ...(options.updater ? { contains: (sha: string) => options.updater!.contains(sha) } : {}),
    ...options.builds,
  });
  const restoring = builds.restore().catch((err) => console.error('Builds did not restore:', (err as Error).message));
  builds.start();

  const profiler = new ProfilerManager(getProfilerConfig(env));
  if (regionServers) {
    regionServers.onProfileDone = (m) => void profiler.handleProfileDone(m);
  }

  const server = createServer((req, res) => {
    handleHttp(req, res).catch((err) => {
      console.error(err);
      if (!res.headersSent) json(res, 500, { error: 'server_error', message: 'Something went wrong.' });
    });
  });

  async function handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;

    if (await handleAccount(req, res, path, { store, auth, wishes, homeRegion: () => world.home.def.id, publicUrl: options.publicUrl, commit: options.commit, updater: options.updater, authenticate })) return;
    if (await handleCharacters(req, res, path, { store, wishes, world, homeRegion: () => world.home.def.id, authenticate })) return;

    if (await auth.handle(req, res, url, json, readJson, authenticate(req))) return;

    const admin = { store, world, wishes, ai, budget, rules, reports, builds, art: artStudio, hands: handFinder, houses, pieces, baker, resumeArt, clips, kick, updater: options.updater, restarting, env, sky: options.sky, now, json, readJson, meter, slowTicks, apiLog, profiler, ...(regionServers ? { regionServers } : {}) };
    if (await handleAdmin(req, res, path, authenticate(req), admin)) return;

    if (await handleKitHouses(req, res, url, authenticate(req), { world, houses })) return;

    if (await handleWorldEdits(req, res, url, authenticate(req), worldEditor, { ai, budget })) return;

    // Building art and wished biomes' kits painted here, beyond what ships with the game.
    // Their URLs name their versions, so browsers keep them (art-versions.ts).
    if (path === '/api/art' && req.method === 'GET') return json(res, 200, await versionPainted({ ...(await paintedArt()), ...(await filmed.manifest()) }, options.wishes.artDir));
    if (path === '/api/art-shipped' && req.method === 'GET') return json(res, 200, options.shippedArt ? await versionShipped(options.shippedArt) : {});
    // Where hands and grips are in painted pictures, for held items.
    if (path === '/api/art-points' && req.method === 'GET') return json(res, 200, await handFinder.manifest());
    // Scenery that moves, and how (art-studio/scenery-motions.ts).
    if (path === '/api/art-motion' && req.method === 'GET') return json(res, 200, await sceneryMotions(store, budget).all());
    // Sound effects and each land's music, made here.
    if (path === '/api/sounds' && req.method === 'GET') return json(res, 200, await sounds.manifest());
    if (path.startsWith('/api/')) return json(res, 404, { error: 'not_found' });

    if (await serveArtFile(options.wishes.artDir, path, req, res)) return;
    if (req.method === 'GET' && (await pieces.serve(path, res))) return;

    if (options.clientDir && req.method === 'GET') return serveStatic(options.clientDir, path, res, req);
    json(res, 404, { error: 'not_found' });
  }

  function authenticate(req: IncomingMessage): Account | undefined {
    const token = bearer(req);
    return token ? store.accountByToken(token) : undefined;
  }

  /** Disconnects a player who was just suspended. */
  function kick(id: string, reason: string): void {
    socket.kick(id, reason);
  }

  /** Tells every player the world is restarting for an update, and saves. */
  async function restarting(): Promise<void> {
    socket.closeAll(4010, 'The world is updating. Back in a moment.');
    saveAll();
    await store.flush();
  }

  const stashes = new Stashes({ store, world, slots: () => stashSlots(store.settings) });
  const socket = openGameSocket({ server, store, world, wishes, workshop, reports, rules, builds, stashes, heartbeatMs: options.heartbeatMs, ...(options.net ? { net: options.net } : {}) });

  const tickTimer = setInterval(() => meter.tick(() => {
    rulesProfiler.startTick();
    if (!world.isPaused()) {
      world.tick(meter.strain);
      rulesProfiler.measure('rules', () => rules.tick());
    }
  }), TICK_SECONDS * 1000);
  const autosaveTimer = setInterval(() => saveAll(), options.autosaveMs ?? 30_000);

  function saveAll(): void {
    for (const p of world.places()) store.savePosition(p.id, p.x, p.y, p.regionId, p.character, p.floor);
  }

  return {
    server,
    world,
    wishes,
    ai,
    budget,
    rules,
    reports,
    builds,
    auth,
    art: artStudio,
    hands: handFinder,
    meter,
    slowTicks,
    ...(regionServers ? { regionServers } : {}),
    apiLog,
    ready,
    async close() {
      stopHitboxes();
      clearInterval(tickTimer);
      meter.close();
      clearTimeout(dayTimer);
      clearInterval(handTimer);
      options.updater?.stop();
      builds.stop();
      await restoring;
      // Paintings still waiting their turn are kept for the next start rather than waited out.
      await resuming;
      await paintRequests.close();
      paintQueue.close();
      await Promise.allSettled([...builds.jobs]);
      await Promise.allSettled([...wishes.drafts]);
      await buildingPainter.job;
      await walkPainter.job;
      await handFinder.job;
      await sounds.job;
      await Promise.allSettled([...sounds.pending]);
      await artStudio.idle();
      await closeHouses();
      await Promise.allSettled([...wishes.painting]);
      rules.dispose();
      clearInterval(autosaveTimer);
      await Promise.allSettled([...world.pending]);
      saveAll();
      profiler.close();
      await regionServers?.close();
      await socket.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await store.flush();
      unwatchFetch();
      await apiLog.flush();
      await artJobs.flush();
    },
  };
}

/** The keys of `from` that are set, as a new object. */
function pick<T extends object, K extends keyof T>(from: T, keys: K[]): Partial<Pick<T, K>> {
  return Object.fromEntries(keys.filter((k) => from[k] !== undefined).map((k) => [k, from[k]])) as Partial<Pick<T, K>>;
}
