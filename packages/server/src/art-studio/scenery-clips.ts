// Scenery filmed by a video model (the Owner's ask, 2026-12-14, way C: the
// no-video rule lifted for scenery): the picture is set on the plain key
// colour and filmed as a loop that starts and ends on it ("the flame
// flickers"), then the frames are cut out of the key colour and kept as a
// strip the size of the picture, which the game plays in its place. Each
// clip is reviewed before it is paid for, counts against the day's clips,
// and goes on the budget. The game reads the strips with the motions.

import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import type { ArtEntry } from '@co-mmo/shared';
import type { Budget } from '../budget.ts';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';
import { removeKeyBackground, removeKeySpill } from '../assets/postprocess/key-cut.ts';
import { KEY_COLOR } from '../assets/style.ts';
import { videoUsd, type VideoProvider } from '../assets/video.ts';

/** Seconds a scenery clip is asked for: one loop. */
export const CLIP_SECONDS = 5;
/** Frames kept from a clip, at most, and the widest strip the game can hold. */
export const MOST_FRAMES = 16;
const WIDEST_STRIP = 4096;
/** Where the strips are kept and served from, under the wished-art directory. */
export const CLIP_PATH = 'wished-art/scenery-clips';

/** What filming one picture sends and costs, shown before it is paid for. */
export interface ClipReview {
  asset: string;
  model: string;
  prompt: string;
  seconds: number;
  estimateUsd: number;
  /** The start (and end) frame sent, as a data URL. */
  first: string;
  /** Names exactly this review, so an approval holds only for what was seen. */
  fingerprint: string;
}

/** Where a picture's filming stands. */
export type ClipStatus = { state: 'filming' } | { state: 'failed'; why: string };

/** The words sent to the video model. */
export function clipPrompt(words: string): string {
  return [
    `Animate this game picture: ${words.trim().slice(0, 400)}.`,
    'Only that moves, gently and in a seamless loop: the last frame matches the first.',
    'The camera does not move or zoom. Everything else stays exactly in place, the same size, shape and colours.',
    'The flat magenta background stays flat, plain and still: no shadows, light or anything else on it.',
  ].join(' ');
}

/** The picture set on the key colour, centred on a square with room around it, as the clip's start and end frame; and where it sits. */
export async function startFrame(png: Buffer): Promise<{ frame: Buffer; at: { left: number; top: number; width: number; height: number }; side: number }> {
  const { width = 1, height = 1 } = await sharp(png).metadata();
  const side = Math.ceil((Math.max(width, height) * 1.25) / 2) * 2;
  const at = { left: Math.round((side - width) / 2), top: Math.round((side - height) / 2), width, height };
  const frame = await sharp({ create: { width: side, height: side, channels: 3, background: KEY_COLOR.hex } }).composite([{ input: png, left: at.left, top: at.top }]).removeAlpha().png().toBuffer();
  return { frame, at, side };
}

/** Frames spread evenly over a clip (the ends left out, where models fade), at most as many as fit a strip. */
export function pickFrames(count: number, width: number): number[] {
  const want = Math.max(2, Math.min(MOST_FRAMES, Math.floor(WIDEST_STRIP / Math.max(1, width))));
  const [from, to] = [Math.floor(count * 0.04), Math.ceil(count * 0.96)];
  const span = Math.max(1, to - from);
  return Array.from({ length: Math.min(want, span) }, (_, i) => from + Math.floor((i * span) / Math.min(want, span)));
}

/** Every filmed picture's strip, and filming new ones. */
export class SceneryClips {
  private readonly doc: KeptDoc<Record<string, ArtEntry>>;
  private readonly status = new Map<string, ClipStatus>();

  constructor(
    kept: Kept,
    private readonly options: {
      artDir: string;
      budget: Budget;
      video: () => VideoProvider | undefined;
      toFrames: (mp4: Buffer) => Promise<Buffer[]>;
    },
  ) {
    this.doc = new KeptDoc(kept, 'art-studio', 'scenery-clips', resolve('data', 'art', 'scenery-clips.json'));
  }

  /** Each filmed picture's strip, as art entries named `<asset>-clip` for the game to load. */
  async manifest(): Promise<Record<string, ArtEntry>> {
    return Object.fromEntries(Object.entries((await this.doc.read()) ?? {}).map(([asset, e]) => [`${asset}-clip`, e]));
  }

  /** A picture's strip and where its filming stands. */
  async of(asset: string): Promise<{ clip?: ArtEntry; status?: ClipStatus }> {
    const clip = (await this.doc.read())?.[asset];
    return { ...(clip ? { clip } : {}), ...(this.status.has(asset) ? { status: this.status.get(asset)! } : {}) };
  }

  /** Exactly what filming the picture would send, and its price. */
  async review(asset: string, png: Buffer, words: string): Promise<ClipReview> {
    const video = this.options.video();
    if (!video) throw new Error('Choose a video model in AI Models first.');
    if (!words.trim()) throw new Error('Say how it should move first.');
    const { frame } = await startFrame(png);
    const prompt = clipPrompt(words);
    const estimateUsd = videoUsd(video.model, { mimeType: 'video/mp4', data: Buffer.alloc(0), seconds: CLIP_SECONDS });
    const fingerprint = createHash('sha1').update(`${asset}\n${video.model}\n${prompt}\n`).update(png).digest('hex').slice(0, 16);
    return { asset, model: video.model, prompt, seconds: CLIP_SECONDS, estimateUsd, first: `data:image/png;base64,${frame.toString('base64')}`, fingerprint };
  }

  /** Films the picture as reviewed, in the background; refuses when the review no longer matches. */
  async film(asset: string, png: Buffer, words: string, approved: string): Promise<void> {
    const review = await this.review(asset, png, words);
    if (review.fingerprint !== approved) throw new Error('What would be sent changed since you reviewed it. Review it again.');
    if (this.options.budget.paused()) throw new Error(this.options.budget.state().why ?? 'Nothing more is paid for now.');
    if (this.status.get(asset)?.state === 'filming') throw new Error('It is being filmed already.');
    this.status.set(asset, { state: 'filming' });
    void this.run(asset, png, review.prompt).then(
      () => this.status.delete(asset),
      (err: Error) => this.status.set(asset, { state: 'failed', why: err.message }),
    );
  }

  /** Stops the game playing a picture's clip; the picture stands still (or moves by its motions) again. */
  async drop(asset: string): Promise<void> {
    const all = { ...(await this.doc.read()) };
    delete all[asset];
    await this.doc.write(all);
    this.status.delete(asset);
  }

  private async run(asset: string, png: Buffer, prompt: string): Promise<void> {
    const video = this.options.video();
    if (!video) throw new Error('No video model is chosen.');
    const { frame, at, side } = await startFrame(png);
    const first = { mimeType: 'image/png', data: frame };
    const clip = await video.generate({ prompt, first, last: first, seconds: CLIP_SECONDS, aspectRatio: '1:1', loop: true, resolution: '720p' });
    this.options.budget.spend('video', { provider: video.id, model: video.model }, videoUsd(video.model, clip));
    const frames = await this.options.toFrames(clip.data);
    if (frames.length < 2) throw new Error('The clip came back without frames.');
    const picks = pickFrames(frames.length, at.width);
    const cut = await Promise.all(picks.map(async (i) => {
      // Back to the start frame's size, the picture's square cut out, and the key colour taken away.
      const sized = await sharp(frames[i]!).resize(side, side, { fit: 'fill' }).extract(at).png().toBuffer();
      const keyed = await removeKeyBackground(sized, 40, { holes: true });
      return removeKeySpill(keyed.png);
    }));
    const strip = await sharp({ create: { width: at.width * cut.length, height: at.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(cut.map((input, i) => ({ input, left: i * at.width, top: 0 })))
      .png()
      .toBuffer();
    const dir = resolve(this.options.artDir, 'scenery-clips');
    await mkdir(dir, { recursive: true });
    const name = `${asset.replace(/[^\w-]/g, '_')}.png`;
    await rm(resolve(dir, name), { force: true });
    await writeFile(resolve(dir, name), strip);
    const entry: ArtEntry = { file: `${CLIP_PATH}/${name}?v=${Date.now().toString(36)}`, kind: 'clip', width: at.width * cut.length, height: at.height, frames: cut.length, cycleSeconds: clip.seconds || CLIP_SECONDS };
    await this.doc.write({ ...(await this.doc.read()), [asset]: entry });
  }
}

/** One per store, so each game (and each test's) keeps its own. */
const byStore = new WeakMap<object, SceneryClips>();

/** The store's filmed scenery. */
export function sceneryClips(store: { kept: Kept }, options: ConstructorParameters<typeof SceneryClips>[1]): SceneryClips {
  let found = byStore.get(store);
  if (!found) byStore.set(store, (found = new SceneryClips(store.kept, options)));
  return found;
}

/** The store's filmed scenery, once the game made it (app.ts). */
export function filmedOf(store: object): SceneryClips | undefined {
  return byStore.get(store);
}
