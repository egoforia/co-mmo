import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  combatRules,
  DEFAULT_SKY,
  type SkyConfig,
  ITEMS,
  TURNED,
  WishError,
  engineModId,
  fitOf,
  guideTiles,
  isFacing,
  movingArt,
  skyWords,
  wishProgress,
  type Role,
  ISO_WAYS,
  type IsoWay,
  type AngleReferenceType,
  type AngleTargetType,
  MOST_STASH_SLOTS,
} from '@co-mmo/shared';
import { DEFAULT_MODELS, KEY_ENV, type ProviderId } from './ai/chat.ts';
import { buildingsOverview } from './art-buildings.ts';
import type { KitHouses } from './assets/building-kit/kit-houses.ts';
import { askGod } from './god.ts';
import { knownMusicModels, soundUsd } from './assets/sound.ts';
import { knownVideoModels, videoUsd } from './assets/video.ts';
import { DEFAULT_REPLICATE_VIDEO_MODEL, replicateToken } from './assets/replicate.ts';
import { DEFAULT_REPLICATE_IMAGE_MODEL } from './assets/replicate-image.ts';
import { estimateImageUsd, knownImageModels } from './assets/wish-art.ts';
import type { LiveRules } from './live-rules.ts';
import type { Reports } from './reports.ts';
import { type Account, type Store } from './store.ts';
import { handleSky } from './sky-settings.ts';
import { ART_USES, DEFAULT_BUILDS, DEFAULT_DAILY_USD, MOST_CHARACTERS, dailyClips, DEFAULT_WORKSHOP, maxCharacters, stashSlots, soundSettings, styleCheckSettings, videoSettings, type BuildSettings, type ModelChoice, type Settings, type SoundSettings, type StyleCheckSettings } from './settings.ts';
import type { Builds } from './builds.ts';
import type { DailyClips } from './paint-queue.ts';
import { ArtRequestError, type ArtAsk, type ArtStudio } from './art-studio.ts';
import { isUnprocessable } from './walk-painter.ts';
import type { HandFinder } from './hand-finder.ts';
import { HAND_VIEWS, type Facing, type HandView } from './assets/points.ts';
import type { Updater } from './updates.ts';
import type { Wishes } from './wishes.ts';
import type { AiServices } from './ai/services.ts';
import type { Budget } from './budget.ts';
import type { World } from './world.ts';
import type { LoadMeter } from './load-meter.ts';
import { perfView } from './perf.ts';
import { hostStatus, type RegionServers } from './region-servers.ts';
import type { SlowTickBuffer } from './debug/slow-tick-buffer.ts';
import type { ApiLog, ApiLogFilter } from './api-log.ts';
import { lootOverview } from './loot-admin.ts';
import { Region } from './region.ts';
import { startRegionRecording, stopRegionRecording, getActiveRecording } from './debug/region-recorder.ts';
import { combatLogger, type CombatLogger } from './region/combat-logger.ts';
import { ProfilerManager, getProfilerManager } from './debug/profiler-session.ts';

export interface AdminContext {
  store: Store;
  world: World;
  wishes: Wishes;
  /** The AI models chosen in God's View. */
  ai: AiServices;
  /** Spending against the month's budget and today's cap. */
  budget: Budget;
  rules: LiveRules;
  reports: Reports;
  builds: Builds;
  /** Combat log recorder for balance debugging (Stewards & Owner). */
  combatLogger?: CombatLogger;
  /** The Art tab: painting log, repaints and walks (Owner). */
  art?: ArtStudio;
  /** Where hands and grips are found in pictures, for held items (Owner). */
  hands?: HandFinder;
  /** The kit houses drawn for buildings, for the Art tab's Buildings page (Owner). */
  houses?: KitHouses;
  /** Paints and makes what is missing, now that a limit was raised. */
  resumeArt?(): void;
  /** Video clips made since Google's daily reset, against the day's cap. */
  clips?: DailyClips;
  /** Disconnects a player now (after a suspension). */
  kick(id: string, reason: string): void;
  /** Pulls main and restarts the game; absent in tests. */
  updater?: Updater;
  /** Disconnects everyone with a "the world is updating" notice and saves. */
  restarting(): Promise<void>;
  env: Record<string, string | undefined>;
  /** How hard this process (the gateway) works. */
  meter: LoadMeter;
  /** Recent slow ticks captured across the fleet (Owner). */
  slowTicks?: SlowTickBuffer;
  /** The region servers, when REDIS_URL lets them join; absent when every region runs here. */
  regionServers?: RegionServers;
  /** Every request sent to an outside service (Owner). */
  apiLog?: ApiLog;
  /** CPU profiler and heap snapshot manager (Owner). */
  profiler?: ProfilerManager;
  /** The sky `.env` asked for, under what the Sky tab saves. */
  sky?: SkyConfig;
  /** The server clock. */
  now?: () => number;
  json(res: ServerResponse, status: number, body: unknown): void;
  readJson(req: IncomingMessage): Promise<Record<string, unknown> | null>;
}

const PROVIDERS: ProviderId[] = ['gemini', 'anthropic', 'openai', 'offline'];

/**
 * God's View API (design doc, God's View). The Owner sees everything;
 * Stewards see the world, the wish queue, the content log and players, but
 * not AI keys or the budget. Returns false when the path is not an admin one.
 */
export async function handleAdmin(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  account: Account | undefined,
  ctx: AdminContext,
): Promise<boolean> {
  if (!path.startsWith('/api/admin/')) return false;
  const { store, world, wishes, rules, reports, builds, json } = ctx;
  const profiler = ctx.profiler ?? getProfilerManager(ctx.env);
  if (!account) return json(res, 401, { error: 'unauthorized' }), true;
  if (account.suspended) return json(res, 403, { error: 'suspended', message: 'Your account is suspended.' }), true;
  if (account.role === 'player') return json(res, 403, { error: 'forbidden', message: "God's View is for Stewards and the Owner." }), true;
  const owner = account.role === 'owner';
  const ownerOnly = () => (owner ? false : (json(res, 403, { error: 'forbidden', message: 'Only the Owner can do that.' }), true));
  const route = path.slice('/api/admin/'.length);
  const method = req.method ?? 'GET';
  const cLogger = ctx.combatLogger ?? combatLogger;

  const inspectMatch = route.match(/^inspect\/([^/]+)\/(player|creature)\/([^/]+)$/);
  if (inspectMatch && method === 'GET') {
    const [, regionId, kind, id] = inspectMatch;
    const isSse = req.headers.accept?.includes('text/event-stream');
    if (isSse) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });
      const sendInspection = async () => {
        try {
          const inspection = await world.inspect(regionId, kind as 'player' | 'creature', id);
          if (inspection) {
            res.write(`data: ${JSON.stringify(inspection)}\n\n`);
          }
        } catch {
          // ignore disconnect
        }
      };
      await sendInspection();
      const timer = setInterval(() => void sendInspection(), 100);
      req.on('close', () => clearInterval(timer));
      return true;
    }

    const inspection = await world.inspect(regionId, kind as 'player' | 'creature', id);
    if (!inspection) return json(res, 404, { error: 'not_found', message: 'Entity not found.' }), true;
    return json(res, 200, inspection), true;
  }

  if (route === 'combat-log' && method === 'GET') {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const region = url.searchParams.get('region') || undefined;
    const entity = url.searchParams.get('entity') || undefined;
    const events = cLogger.events({ region, entity });
    return json(res, 200, {
      events,
      status: cLogger.status(),
    }), true;
  }

  if (route === 'combat-log/toggle' && method === 'POST') {
    const body = await ctx.readJson(req);
    const enabled = body?.enabled === true;
    if (enabled) {
      const region = typeof body?.region === 'string' && body.region ? body.region : undefined;
      const entity = typeof body?.entity === 'string' && body.entity ? body.entity : undefined;
      const maxEvents = typeof body?.maxEvents === 'number' ? body.maxEvents : undefined;
      const maxDurationMs = typeof body?.maxDurationMs === 'number' ? body.maxDurationMs : undefined;
      cLogger.enable({ region, entity, maxEvents, maxDurationMs });
    } else {
      cLogger.disable();
    }
    return json(res, 200, { ok: true, status: cLogger.status() }), true;
  }

  if (route === 'combat-log/export' && method === 'GET') {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const region = url.searchParams.get('region') || undefined;
    const entity = url.searchParams.get('entity') || undefined;
    const payload = cLogger.exportJson({ region, entity });
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="combat-log.json"',
    });
    res.end(payload);
    return true;
  }

  if (route === 'combat-log/clear' && method === 'POST') {
    cLogger.clear();
    return json(res, 200, { ok: true, status: cLogger.status() }), true;
  }

  if (route === 'overview' && method === 'GET') {
    const regions = [...world.regions.values()].map((r) => ({
      id: r.def.id,
      name: r.def.name,
      biome: r.def.biome,
      at: r.def.at,
      ...(r.def.wild ? { wisher: r.def.wild.wisher, danger: r.def.wild.danger } : {}),
      sky: (({ phase, weather }) => skyWords(phase, weather))(world.skyOver(r.def)),
      width: r.map.width,
      height: r.map.height,
      players: r.playerIds().map((id) => ({ id, name: r.nameOf(id), ...r.position(id), level: r.character(id)?.level })),
      creatures: r.creatureIds().map((id) => { const c = r.creature(id); return c ? { id, ...c } : undefined; }).filter(Boolean),
      npcs: r.map.npcs.map((n) => ({ name: n.name, x: n.x, y: n.y })),
      landmarks: r.map.landmarks.map((l) => ({ asset: l.asset, x: l.x, y: l.y })),
    }));
    const content = wishes.entries();
    return json(res, 200, {
      you: { name: account.name, role: account.role },
      regions,
      online: regions.reduce((n, r) => n + r.players.length, 0),
      recent: content.filter((c) => c.status === 'granted').slice(-10).reverse(),
      queue: content.filter((c) => c.status === 'pending').length,
      reports: reports.open().length,
      rules: content.filter((c) => c.status === 'granted' && c.definition?.kind === 'rule').length,
      budget: owner ? ctx.budget.state() : null,
      update: owner ? updateSummary(ctx.updater) : null,
      building: store.content.filter((c) => c.build && ['queued', 'building', 'fixing', 'review', 'merged'].includes(c.build.state)).length,
    }), true;
  }

  if (route === 'content' && method === 'GET') {
    const records = [...store.content].reverse().map((r) => ({
      ...r,
      progress: wishProgress(r),
      ...(r.build?.issue ? { mod: engineModId(r.build.issue.number) } : {}),
      usd: owner ? r.usd : undefined,
      // What each picture cost is the Owner's to see, like the wish's total.
      ...(r.artPrompts && !owner ? { artPrompts: Object.fromEntries(Object.entries(r.artPrompts).map(([k, { usd: _u, ...p }]) => [k, p])) } : {}),
      live: r.status === 'granted' && r.definition?.kind === 'rule' ? rules.status(r.id) ?? null : undefined,
    }));
    return json(res, 200, { content: records }), true;
  }

  const contentAction = route.match(/^content\/([\w-]+)\/(rollback|review|paint|revise|rule|build|off|on|undo)$/);
  if (contentAction && method === 'POST') {
    const [, id, action] = contentAction;
    const record = store.contentById(id!);
    if (!record) return json(res, 404, { error: 'not_found' }), true;
    if (action === 'rollback') {
      if (record.build) return json(res, 409, { error: 'code_change', message: 'This wish changed the game\'s code. Use Undo on the Mods tab: the coding agent takes the change out and the Owner merges it.' }), true;
      const done = wishes.rollback(id!);
      return json(res, done ? 200 : 409, done ? { ok: true } : { error: 'not_granted', message: 'Only a granted wish can be rolled back.' }), true;
    }
    if (action === 'off' || action === 'on') {
      const done = wishes.switchOff(id!, action === 'off', account);
      return json(res, typeof done === 'string' ? 409 : 200, typeof done === 'string' ? { error: 'cannot_switch', message: done } : { ok: true }), true;
    }
    if (action === 'undo') {
      if (!record.build) {
        const done = wishes.rollback(id!);
        return json(res, done ? 200 : 409, done ? { ok: true } : { error: 'not_granted', message: 'Only a granted wish can be undone.' }), true;
      }
      // A code change comes out the way it came in: a change the coding agent builds and the Owner merges.
      const undo = wishes.undoCode(id!, account);
      if (typeof undo === 'string') return json(res, 409, { error: 'cannot_undo', message: undo }), true;
      if (owner) await builds.queue(undo.id);
      else wishes.notifyStewards(`${account.name} asks to undo "${record.title}". The Owner can approve it on the Wishes tab.`);
      return json(res, 200, { ok: true, undo: undo.id, queued: owner }), true;
    }
    if (action === 'review') {
      if (record.tier === 'engine' && ownerOnly()) return true;
      const body = await ctx.readJson(req);
      const done = await wishes.review(id!, body?.approve === true);
      if ('error' in done) return json(res, 409, done), true;
      // An approved Engine wish goes to the coding agent.
      if (record.tier === 'engine' && done.record.status === 'approved') {
        await builds.queue(id!, typeof body?.note === 'string' ? body.note : undefined, body?.allowCore === true);
      }
      return json(res, 200, { ok: true, status: store.contentById(id!)?.status, build: store.contentById(id!)?.build?.state }), true;
    }
    if (action === 'build') {
      // Send a Major wish to be built as code, queue an approved one, or try a failed build again.
      if (ownerOnly()) return true;
      const body = await ctx.readJson(req);
      const note = typeof body?.note === 'string' ? body.note : undefined;
      const allowCore = body?.allowCore === true;
      if (record.build?.state === 'failed') {
        const done = await builds.retry(id!, note);
        return json(res, done ? 200 : 409, done ? { ok: true, build: done.build?.state } : { error: 'not_failed' }), true;
      }
      const sendable = (record.status === 'pending' && (record.tier === 'major' || record.tier === 'engine')) || (record.status === 'approved' && !record.build);
      if (!sendable) return json(res, 409, { error: 'not_buildable', message: 'Only a Major or Engine wish that is not built yet can be sent to be built.' }), true;
      const done = await builds.queue(id!, note, allowCore);
      if (record.status === 'pending') wishes.tellWisher(record, `Your wish "${record.title}" was approved. It will be built into the game, and you will hear when it is live.`);
      return json(res, 200, { ok: true, build: done?.build?.state }), true;
    }
    if (action === 'revise') {
      if (record.status !== 'pending' || record.tier !== 'major') return json(res, 409, { error: 'not_major', message: 'Only a Major wish waiting for review can have a rule drafted.' }), true;
      const body = await ctx.readJson(req);
      const note = typeof body?.note === 'string' ? body.note : '';
      const job = wishes.draft(id!, note);
      return json(res, 202, { ok: true, drafting: Boolean(job) }), true;
    }
    if (action === 'rule') {
      const body = await ctx.readJson(req);
      const done = rules.setPaused(id!, body?.paused === true, `Paused by ${account.name}.`);
      if (done) wishes.changed(id!);
      return json(res, done ? 200 : 409, done ? { ok: true } : { error: 'not_live', message: 'This rule is not running.' }), true;
    }
    // A Steward or the Owner may reword one picture's prompt before it is painted again; a plain repaint is the Owner's.
    const body = await ctx.readJson(req);
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 4000) : '';
    const picture = typeof body?.picture === 'string' ? body.picture : '';
    if (!prompt && ownerOnly()) return true;
    if (prompt && !record.artPrompts?.[picture]) return json(res, 409, { error: 'no_prompt', message: 'Only a picture that was painted before can be repainted with new words.' }), true;
    const job = wishes.paint(record, owner, prompt ? { [picture]: prompt } : {}, picture || undefined);
    return json(res, job ? 202 : 409, job ? { ok: true } : { error: 'no_image_provider', message: 'Nothing can be painted now: no image model is set, or this month\'s budget is spent.' }), true;
  }

  if (route === 'players' && method === 'GET') {
    const players = store.accounts.map((a) => {
      const region = world.regionOf(a.id);
      const c = region?.character(a.id) ?? a.character;
      return {
        id: a.id,
        name: a.name,
        role: a.role,
        online: Boolean(region),
        region: region?.def.name ?? null,
        level: c?.level ?? 1,
        favor: c?.favor ?? null,
        createdAt: a.createdAt,
        invitedBy: a.invitedBy ? store.accountById(a.invitedBy)?.name ?? null : null,
        // A second or later character on someone's account: whose sign-in plays it.
        characterOf: a.mainId ? store.mainOf(a).name : null,
        suspended: a.suspended ? { ...a.suspended, by: store.accountById(a.suspended.by)?.name ?? 'someone' } : null,
      };
    });
    return json(res, 200, { players, you: account.id, yours: store.charactersOf(account).map((a) => a.id), maxCharacters: maxCharacters(store.settings), stashSlots: stashSlots(store.settings) }), true;
  }

  // How many characters one account may have (docs/characters.md), and how big its shared stash is (docs/stash.md).
  if (route === 'players/limit' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    let next = store.settings;
    if (body?.maxCharacters !== undefined) {
      const max = Math.floor(Number(body.maxCharacters));
      if (!(max >= 1 && max <= MOST_CHARACTERS)) return json(res, 400, { error: 'invalid', message: `Choose a number of characters from 1 to ${MOST_CHARACTERS}.` }), true;
      next = { ...next, characters: { max } };
    }
    if (body?.stashSlots !== undefined) {
      const slots = Math.floor(Number(body.stashSlots));
      if (!(slots >= 1 && slots <= MOST_STASH_SLOTS)) return json(res, 400, { error: 'invalid', message: `Choose a stash size from 1 to ${MOST_STASH_SLOTS} slots.` }), true;
      next = { ...next, stash: { slots } };
    }
    store.updateSettings(next);
    return json(res, 200, { ok: true, maxCharacters: maxCharacters(next), stashSlots: stashSlots(next) }), true;
  }

  const suspend = route.match(/^players\/([\w-]+)\/suspend$/);
  if (suspend && method === 'POST') {
    const target = store.accountById(suspend[1]!);
    if (!target) return json(res, 404, { error: 'not_found' }), true;
    // Stewards can suspend players; only the Owner can suspend a Steward. Nobody suspends the Owner.
    if (target.role === 'owner' || store.mainOf(target).id === store.mainOf(account).id || (target.role === 'steward' && !owner)) {
      return json(res, 403, { error: 'forbidden', message: target.role === 'steward' ? 'Only the Owner can suspend a Steward.' : 'You cannot suspend this account.' }), true;
    }
    const body = await ctx.readJson(req);
    if (body?.suspend === true) {
      const reason = typeof body.reason === 'string' ? body.reason.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
      store.setSuspended(target.id, { by: account.id, at: Date.now(), reason });
      ctx.kick(target.id, `You were suspended${reason ? `: ${reason}` : ''}.`);
    } else {
      store.setSuspended(target.id, null);
    }
    return json(res, 200, { ok: true }), true;
  }

  // Who holds an item, in their bag or worn, as last saved (the holdings table).
  if (route === 'holders' && method === 'GET') {
    const item = new URL(req.url ?? '', 'http://x').searchParams.get('item')?.trim() ?? '';
    if (!item) return json(res, 400, { error: 'no_item', message: 'Say which item to look for.' }), true;
    const holders = (await store.holders(item)).map((h) => ({ ...h, name: store.accountById(h.accountId)?.name ?? 'someone' }));
    return json(res, 200, { item, holders }), true;
  }

  if (route === 'reports' && method === 'GET') {
    const list = [...store.reports].sort((a, b) => Number(b.status === 'open') - Number(a.status === 'open') || b.at - a.at).slice(0, 200);
    const named = list.map((r) => (r.closed ? { ...r, closed: { ...r.closed, by: store.accountById(r.closed.by)?.name ?? 'someone' } } : r));
    return json(res, 200, { reports: named }), true;
  }

  const closeReport = route.match(/^reports\/([\w-]+)\/close$/);
  if (closeReport && method === 'POST') {
    const body = await ctx.readJson(req);
    const status = body?.status === 'resolved' ? 'resolved' : 'dismissed';
    const action = typeof body?.action === 'string' && body.action.trim() ? body.action.trim().slice(0, 200) : status === 'resolved' ? 'handled' : 'no action';
    const done = reports.close(closeReport[1]!, account.id, status, action);
    return json(res, done ? 200 : 409, done ? { ok: true } : { error: 'not_open', message: 'This report is already closed.' }), true;
  }

  const role = route.match(/^players\/([\w-]+)\/role$/);
  if (role && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const next = body?.role;
    if (next !== 'steward' && next !== 'player') return json(res, 400, { error: 'bad_role' }), true;
    const target = store.accountById(role[1]!);
    if (!target || target.role === 'owner') return json(res, 404, { error: 'not_found' }), true;
    store.setRole(target.id, next as Role);
    world.sendTo(target.id, {
      t: 'god',
      say: next === 'steward' ? 'You are named a Steward of this world. Keep it kind.' : 'You are no longer a Steward. Thank you for your care.',
    });
    return json(res, 200, { ok: true }), true;
  }

  if (route === 'ai' && method === 'GET') {
    if (ownerOnly()) return true;
    const video = { ...videoSettings(store.settings, ctx.env), dailyClips: dailyClips(store.settings) };
    const clips = video.provider === 'gemini' && ctx.clips ? ctx.clips.used(video.model) : undefined;
    return json(res, 200, {
      ai: { ...store.settings.ai, video, sound: soundSettings(store.settings, ctx.env), styleCheck: styleCheckSettings(store.settings) },
      providers: PROVIDERS.map((id) => ({
        id,
        keySet: id === 'offline' || Boolean(ctx.env[KEY_ENV[id as Exclude<ProviderId, 'offline'>]]),
        keyName: id === 'offline' ? null : KEY_ENV[id as Exclude<ProviderId, 'offline'>],
        defaultModel: DEFAULT_MODELS[id],
      })),
      imageKeySet: Boolean(ctx.env.GEMINI_API_KEY),
      replicateKeySet: Boolean(replicateToken(ctx.env)),
      ...(clips ? { clipsToday: { count: clips.count, resetsAt: clips.resetsAt } } : {}),
      effectsKeySet: Boolean(ctx.env.ELEVENLABS_API_KEY),
      // Every key the game can use, whether it is set, and what it is for; never the key itself.
      keys: [
        { name: 'GEMINI_API_KEY', set: Boolean(ctx.env.GEMINI_API_KEY), for: 'Google: the God, pictures, walk videos (Veo) and music (Lyria)' },
        { name: 'ANTHROPIC_API_KEY', set: Boolean(ctx.env.ANTHROPIC_API_KEY), for: 'Anthropic Claude for the God' },
        { name: 'OPENAI_API_KEY', set: Boolean(ctx.env.OPENAI_API_KEY), for: 'OpenAI or a compatible service for the God' },
        { name: 'ELEVENLABS_API_KEY', set: Boolean(ctx.env.ELEVENLABS_API_KEY), for: 'ElevenLabs sound effects' },
        { name: 'REPLICATE_API_TOKEN', set: Boolean(replicateToken(ctx.env)), for: 'Replicate: pictures (any owner/name model) and walk videos (Wan); REPLICATE_API_KEY works too' },
      ],
      // Models with a known price, offered in each picker; any other name can still be typed.
      catalog: {
        image: knownImageModels().map((model) => ({ model, usd: estimateImageUsd(model), per: 'picture' })),
        video: knownVideoModels().map((model) => ({ model, usd: videoUsd(model, { mimeType: 'video/mp4', data: Buffer.alloc(0), seconds: 8 }), per: '8-second clip' })),
        music: knownMusicModels().map((model) => ({ model, usd: soundUsd(model, { seconds: 30 }), per: 'track' })),
        effects: [{ model: 'eleven_text_to_sound_v2', usd: soundUsd('eleven_text_to_sound_v2', { seconds: 1 }), per: 'second of sound' }],
      },
    }), true;
  }

  if (route === 'ai' && method === 'PUT') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const god = body?.god === undefined ? store.settings.ai.god : modelChoice(body?.god);
    if (!god) return json(res, 400, { error: 'bad_model', message: 'Choose a provider and model for the God.' }), true;
    const fallback = body?.fallback === undefined ? store.settings.ai.fallback : body.fallback ? modelChoice(body.fallback) : null;
    const compiler = body?.compiler === undefined ? store.settings.ai.compiler : body.compiler ? modelChoice(body.compiler) : null;
    const img = body?.image as Record<string, unknown> | undefined;
    let image: Settings['ai']['image'];
    if (img === undefined) {
      image = store.settings.ai.image ?? { provider: 'none', model: '' };
    } else {
      image = img?.provider && img.provider !== 'none'
        ? { provider: String(img.provider), model: typeof img.model === 'string' && img.model.trim() ? img.model.trim().slice(0, 80) : img.provider === 'replicate' ? DEFAULT_REPLICATE_IMAGE_MODEL : 'gemini-2.5-flash-image' }
        : { provider: 'none', model: '' };
      // Each kind of art may name its own image model; blank uses the main one.
      const uses = (img?.uses ?? {}) as Record<string, unknown>;
      const chosen = Object.fromEntries(ART_USES.flatMap((u) => (typeof uses[u] === 'string' && (uses[u] as string).trim() ? [[u, (uses[u] as string).trim().slice(0, 80)]] : [])));
      if (image.provider !== 'none' && Object.keys(chosen).length) image.uses = chosen;
    }
    const vid = body?.video as Record<string, unknown> | undefined;
    const video: Settings['ai']['video'] = vid === undefined ? videoSettings(store.settings, ctx.env)
      : vid?.provider && vid.provider !== 'none' ? { provider: String(vid.provider), model: typeof vid.model === 'string' && vid.model.trim() ? vid.model.trim().slice(0, 80) : vid.provider === 'replicate' ? DEFAULT_REPLICATE_VIDEO_MODEL : 'veo-3.1-lite-generate-preview' }
      : { provider: 'none', model: '' };
    // Google's daily clip cap for the key, which the game stops at rather than finding out from refusals.
    const clipsADay = vid?.dailyClips === undefined || vid.dailyClips === '' ? dailyClips(store.settings) : Number(vid.dailyClips);
    if (!(Number.isInteger(clipsADay) && clipsADay >= 0 && clipsADay <= 1000)) {
      return json(res, 400, { error: 'bad_daily_clips', message: 'Clips a day must be a whole number from 0 to 1000.' }), true;
    }
    if (video) video.dailyClips = clipsADay;
    const sound = soundChoice(body?.sound, soundSettings(store.settings, ctx.env));
    const styleCheck = styleCheckChoice(body?.styleCheck, styleCheckSettings(store.settings));
    store.updateSettings({ ...store.settings, ai: { god, fallback, compiler, image, video, sound, styleCheck } });
    // A raised clip limit lets walks held back today be made now.
    ctx.resumeArt?.();
    return json(res, 200, { ok: true }), true;
  }

  if (route === 'ai/test' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const prompt = typeof body?.prompt === 'string' ? body.prompt.slice(0, 400) : '';
    if (!prompt) return json(res, 400, { error: 'empty' }), true;
    try {
      let usd = 0;
      const { reply, model } = await askGod(
        ctx.ai.godModels(),
        { playerName: account.name, role: account.role, favor: 0, regionName: 'the Sanctum', biome: 'Sanctum', nearby: [], recentWishes: [] },
        [{ role: 'user', content: prompt }],
        (r, m) => {
          usd += r.usd;
          ctx.budget.spend('chat', m, r.usd, account.id);
        },
      );
      return json(res, 200, { provider: model.provider, model: model.model, reply, usd }), true;
    } catch (err) {
      return json(res, 502, { error: 'model_failed', message: (err as Error).message }), true;
    }
  }

  if (route === 'builds' && method === 'GET') {
    if (ownerOnly()) return true;
    return json(res, 200, { settings: builds.settings, connection: builds.connection(), today: builds.buildsToday() }), true;
  }

  if (route === 'builds' && method === 'PUT') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const next = buildSettings(body);
    if (!next) return json(res, 400, { error: 'bad_builds', message: 'Builds per day must be 0 to 20, and the cost per build $0 to $50.' }), true;
    store.updateSettings({ ...store.settings, builds: next });
    void builds.pump();
    return json(res, 200, { ok: true }), true;
  }

  if (route === 'builds/sync' && method === 'POST') {
    if (ownerOnly()) return true;
    await builds.sync();
    return json(res, 200, { ok: true, connection: builds.connection() }), true;
  }

  // The Art tab: every picture, the painting log, and paid repaints, all the Owner's.
  if (route.startsWith('art') && ctx.art) {
    if (ownerOnly()) return true;
    if (route === 'art' && method === 'GET') return json(res, 200, await ctx.art.overview()), true;
    if (route === 'art/assets' && method === 'GET') return json(res, 200, { assets: await ctx.art.assets(world.people()) }), true;
    // Where pictures meet the ground, for the Studio's auto-centre (art-studio/auto-fit.ts): free, no model asked.
    if (route === 'art/measure' && method === 'POST') {
      const body = await ctx.readJson(req);
      const assets = Array.isArray(body?.assets) ? body.assets.filter((a): a is string => typeof a === 'string').slice(0, 200) : [];
      return json(res, 200, { measures: await ctx.art.measure(assets) }), true;
    }
    // How a picture sits on its tiles (asset-fit.ts): moved and trimmed in the Studio, or put back where it was painted.
    if (route === 'art/fit' && (method === 'POST' || method === 'DELETE')) {
      const body = await ctx.readJson(req);
      // Putting the picture back keeps the tiles it blocks and its light; they are put back with their own buttons.
      const now = typeof body?.asset === 'string' ? fitOf(body.asset) : undefined;
      const fit = method === 'DELETE'
        ? { asset: body?.asset, offset: [0, 0], ...(now?.blocks ? { blocks: now.blocks } : {}), ...(now?.light ? { light: now.light } : {}) }
        : { asset: body?.asset, offset: body?.offset, scale: body?.scale, blocks: body?.blocks, light: body?.light };
      try {
        const record = wishes.setFit({ id: account.id, name: account.name }, fit);
        return json(res, 200, { ok: true, id: record.id }), true;
      } catch (err) {
        if (!(err instanceof WishError)) throw err;
        return json(res, 400, { error: 'invalid', message: err.message }), true;
      }
    }
    if (route === 'art/hands' && method === 'GET') return json(res, 200, { questions: (await ctx.hands?.questions()) ?? [], mirrored: (await ctx.hands?.mirrored()) ?? {} }), true;
    // What the hand finder is doing, for the Art tab's "Finding hands" line.
    if (route === 'art/hands/status' && method === 'GET') return json(res, 200, (await ctx.hands?.status()) ?? { running: false, done: 0, total: 0, waiting: 0 }), true;
    if (route === 'art/buildings' && method === 'GET') return json(res, 200, { buildings: await buildingsOverview(world, ctx.houses) }), true;
    if (route === 'art/jobs' && method === 'GET') return json(res, 200, { jobs: ctx.art.jobs(), budget: ctx.budget.state() }), true;
    if (route === 'art/queue' && method === 'GET') return json(res, 200, await ctx.art.upNext.list()), true;
    if (route === 'art/director' && method === 'GET') return json(res, 200, await ctx.art.director.overview()), true;
    const body = method === 'POST' ? await ctx.readJson(req) : null;
    const note = typeof body?.note === 'string' ? body.note : '';
    // The Owner's own words in place of a prompt, for a walk's standing picture or clip.
    const prompt = typeof body?.prompt === 'string' && body.prompt.trim() ? body.prompt : undefined;
    // The pictures a walk's standing picture is painted from: the approved picture and standing pictures by way.
    const from = Array.isArray(body?.from) ? body.from.filter((f): f is string => typeof f === 'string' && (f === 'approved' || isFacing(f))) : undefined;
    // The walker whose isometric ways to paint; none paints every walker's.
    const walker = typeof body?.walker === 'string' && body.walker ? body.walker : undefined;
    // A building sheet's textures to paint again; none paints the whole sheet.
    const textures = Array.isArray(body?.textures) ? body.textures.filter((t): t is string => typeof t === 'string').slice(0, 20) : [];
    // Custom reference images sent along to guide the painter.
    const references = Array.isArray(body?.references) ? body.references.filter((r): r is string => typeof r === 'string' && r.trim().length > 0) : undefined;
    // The tiles a footprint guide shows, picked in the paint review in place of the picture's own footprint.
    const tiles = guideTiles(body?.tiles);
    // Each paid request is one of these; the Owner reviews it, then approves exactly that.
    const asks: Record<string, () => ArtAsk> = {
      'art/paint': () => ({ kind: 'paint', asset: String(body?.asset ?? ''), note, ...(references ? { references } : {}), ...(tiles ? { tiles } : {}) }),
      'art/paint-group': () => ({ kind: 'group', group: String(body?.group ?? '') }),
      'art/sound': () => ({ kind: 'sound', sound: String(body?.sound ?? ''), note }),
      'art/view': () => ({ kind: 'view', walker: String(body?.walker ?? ''), direction: String(body?.direction ?? '') as Facing, ...(prompt ? { prompt } : {}), ...(from ? { from } : {}) }),
      'art/ways': () => ({ kind: 'ways', ...(walker ? { walker } : {}), ...(note ? { note } : {}), ...(prompt ? { prompt } : {}), ...(references ? { references } : {}) }),
      'art/clip': () => ({ kind: 'clip', walker: String(body?.walker ?? ''), body: String(body?.body ?? 'two-legged'), direction: String(body?.direction ?? '') as Facing, ...(prompt ? { prompt } : {}) }),
      'art/normal': () => ({ kind: 'normal', asset: String(body?.asset ?? ''), ...(prompt ? { prompt } : {}) }),
      'art/sheet': () => ({ kind: 'sheet', look: String(body?.look ?? ''), textures, note }),
    };
    try {
      if (route === 'art/reference' && method === 'POST') {
        const ref = await ctx.art.saveReference({
          dataUrl: typeof body?.dataUrl === 'string' ? body.dataUrl : undefined,
          url: typeof body?.url === 'string' ? body.url : undefined,
          name: typeof body?.name === 'string' ? body.name : undefined,
        });
        return json(res, 201, ref), true;
      }
      if (route === 'art/reference-defaults' && method === 'GET') {
        const params = new URL(req.url ?? '', 'http://x').searchParams;
        const preview = params.has('refs') ? (params.get('refs') ?? '').split(',').filter(Boolean) : undefined;
        return json(res, 200, await ctx.art.references.defaults(params.get('asset') ?? '', preview)), true;
      }
      if (route === 'art/reference-defaults' && method === 'POST') {
        // The references a picture's repaints start from; none puts back its recipe's.
        const refs = Array.isArray(body?.references) ? (body.references as unknown[]).map(String) : undefined;
        await ctx.art.references.save(String(body?.asset ?? ''), refs);
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/review' && method === 'POST') {
        const ask = asks[`art/${String(body?.what ?? '')}`];
        if (!ask) return json(res, 400, { error: 'bad_request', message: 'There is nothing like that to review.' }), true;
        return json(res, 200, await ctx.art.review(ask())), true;
      }
      if (asks[route] && method === 'POST') await ctx.art.approved(asks[route]!(), body?.approved);
      if (route === 'art/paint' && method === 'POST') {
        const done = await ctx.art.repaint(String(body?.asset ?? ''), note, references, tiles);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/paint-group' && method === 'POST') {
        const done = await ctx.art.repaintGroup(String(body?.group ?? ''));
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/normal' && method === 'POST') {
        const done = await ctx.art.paintNormal(String(body?.asset ?? ''), prompt);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/sheet' && method === 'POST') {
        const done = await ctx.art.paintSheet(String(body?.look ?? ''), textures, note);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/normal-drop' && method === 'POST') {
        await ctx.art.dropNormal(String(body?.asset ?? ''));
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/restore' && method === 'POST') {
        await ctx.art.restore(String(body?.asset ?? ''), String(body?.version ?? ''));
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/restore-walk' && method === 'POST') {
        await ctx.art.restoreWalk(String(body?.walker ?? ''), String(body?.direction ?? ''), String(body?.version ?? ''));
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/view' && method === 'POST') {
        const done = await ctx.art.paintView(String(body?.walker ?? ''), String(body?.direction ?? ''), prompt, from);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/ways' && method === 'POST') {
        const done = await ctx.art.paintWays(walker, note, references);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/clip' && method === 'POST') {
        const done = await ctx.art.makeClip(String(body?.walker ?? ''), String(body?.body ?? 'two-legged'), String(body?.direction ?? ''), prompt);
        return json(res, 202, { ok: true, ...done }), true;
      }
      if (route === 'art/adopt-denied-walk' && method === 'POST') {
        const done = await ctx.art.adoptDeniedClip(String(body?.walker ?? ''), String(body?.body ?? 'two-legged'), String(body?.direction ?? ''), Boolean(body?.retry));
        return json(res, 200, { ok: done }), true;
      }
      if (route === 'art/angle-prompt' && method === 'POST') {
        const walker = String(body?.walker ?? '');
        const sourceDirection = String(body?.sourceDirection ?? '') as IsoWay;
        const targetDirection = String(body?.targetDirection ?? '') as IsoWay;
        if (!ISO_WAYS.includes(sourceDirection) || !ISO_WAYS.includes(targetDirection)) {
          return json(res, 400, { error: 'bad_request', message: 'Source and target direction must be one of the four isometric ways.' }), true;
        }
        if (sourceDirection === targetDirection) {
          return json(res, 400, { error: 'bad_request', message: 'Target direction must be one of the other 3 isometric angles.' }), true;
        }
        const referenceType = (body?.referenceType === 'clip' ? 'clip' : 'standing') as AngleReferenceType;
        const targetType = (body?.targetType === 'clip' ? 'clip' : 'standing') as AngleTargetType;
        const resPrompt = ctx.art.anglePrompt({
          walker,
          sourceDirection,
          targetDirection,
          referenceType,
          targetType,
          body: typeof body?.body === 'string' ? body.body : undefined,
        });
        return json(res, 200, { ok: true, ...resPrompt }), true;
      }
      if (route === 'art/restore-view' && method === 'POST') {
        await ctx.art.restoreView(String(body?.walker ?? ''), String(body?.direction ?? ''), String(body?.version ?? ''));
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/hands/question' && method === 'POST') {
        const facing = String(body?.facing ?? '');
        if (!ctx.hands || !(HAND_VIEWS as readonly string[]).includes(facing)) return json(res, 400, { error: 'bad_request', message: 'There is no question like that.' }), true;
        await ctx.hands.setQuestion(facing as HandView, typeof body?.prompt === 'string' ? body.prompt : '');
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/hands/mirror' && method === 'POST') {
        const [from, to] = [String(body?.from ?? ''), String(body?.to ?? '')];
        const [a, b] = [movingArt(from), movingArt(to)];
        const frame = Number.isInteger(body?.frame) ? (body!.frame as number) : undefined;
        const fromFrame = Number.isInteger(body?.fromFrame) ? (body!.fromFrame as number) : undefined;
        const side = body?.side === 'right' || body?.side === 'left' || body?.side === 'both' ? body.side : undefined;
        const allowAnyWay = body?.allowAnyWay === true || frame !== undefined || side !== undefined;
        if (!ctx.hands || !a || !b || a.noun === 'stand' || a.look !== b.look || a.noun !== b.noun || (!allowAnyWay && TURNED[a.facing] !== b.facing)) {
          return json(res, 400, { error: 'bad_request', message: 'Hands can only be mirrored between the same character\'s walks, runs or attacks facing opposite ways.' }), true;
        }
        try {
          await ctx.hands.mirror(from, to, frame !== undefined || side !== undefined ? { frame, fromFrame, side } : undefined);
          return json(res, 200, { ok: true }), true;
        } catch (err) {
          return json(res, 409, { error: 'art_refused', message: (err as Error).message }), true;
        }
      }
      if (route === 'art/hands/set' && method === 'POST') {
        const id = typeof body?.id === 'string' ? body.id.trim() : '';
        if (!ctx.hands || !id) return json(res, 400, { error: 'bad_request', message: 'Name the animation or item whose points to set.' }), true;
        await ctx.hands.setPoints(id, {
          ...(Number.isInteger(body?.frame) ? { frame: body!.frame as number } : {}),
          ...('right' in (body ?? {}) ? { right: body?.right as [number, number] | null } : {}),
          ...('left' in (body ?? {}) ? { left: body?.left as [number, number] | null } : {}),
          ...(Array.isArray(body?.hands) ? { hands: body!.hands as ([number, number] | null)[] } : {}),
          ...(Array.isArray(body?.leftHands) ? { leftHands: body!.leftHands as ([number, number] | null)[] } : {}),
          ...('grip' in (body ?? {}) ? { grip: body?.grip as [number, number] | null } : {}),
        });
        const points = (await ctx.hands.manifest())[id] ?? {};
        return json(res, 200, { ok: true, id, points }), true;
      }
      if (route === 'art/hands/find' && method === 'POST') {
        const ids = Array.isArray(body?.ids) ? body.ids.filter((x): x is string => typeof x === 'string').slice(0, 20) : [];
        const frame = Number.isInteger(body?.frame) ? (body!.frame as number) : undefined;
        if (!ctx.hands || !ids.length) return json(res, 400, { error: 'bad_request', message: 'Pick a walk or a frame to look at again.' }), true;
        try {
          return json(res, 200, { ok: true, looked: await ctx.hands.findAgain(ids, frame) }), true;
        } catch (err) {
          return json(res, 409, { error: 'art_refused', message: (err as Error).message }), true;
        }
      }
      if (route === 'art/queue' && method === 'POST') {
        const action = String(body?.action ?? '');
        if (action === 'add' && body?.ask && typeof body.ask === 'object') {
          const item = await ctx.art.upNext.add(body.ask as ArtAsk, {
            label: typeof body.label === 'string' ? body.label : undefined,
            category: typeof body.category === 'string' ? body.category : undefined,
            estimateUsd: typeof body.estimateUsd === 'number' ? body.estimateUsd : undefined,
            harmonized: body.harmonized === true,
          });
          return json(res, 200, { ok: true, item, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'add' && Array.isArray(body?.items)) {
          for (const raw of body.items) {
            if (!raw || typeof raw !== 'object') continue;
            const entry = raw as Record<string, unknown>;
            const target = typeof entry.targetId === 'string' ? entry.targetId : String(entry.asset ?? '');
            const k = typeof entry.kind === 'string' ? entry.kind : 'paint';
            const ask: ArtAsk =
              entry.ask && typeof entry.ask === 'object'
                ? (entry.ask as ArtAsk)
                : k === 'paint-group' || k === 'group'
                  ? { kind: 'group', group: target }
                  : k === 'view'
                    ? { kind: 'view', walker: target, direction: (typeof entry.direction === 'string' ? entry.direction : 'front-left') as Facing }
                    : k === 'ways'
                      ? { kind: 'ways', ...(target && target !== 'all' ? { walker: target } : {}) }
                      : k === 'clip'
                        ? {
                            kind: 'clip',
                            walker: target,
                            body: typeof entry.body === 'string' ? entry.body : 'two-legged',
                            direction: (typeof entry.direction === 'string' ? entry.direction : 'front-left') as Facing,
                          }
                        : k === 'sound'
                          ? { kind: 'sound', sound: target }
                          : k === 'normal'
                            ? { kind: 'normal', asset: target }
                            : k === 'sheet'
                              ? { kind: 'sheet', look: target }
                              : { kind: 'paint', asset: target };
            await ctx.art.upNext.add(ask, {
              label: typeof entry.label === 'string' ? entry.label : undefined,
              category: typeof entry.category === 'string' ? entry.category : undefined,
              estimateUsd: typeof entry.estimateUsd === 'number' ? entry.estimateUsd : undefined,
              harmonized: entry.harmonized === true,
            });
          }
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'remove') {
          await ctx.art.upNext.remove(String(body?.id ?? ''));
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'reorder') {
          if (Array.isArray(body?.ids)) {
            await ctx.art.upNext.reorder(body.ids.map(String));
          } else if (typeof body?.id === 'string' && typeof body?.toIndex === 'number') {
            const current = (await ctx.art.upNext.list()).items.map((i) => i.id);
            const fromIdx = current.indexOf(body.id);
            if (fromIdx >= 0) {
              current.splice(fromIdx, 1);
              current.splice(Math.max(0, Math.min(current.length, body.toIndex)), 0, body.id);
              await ctx.art.upNext.reorder(current);
            }
          }
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'update') {
          await ctx.art.upNext.update(String(body?.id ?? ''), {
            ...(typeof body?.note === 'string' ? { note: body.note } : {}),
            ...(typeof body?.prompt === 'string' ? { prompt: body.prompt } : {}),
            ...(typeof body?.harmonized === 'boolean' ? { harmonized: body.harmonized } : {}),
            ...(typeof body?.harmonizedPrompt === 'string' ? { harmonizedPrompt: body.harmonizedPrompt } : {}),
            ...(Array.isArray(body?.references) ? { references: body.references.map(String) } : {}),
            ...(typeof body?.label === 'string' ? { label: body.label } : {}),
          });
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'clear' || action === 'clear-done') {
          await ctx.art.upNext.clear();
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'pause') {
          ctx.art.upNext.pause();
          return json(res, 200, { ok: true, ...(await ctx.art.upNext.list()) }), true;
        }
        if (action === 'run' || action === 'run-next' || action === 'run-all') {
          const count = action === 'run-next' ? 1 : typeof body?.count === 'number' ? body.count : undefined;
          const resRun = await ctx.art.upNext.runNext(ctx.art, count);
          return json(res, 200, { ok: true, ...resRun, ...(await ctx.art.upNext.list()) }), true;
        }
        return json(res, 400, { error: 'bad_request', message: 'Unknown queue action.' }), true;
      }
      if (route === 'art/director' && method === 'POST') {
        const action = String(body?.action ?? '');
        if (action === 'harmonize') {
          const resH = await ctx.art.director.harmonizeBrief({
            asset: typeof body?.asset === 'string' ? body.asset : undefined,
            kind: typeof body?.kind === 'string' ? body.kind : undefined,
            biome: typeof body?.biome === 'string' ? body.biome : undefined,
            fashionStyle: typeof body?.fashionStyle === 'string' ? body.fashionStyle : undefined,
            note: typeof body?.note === 'string' ? body.note : undefined,
            prompt: typeof body?.prompt === 'string' ? body.prompt : undefined,
          });
          return json(res, 200, { ok: true, ...resH }), true;
        }
        if (action === 'audit') {
          const assets = Array.isArray(body?.assets) ? body.assets.map(String) : undefined;
          const resA = await ctx.art.director.auditAssets(assets);
          return json(res, 200, { ok: true, ...resA, overview: await ctx.art.director.overview() }), true;
        }
        if (action === 'consult') {
          const question = typeof body?.question === 'string' ? body.question : '';
          if (!question.trim()) return json(res, 400, { error: 'bad_request', message: 'Ask the AI Art Director a question.' }), true;
          const assets = Array.isArray(body?.assets) ? body.assets.map(String) : [];
          const resC = await ctx.art.director.consult(question, assets);
          return json(res, 200, { ok: true, ...resC, overview: await ctx.art.director.overview() }), true;
        }
        if (action === 'style-bible' || action === 'update-bible') {
          const updated = await ctx.art.director.updateStyleBible((body ?? {}) as Parameters<typeof ctx.art.director.updateStyleBible>[0]);
          return json(res, 200, { ok: true, ...updated }), true;
        }
        return json(res, 400, { error: 'bad_request', message: 'Unknown Art Director action.' }), true;
      }
      if (route === 'art/restore-sound' && method === 'POST') {
        await ctx.art.restoreSound(String(body?.sound ?? ''), String(body?.version ?? ''));
        return json(res, 200, { ok: true }), true;
      }
      if (route === 'art/sound' && method === 'POST') {
        const done = await ctx.art.sound(String(body?.sound ?? ''), note);
        return json(res, 202, { ok: true, ...done }), true;
      }
    } catch (err) {
      if (err instanceof ArtRequestError) return json(res, 409, { error: 'art_refused', message: err.message }), true;
      if (isUnprocessable(err)) return json(res, 422, { error: 'validation_failed', message: (err as Error).message }), true;
      throw err;
    }
  }

  if (route === 'budget' && method === 'GET') {
    if (ownerOnly()) return true;
    const spend = store.spendThisMonth(Date.now());
    const byKind: Record<string, number> = {};
    const byPlayer: Record<string, number> = {};
    const byProvider: Record<string, number> = {};
    let estimatedUsd = 0;
    for (const s of spend) {
      const kind = s.sample ? 'sample' : s.kind;
      byKind[kind] = (byKind[kind] ?? 0) + s.usd;
      byProvider[providerName(s.provider)] = (byProvider[providerName(s.provider)] ?? 0) + s.usd;
      if (s.estimate) estimatedUsd += s.usd;
      const name = s.playerId ? store.accountById(s.playerId)?.name ?? 'unknown' : 'system';
      byPlayer[name] = (byPlayer[name] ?? 0) + s.usd;
    }
    return json(res, 200, { ...ctx.budget.state(), byKind, byPlayer, byProvider, estimatedUsd, calls: spend.length, workshop: store.settings.workshop ?? DEFAULT_WORKSHOP }), true;
  }

  if (route === 'budget' && method === 'PUT') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const monthlyUsd = Number(body?.monthlyUsd);
    const warnUsd = Number(body?.warnUsd);
    if (!(monthlyUsd >= 0 && monthlyUsd <= 10_000) || !(warnUsd >= 0 && warnUsd <= monthlyUsd)) {
      return json(res, 400, { error: 'bad_budget', message: 'The warning must be between 0 and the ceiling.' }), true;
    }
    const dailyUsd = body?.dailyUsd === undefined ? store.settings.budget.dailyUsd ?? DEFAULT_DAILY_USD : Number(body.dailyUsd);
    if (!(dailyUsd >= 0 && dailyUsd <= monthlyUsd)) {
      return json(res, 400, { error: 'bad_daily', message: 'The daily cap must be between 0 and the monthly ceiling.' }), true;
    }
    // Workshop samples are paid painting, so their switch sits with the budget.
    const sampleFavor = Number(body?.sampleFavor ?? DEFAULT_WORKSHOP.sampleFavor);
    if (!(Number.isInteger(sampleFavor) && sampleFavor >= 0 && sampleFavor <= 10)) {
      return json(res, 400, { error: 'bad_sample_favor', message: 'A sample costs 0 to 10 Favor.' }), true;
    }
    store.updateSettings({ ...store.settings, budget: { monthlyUsd, warnUsd, dailyUsd }, workshop: { samples: body?.samples === true, sampleFavor } });
    // A raised limit lets what was held back be painted now.
    ctx.resumeArt?.();
    return json(res, 200, { ok: true }), true;
  }

  // Sky tab: the Owner sets how the sky turns; the Owner and Stewards set the hour or a land's weather now.
  if (await handleSky(req, res, route, account, { store, world, env: ctx.sky ?? DEFAULT_SKY, now: ctx.now ?? Date.now, json, readJson: ctx.readJson })) return true;

  // Combat page (Owner): how fights play, for every region.
  if (route === 'combat' && method === 'GET') {
    if (ownerOnly()) return true;
    return json(res, 200, { rules: ctx.world.combatRules }), true;
  }

  if (route === 'combat' && method === 'PUT') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const rules = combatRules({ ...ctx.world.combatRules, ...(body?.bodiesBlockShots === undefined ? {} : { bodiesBlockShots: body.bodiesBlockShots === true }) });
    store.updateSettings({ ...store.settings, combat: rules });
    ctx.world.combatRules = rules;
    return json(res, 200, { ok: true, rules }), true;
  }

  // API Log (Owner): every request sent to an outside service, filtered.
  if (route === 'api-log' && method === 'GET' && ctx.apiLog) {
    if (ownerOnly()) return true;
    return json(res, 200, ctx.apiLog.query(apiLogFilter(new URL(req.url ?? '/', 'http://localhost').searchParams))), true;
  }
  const apiCall = route.match(/^api-log\/([0-9a-f]+)$/);
  if (apiCall && method === 'GET' && ctx.apiLog) {
    if (ownerOnly()) return true;
    const call = await ctx.apiLog.get(apiCall[1]!);
    return call ? json(res, 200, call) : json(res, 404, { error: 'not_found', message: 'That request is no longer in the log.' }), true;
  }

  // Server health (Owner): where each region runs and how hard each host works.
  const hosts = () => (ctx.regionServers ? ctx.regionServers.status(ctx.meter.load()) : hostStatus(world, ctx.meter.load()));
  if (route === 'servers' && method === 'GET') {
    if (ownerOnly()) return true;
    const servers = ctx.regionServers;
    return json(res, 200, {
      hosts: hosts(),
      regionServers: Boolean(servers),
      store: store.label,
      now: Date.now(),
      slowTicks: ctx.slowTicks?.list() ?? [],
      profileRetention: profiler.getRetentionPolicy(),
      profiles: await profiler.listProfiles(),
      activeProfile: profiler.getActiveStatus().profile,
      isDev: process.env.NODE_ENV !== 'production',
      paused: world.isPaused(),
    }), true;
  }

  // Clears recorded slow ticks (Owner).
  if (route === 'servers/slow-ticks/clear' && method === 'POST') {
    if (ownerOnly()) return true;
    ctx.slowTicks?.clear();
    return json(res, 200, { ok: true, message: 'Cleared slow ticks.' }), true;
  }

  // Starts recording a CPU profile or taking a heap snapshot (Owner).
  if (route === 'servers/profile' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const host = typeof body?.host === 'string' && body.host ? body.host : 'gateway';
    const kind = body?.kind === 'heap' ? 'heap' : 'cpu';
    const durationSeconds = typeof body?.durationSeconds === 'number' && body.durationSeconds > 0
      ? body.durationSeconds
      : (kind === 'cpu' ? 10 : 0);

    try {
      const active = await profiler.startProfile({ host, kind, durationSeconds }, ctx.regionServers);
      return json(res, 200, { started: true, profile: active }), true;
    } catch (err: any) {
      if (err.code === 'already_recording') {
        return json(res, 409, { error: 'already_recording', message: 'A profile is already being recorded.' }), true;
      }
      if (err.code === 'no_server') {
        return json(res, 404, { error: 'no_server', message: 'That region server is not running.' }), true;
      }
      return json(res, 500, { error: 'profiler_error', message: err.message || 'Failed to start profile.' }), true;
    }
  }

  // Checks the active recording status (Owner).
  if (route === 'servers/profile/status' && method === 'GET') {
    if (ownerOnly()) return true;
    return json(res, 200, profiler.getActiveStatus()), true;
  }

  // Downloads a recorded .cpuprofile or .heapsnapshot file (Owner).
  const profileDownloadMatch = route.match(/^servers\/profile\/([^/]+)$/);
  if (profileDownloadMatch && method === 'GET') {
    if (ownerOnly()) return true;
    const id = decodeURIComponent(profileDownloadMatch[1]!);
    const file = await profiler.getProfileFile(id);
    if (!file) return json(res, 404, { error: 'not_found', message: 'Profile not found.' }), true;
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="${file.filename}"`,
      'Content-Length': file.sizeBytes,
    });
    const stream = fs.createReadStream(file.filePath);
    stream.pipe(res);
    return true;
  }

  // Deletes a recorded profile file (Owner).
  if (profileDownloadMatch && method === 'DELETE') {
    if (ownerOnly()) return true;
    const id = decodeURIComponent(profileDownloadMatch[1]!);
    const deleted = await profiler.deleteProfile(id);
    if (!deleted) return json(res, 404, { error: 'not_found', message: 'Profile not found.' }), true;
    return json(res, 200, { deleted: true, id }), true;
  }

  // The performance overlay (Stewards and the Owner): how the server running your part of the world keeps up.
  if (route === 'perf' && method === 'GET') return json(res, 200, perfView(world, account.id, hosts())), true;

  // Moves a region to another host, or sets it up again where it is (a restart).
  if (route === 'servers/move' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const id = typeof body?.region === 'string' ? body.region : '';
    const region = world.region(id);
    if (!region) return json(res, 404, { error: 'not_found', message: 'There is no such region.' }), true;
    const to = typeof body?.to === 'string' && body.to ? body.to : region.host;
    try {
      // A split region restarts as a whole; its cells go wherever there is room.
      if (region.cells && to === region.host) await world.moveRegion(id);
      else if (ctx.regionServers) await ctx.regionServers.move(id, to);
      else if (to === 'gateway') await world.moveRegion(id);
      else return json(res, 400, { error: 'no_server', message: 'That region server is not running.' }), true;
    } catch (err) {
      return json(res, 400, { error: 'cannot_move', message: (err as Error).message }), true;
    }
    const moved = world.region(id)!;
    return json(res, 200, { region: id, host: moved.host, message: to === region.host ? `Restarted ${moved.def.name}.` : `Moved ${moved.def.name}.` }), true;
  }

  if (route === 'update' && method === 'GET') {
    if (ownerOnly()) return true;
    if (!ctx.updater) return json(res, 200, { available: false, reason: 'Updates are off on this server.' }), true;
    return json(res, 200, { ...(ctx.updater.cached() ?? (await ctx.updater.check())), releases: releases(store) }), true;
  }

  if (route === 'update/check' && method === 'POST') {
    if (ownerOnly()) return true;
    if (!ctx.updater) return json(res, 409, { error: 'no_updates', message: 'Updates are off on this server.' }), true;
    return json(res, 200, { ...(await ctx.updater.check(true)), releases: releases(store) }), true;
  }

  if (route === 'update' && method === 'POST') {
    if (ownerOnly()) return true;
    if (!ctx.updater) return json(res, 409, { error: 'no_updates', message: 'Updates are off on this server.' }), true;
    const done = await ctx.updater.request(account.name, ctx.restarting);
    if (!done.ok) return json(res, 409, { error: 'blocked', message: done.message }), true;
    return json(res, 202, { ok: true, from: done.status.commit, to: done.status.upstream }), true;
  }

  // The Loot tab: what every creature drops, who wished it or changed it, and setting it anew.
  if (route === 'loot' && method === 'GET') return json(res, 200, lootOverview(store)), true;
  const setLoot = route.match(/^loot\/([\w-]+)$/);
  if (setLoot && method === 'PUT') {
    const body = await ctx.readJson(req);
    try {
      const record = wishes.setLoot({ id: account.id, name: account.name }, { creature: setLoot[1], drops: body?.drops });
      return json(res, 200, { ok: true, id: record.id }), true;
    } catch (err) {
      if (!(err instanceof WishError)) throw err;
      return json(res, 400, { error: 'invalid', message: err.message }), true;
    }
  }

  // The Loot tab's and Art Studio's size choice: how big every monster of one kind, or one person, stands (creature-size.ts).
  const setSize = route.match(/^(creature|npc)-size\/([\w:.%-]+)$/);
  if (setSize && method === 'PUT') {
    const body = await ctx.readJson(req);
    try {
      const record = wishes.setSize({ id: account.id, name: account.name }, { [setSize[1]!]: decodeURIComponent(setSize[2]!), size: body?.size, name: body?.name, art: body?.art });
      return json(res, 200, { ok: true, id: record.id }), true;
    } catch (err) {
      if (!(err instanceof WishError)) throw err;
      return json(res, 400, { error: 'invalid', message: err.message }), true;
    }
  }

  // --- Replay recording (Owner-only) -------------------------------------------
  if (route === 'replay/start' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const regionId = (typeof body?.regionId === 'string' && body.regionId ? body.regionId : undefined) ?? world.home.def.id;
    const durationSeconds = typeof body?.durationSeconds === 'number' && body.durationSeconds > 0 ? body.durationSeconds : 30;
    const reg = world.region(regionId);
    if (!reg) return json(res, 404, { error: 'not_found', message: `Region "${regionId}" not found.` }), true;
    const unit = reg instanceof Region ? reg : (reg.cells?.[0] instanceof Region ? reg.cells[0] : null);
    if (!unit) return json(res, 400, { error: 'bad_request', message: 'Cannot record remote or cell-less region.' }), true;

    startRegionRecording(unit, { durationSeconds });
    return json(res, 200, { ok: true, regionId: unit.def.id, durationSeconds, recording: true }), true;
  }

  if (route === 'replay/stop' && method === 'POST') {
    if (ownerOnly()) return true;
    const body = await ctx.readJson(req);
    const regionId = (typeof body?.regionId === 'string' && body.regionId ? body.regionId : undefined) ?? world.home.def.id;
    const trace = stopRegionRecording(regionId);
    if (!trace) return json(res, 404, { error: 'not_found', message: `No active recording for region "${regionId}".` }), true;
    return json(res, 200, { ok: true, regionId, trace }), true;
  }

  if (route === 'replay/status' && method === 'GET') {
    if (ownerOnly()) return true;
    const url = new URL(req.url ?? '/', 'http://localhost');
    const regionId = url.searchParams.get('regionId') ?? world.home.def.id;
    const recorder = getActiveRecording(regionId);
    return json(res, 200, { ok: true, regionId, ...(recorder ? recorder.status() : { active: false, ticksRecorded: 0, maxTicks: 0, secondsRemaining: 0 }) }), true;
  }

  // --- Dev-only pause and step controls (strictly non-production) --------------
  if (route.startsWith('dev/')) {
    if (process.env.NODE_ENV === 'production') {
      return json(res, 403, { error: 'forbidden', message: 'Dev simulation controls are only available in development.' }), true;
    }
    if (ownerOnly()) return true;

    const devAction = route.slice('dev/'.length);
    const body = await ctx.readJson(req);
    const regionId = typeof body?.regionId === 'string' && body.regionId ? body.regionId : undefined;

    if (devAction === 'pause' && method === 'POST') {
      world.pause(regionId);
      return json(res, 200, { ok: true, paused: true, regionId: regionId ?? 'world' }), true;
    }
    if (devAction === 'step' && method === 'POST') {
      world.step(regionId, rules);
      return json(res, 200, { ok: true, stepped: true, regionId: regionId ?? 'world' }), true;
    }
    if (devAction === 'resume' && method === 'POST') {
      world.resume(regionId);
      return json(res, 200, { ok: true, paused: false, regionId: regionId ?? 'world' }), true;
    }
  }

  if (route === 'items' && method === 'GET') {
    return json(res, 200, { items: Object.keys(ITEMS) }), true;
  }

  json(res, 404, { error: 'not_found' });
  return true;
}

function updateSummary(updater: Updater | undefined): { behind: number; blocked?: string } | null {
  const s = updater?.cached();
  return s?.available ? { behind: s.behind, blocked: s.blocked } : null;
}

/** Merged wishes the next update makes live. */
function releases(store: Store): { id: string; title: string; wisher: string; pr?: string }[] {
  return store.content
    .filter((c) => c.build?.state === 'merged')
    .map((c) => ({ id: c.id, title: c.title, wisher: c.wisher.name, ...(c.build?.pr ? { pr: c.build.pr.url } : {}) }));
}

function buildSettings(raw: Record<string, unknown> | null): BuildSettings | null {
  if (!raw) return null;
  const agent = raw.agent === 'manual' ? 'manual' : 'claude';
  const dailyLimit = raw.dailyLimit === undefined ? DEFAULT_BUILDS.dailyLimit : Number(raw.dailyLimit);
  const usdPerBuild = raw.usdPerBuild === undefined ? DEFAULT_BUILDS.usdPerBuild : Number(raw.usdPerBuild);
  if (!Number.isInteger(dailyLimit) || dailyLimit < 0 || dailyLimit > 20) return null;
  if (!(usdPerBuild >= 0 && usdPerBuild <= 50)) return null;
  return { agent, dailyLimit, usdPerBuild };
}

function modelChoice(raw: unknown): ModelChoice | null {
  const r = raw as Record<string, unknown> | undefined;
  if (!r || !PROVIDERS.includes(r.provider as ProviderId)) return null;
  const provider = r.provider as ProviderId;
  const model = typeof r.model === 'string' && r.model.trim() ? r.model.trim().slice(0, 80) : DEFAULT_MODELS[provider];
  return { provider, model };
}

/** The style check as God's View set it; anything missing keeps what was set. */
function styleCheckChoice(raw: unknown, current: StyleCheckSettings): StyleCheckSettings {
  const r = raw as Record<string, unknown> | undefined;
  if (!r || typeof r !== 'object') return current;
  const judge = r.judge === null ? null : r.judge === undefined ? current.judge : modelChoice(r.judge) ?? current.judge;
  const retries = typeof r.retries === 'number' && Number.isFinite(r.retries) ? Math.max(0, Math.min(2, Math.round(r.retries))) : current.retries;
  return { judge, retries, reuse: typeof r.reuse === 'boolean' ? r.reuse : current.reuse };
}

/** The company that bills each provider id, as the Owner sees it on their invoices. */
function providerName(provider: string): string {
  return ({ gemini: 'Google (Gemini)', anthropic: 'Anthropic (Claude)', 'claude-code': 'Anthropic (Claude)', openai: 'OpenAI', elevenlabs: 'ElevenLabs' } as Record<string, string>)[provider] ?? provider;
}

/** The sound services God's View chose; anything missing or unknown keeps what was set. */
function soundChoice(raw: unknown, current: SoundSettings): SoundSettings {
  const r = (raw ?? {}) as { effects?: { provider?: unknown; model?: unknown }; music?: { provider?: unknown; model?: unknown } };
  const model = (m: unknown, fallback: string) => (typeof m === 'string' && m.trim() ? m.trim().slice(0, 80) : fallback);
  const effects: SoundSettings['effects'] = r.effects?.provider === 'elevenlabs'
    ? { provider: 'elevenlabs', model: model(r.effects.model, 'eleven_text_to_sound_v2') }
    : r.effects?.provider === 'none' ? { provider: 'none', model: '' } : current.effects;
  const music: SoundSettings['music'] = r.music?.provider === 'gemini'
    ? { provider: 'gemini', model: model(r.music.model, 'lyria-3-clip-preview') }
    : r.music?.provider === 'none' ? { provider: 'none', model: '' } : current.music;
  return { effects, music };
}

/** The API Log's filters from the tab's query string; anything missing or unreadable is left out. */
function apiLogFilter(q: URLSearchParams): ApiLogFilter {
  const num = (name: string) => {
    const n = Number(q.get(name));
    return q.get(name) && Number.isFinite(n) ? n : undefined;
  };
  const text = (name: string) => q.get(name)?.slice(0, 200) || undefined;
  const filter: ApiLogFilter = {};
  for (const [key, value] of Object.entries({
    from: num('from'), to: num('to'), offset: num('offset'), limit: num('limit'), slowerThanMs: num('slowerThanMs'),
    service: text('service'), kind: text('kind'), model: text('model'), purpose: text('purpose'), method: text('method'), status: text('status'), text: text('text'),
  })) if (value !== undefined) (filter as Record<string, unknown>)[key] = value;
  return filter;
}
