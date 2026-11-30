import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  BIOMES,
  SOUND_EFFECTS,
  MUSIC_SECONDS,
  effectPrompt,
  musicId,
  musicName,
  musicPrompt,
  type BiomeId,
  type SoundEntry,
  type SoundManifest,
} from '@co-mmo/shared';
import { finishEffect, finishMusic, type FinishedSound } from './assets/sound-finish.ts';
import { soundUsd, type SoundProvider } from './assets/sound.ts';
import { plain, type ArtJobHandle, type ArtJobSource, type ArtJobs } from './art-jobs.ts';
import type { Recipe } from './art-recipes.ts';
import { watched } from './paint-queue.ts';

// Sound effects and music are made by AI sound services from descriptions
// (SOUND_EFFECTS and MUSIC in packages/shared/src/sounds.ts), the way
// building art is painted from BUILDING_STYLES: whatever is missing is made
// when the server starts, and the Owner can have any of it made again from
// the Art tab. Every version is kept on disk, so a worse one can be undone.

/** Where made sounds are served from, under the wished-art directory. */
export const SOUND_PATH = 'wished-art/sounds';

/** A made sound, with the recipe that made it. */
export interface MadeSound extends SoundEntry {
  prompt: string;
  provider: string;
  model: string;
  usd: number;
  at: number;
  /** The versions it replaced, newest first, so one can be put back. */
  earlier?: MadeSound[];
}

/** An earlier version of a sound, as the Art tab shows it. */
export interface SoundVersion {
  /** When it was made, base 36. */
  id: string;
  url: string;
  recipe: Recipe;
}

/** One sound as the Art tab shows it. */
export interface SoundItem {
  id: string;
  name: string;
  kind: 'effect' | 'music';
  url?: string;
  /** What the service is asked for. */
  prompt: string;
  /** What made the current version, when it was made here. */
  recipe?: Recipe;
  /** Earlier versions that can be put back, newest first. */
  versions: SoundVersion[];
  /** About what making it again costs. */
  estimateUsd: number;
  /** False when nothing can make it now, with why. */
  makeable: boolean;
  why?: string;
}

export interface SoundMakerOptions {
  /** The sound-effects service chosen in God's View, or undefined when there is none. */
  effects: () => SoundProvider | undefined;
  /** The music service chosen in God's View, or undefined when there is none. */
  music: () => SoundProvider | undefined;
  /** True while spending is paused: this month's budget is spent or today's cap is reached. */
  overBudget: () => boolean;
  /** Records what a sound cost. */
  spend: (usd: number, provider: SoundProvider) => void;
  /** The wished-art directory; sounds go in its sounds/ folder. */
  artDir: string;
  /** The painting log God's View shows. */
  jobs?: ArtJobs;
  /** Default sounds shipped with the client (`packages/client/public/sounds/manifest.json`), served until remade. */
  shipped?: () => Promise<SoundManifest>;
  /** Trims and levels a made sound; ffmpeg unless a test says otherwise. */
  finish?: { effect: (raw: Buffer) => Promise<FinishedSound>; music: (raw: Buffer) => Promise<FinishedSound> };
}

/** Something to make: an effect or a land's music. */
interface SoundJob {
  id: string;
  name: string;
  kind: 'effect' | 'music';
  prompt: string;
  seconds: number;
}

/** Every sound the game has, effects first, then the launch lands' music, then the rest. */
export function allSounds(): SoundJob[] {
  const effects = Object.values(SOUND_EFFECTS).map((e): SoundJob => ({ id: e.id, name: e.name, kind: 'effect', prompt: effectPrompt(e), seconds: e.seconds }));
  const lands = Object.values(BIOMES).sort((a, b) => Number(b.launch) - Number(a.launch));
  const music = lands.map((b): SoundJob => ({ id: musicId(b.id), name: musicName(b.id as BiomeId), kind: 'music', prompt: musicPrompt(b.id as BiomeId), seconds: MUSIC_SECONDS }));
  return [...effects, ...music];
}

/** Makes and keeps the game's sounds. */
export class SoundMaker {
  private made: Record<string, MadeSound> = {};
  private loaded = false;
  private saving: Promise<void> = Promise.resolve();
  /** The start-up run in progress, so shutdown and tests can wait for it. */
  job?: Promise<void>;
  /** Remakes the Owner asked for, so shutdown and tests can wait for them. */
  readonly pending = new Set<Promise<void>>();

  constructor(private readonly options: SoundMakerOptions) {}

  private get dir(): string {
    return resolve(this.options.artDir, 'sounds');
  }

  private async shippedManifest(): Promise<SoundManifest> {
    return (await this.options.shipped?.()) ?? {};
  }

  /** Every sound made or shipped so far, for clients (`made` overrides `shipped`). */
  async manifest(): Promise<SoundManifest> {
    const shipped = await this.shippedManifest();
    await this.load();
    const made = Object.fromEntries(Object.entries(this.made).map(([id, s]) => [id, { file: s.file, kind: s.kind, seconds: s.seconds, ...(s.redone ? { redone: s.redone } : {}) }]));
    return { ...shipped, ...made };
  }

  /** Every sound, made or not, for the Art tab. */
  async list(): Promise<SoundItem[]> {
    const shipped = await this.shippedManifest();
    await this.load();
    return allSounds().map((job) => {
      const provider = this.providerFor(job);
      const made = this.made[job.id];
      const ship = shipped[job.id];
      const file = made?.file ?? ship?.file;
      return {
        id: job.id,
        name: job.name,
        kind: job.kind,
        ...(file ? { url: `/${file.replace(/^\//, '')}` } : {}),
        prompt: made?.prompt ?? job.prompt,
        ...(made ? { recipe: recipeOf(job, made) } : {}),
        versions: [
          ...(made?.earlier ?? []).map((e) => ({ id: e.at.toString(36), url: `/${e.file}`, recipe: recipeOf(job, e) })),
          ...(made && ship ? [{ id: 'shipped', url: `/${ship.file.replace(/^\//, '')}`, recipe: { at: 0, steps: [{ label: job.name, media: 'sound' as const, provider: 'shipped', model: 'twilight-acoustic-v4', prompt: job.prompt, pictures: [], settings: settingsOf(job), usd: 0 }] } }] : []),
        ],
        estimateUsd: soundUsd(provider?.model ?? '', job),
        makeable: Boolean(provider),
        ...(provider ? {} : { why: missing(job.kind) }),
      };
    });
  }

  /** The models in use, for the Art tab. */
  models(): { effects: string | null; music: string | null } {
    return { effects: this.options.effects()?.model ?? null, music: this.options.music()?.model ?? null };
  }

  /** Makes whatever sounds are missing, effects and music side by side, while the budget allows. */
  start(): Promise<void> {
    this.job ??= this.run()
      .catch((err) => console.error('Making sounds stopped:', (err as Error).message))
      .finally(() => (this.job = undefined));
    return this.job;
  }

  private async run(): Promise<void> {
    const shipped = await this.shippedManifest();
    await this.load();
    const missingJobs = allSounds().filter((job) => !this.made[job.id] && !shipped[job.id]);
    const kinds = (['effect', 'music'] as const).map((kind) => missingJobs.filter((j) => j.kind === kind));
    await Promise.all(kinds.map((jobs) => this.makeAll(jobs)));
  }

  /** Makes one kind of sound in turn; with no service set, says so once in the log rather than per sound. */
  private async makeAll(jobs: SoundJob[]): Promise<void> {
    if (!jobs.length) return;
    if (!this.providerFor(jobs[0]!)) {
      const kind = jobs[0]!.kind;
      this.options.jobs?.add(kind === 'music' ? 'music' : 'sound-effects', kind === 'music' ? `Music for ${jobs.length} lands` : `${jobs.length} sound effects`, 'sound', 'start-up', 0).skip(missing(kind));
      return;
    }
    const queued = jobs.map((job) => this.queueJob(job, 'start-up'));
    for (const [i, job] of jobs.entries()) {
      const provider = this.providerFor(job);
      if (!provider || this.options.overBudget()) {
        for (const left of queued.slice(i)) left?.skip(provider ? "Spending is paused: this month's budget or today's cap is used up." : missing(job.kind));
        return;
      }
      await this.make(job, provider, queued[i]).catch((err) => console.error(`Making ${job.id} failed:`, (err as Error).message));
    }
  }

  /** Puts a remake of one sound in the log, to run with `remake`. */
  queue(id: string, source: ArtJobSource): ArtJobHandle | undefined {
    const job = allSounds().find((j) => j.id === id);
    return job && this.queueJob(job, source);
  }

  /**
   * Makes one sound again at the Owner's request; `note` adds the Owner's own
   * words to the description. The old version stays on disk.
   */
  async remake(id: string, note = '', handle?: ArtJobHandle): Promise<void> {
    const job = withNote(id, note);
    const provider = this.providerFor(job);
    if (!provider) throw new Error(missing(job.kind));
    await this.load();
    const run = this.make(job, provider, handle, true);
    const held = run.catch(() => undefined);
    this.pending.add(held);
    void held.finally(() => this.pending.delete(held));
    await run;
  }

  /** Exactly what making one sound again would send, without making it. */
  preview(id: string, note = ''): Recipe {
    const job = withNote(id, note);
    const provider = this.providerFor(job);
    if (!provider) throw new Error(missing(job.kind));
    return {
      at: Date.now(),
      steps: [{ label: job.name, media: 'sound', provider: provider.id, model: provider.model, prompt: job.prompt, pictures: [], settings: settingsOf(job), usd: soundUsd(provider.model, job) }],
      notes: [job.kind === 'music' ? 'The track is trimmed and levelled so it loops.' : 'The effect is trimmed and levelled.'],
    };
  }

  /** Puts an earlier version of a sound back (or `'shipped'` when shipped); the one it replaces is kept unless restoring shipped. */
  async restore(id: string, version: string): Promise<boolean> {
    const shipped = await this.shippedManifest();
    await this.load();
    const made = this.made[id];
    if (!made) return false;
    if (version === 'shipped' && shipped[id]) {
      delete this.made[id];
      await this.save();
      return true;
    }
    const back = made.earlier?.find((e) => e.at.toString(36) === version);
    if (!back) return false;
    const { earlier = [], ...current } = made;
    this.made[id] = { ...back, earlier: [current, ...earlier.filter((e) => e !== back)], redone: Date.now() };
    await this.save();
    return true;
  }

  private queueJob(job: SoundJob, source: ArtJobSource): ArtJobHandle | undefined {
    return this.options.jobs?.add(job.id, job.name, 'sound', source, soundUsd(this.providerFor(job)?.model ?? '', job));
  }

  private providerFor(job: SoundJob): SoundProvider | undefined {
    return job.kind === 'music' ? this.options.music() : this.options.effects();
  }

  private async make(job: SoundJob, provider: SoundProvider, handle?: ArtJobHandle, redone = false): Promise<void> {
    handle?.start();
    try {
      const raw = await watched(provider, handle).generate({ prompt: job.prompt, seconds: job.seconds });
      const usd = soundUsd(provider.model, raw);
      // Paid for once the service answers, even if finishing it fails.
      this.options.spend(usd, provider);
      const version = Date.now().toString(36);
      await mkdir(resolve(this.dir, 'raw'), { recursive: true });
      await writeFile(resolve(this.dir, 'raw', `${job.id}-${version}.mp3`), raw.data);
      const finish = this.options.finish ?? { effect: finishEffect, music: finishMusic };
      const done = await finish[job.kind](raw.data);
      const name = `${job.id}-${version}.mp3`;
      await writeFile(resolve(this.dir, name), done.data);
      // The one it replaces stays on disk and in the list, so it can be put back.
      const { earlier = [], ...before } = this.made[job.id] ?? ({} as Partial<MadeSound>);
      const kept = before.file ? [before as MadeSound, ...earlier] : earlier;
      this.made[job.id] = {
        file: `${SOUND_PATH}/${name}`, kind: job.kind, seconds: done.seconds,
        prompt: job.prompt, provider: provider.id, model: provider.model, usd, at: Date.now(),
        ...(redone ? { redone: Date.now() } : {}),
        ...(kept.length ? { earlier: kept } : {}),
      };
      await this.save();
      handle?.done(usd);
    } catch (err) {
      handle?.fail(plain(err));
      throw err;
    }
  }

  /** Writes the manifest; effects and music finish side by side, so writes take turns. */
  private save(): Promise<void> {
    this.saving = this.saving.then(() => writeFile(resolve(this.dir, 'manifest.json'), JSON.stringify(this.made, null, 2)));
    return this.saving;
  }

  private async load(): Promise<void> {
    if (this.loaded) return;
    this.made = JSON.parse(await readFile(resolve(this.dir, 'manifest.json'), 'utf8').catch(() => '{}')) as Record<string, MadeSound>;
    this.loaded = true;
  }
}

/** One sound to make, with the Owner's own words added to its description. */
function withNote(id: string, note: string): SoundJob {
  const job = allSounds().find((j) => j.id === id);
  if (!job) throw new Error('There is no sound by that name.');
  return note.trim() ? { ...job, prompt: `${job.prompt}\nAlso: ${note.trim()}` } : job;
}

/** What else is sent with a sound's description. */
function settingsOf(job: SoundJob): string[] {
  return [`${job.seconds} seconds`, job.kind === 'music' ? 'music' : 'sound effect'];
}

/** What made one version of a sound, as the Art tab shows it. */
function recipeOf(job: SoundJob, made: MadeSound): Recipe {
  return { at: made.at, steps: [{ label: job.name, media: 'sound', provider: made.provider, model: made.model, prompt: made.prompt, pictures: [], settings: settingsOf(job), usd: made.usd }] };
}

/** Why a kind of sound cannot be made, in plain words. */
function missing(kind: 'effect' | 'music'): string {
  return kind === 'music'
    ? "No music service is set. Choose one on the AI models tab; Google's Lyria uses the Gemini key."
    : 'No sound-effects service is set. Add ELEVENLABS_API_KEY to the server\'s environment and choose ElevenLabs on the AI models tab.';
}
