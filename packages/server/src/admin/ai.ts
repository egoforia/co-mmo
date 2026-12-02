// God's View AI and money (Owner): models, keys, builds and the budget.
import { DEFAULT_MODELS, KEY_ENV, type ProviderId } from '../ai/chat.ts';
import { askGod } from '../god.ts';
import { knownMusicModels, soundUsd } from '../assets/sound.ts';
import { knownVideoModels, videoUsd } from '../assets/video.ts';
import { DEFAULT_REPLICATE_VIDEO_MODEL, replicateToken } from '../assets/replicate.ts';
import { DEFAULT_REPLICATE_IMAGE_MODEL } from '../assets/replicate-image.ts';
import { estimateImageUsd, knownImageModels } from '../assets/wish-art.ts';
import { ART_USES, DEFAULT_BUILDS, DEFAULT_DAILY_USD, dailyClips, DEFAULT_WORKSHOP, soundSettings, styleCheckSettings, videoSettings, type BuildSettings, type ModelChoice, type Settings, type SoundSettings, type StyleCheckSettings } from '../settings.ts';
import type { AdminCall } from './types.ts';

const PROVIDERS: ProviderId[] = ['gemini', 'anthropic', 'openai', 'offline'];

/** AI models and keys, coding-agent builds and the budget (Owner). */
export async function adminAi(call: AdminCall): Promise<boolean> {
  const { req, res, route, method, account, ownerOnly, ctx } = call;
  const { store, builds, json } = call.ctx;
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
  return false;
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


function styleCheckChoice(raw: unknown, current: StyleCheckSettings): StyleCheckSettings {
  const r = raw as Record<string, unknown> | undefined;
  if (!r || typeof r !== 'object') return current;
  const judge = r.judge === null ? null : r.judge === undefined ? current.judge : modelChoice(r.judge) ?? current.judge;
  const retries = typeof r.retries === 'number' && Number.isFinite(r.retries) ? Math.max(0, Math.min(2, Math.round(r.retries))) : current.retries;
  return { judge, retries, reuse: typeof r.reuse === 'boolean' ? r.reuse : current.reuse };
}


function providerName(provider: string): string {
  return ({ gemini: 'Google (Gemini)', anthropic: 'Anthropic (Claude)', 'claude-code': 'Anthropic (Claude)', openai: 'OpenAI', elevenlabs: 'ElevenLabs' } as Record<string, string>)[provider] ?? provider;
}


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
