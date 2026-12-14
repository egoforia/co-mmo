// The pictures that move, and how (shared scenery-motion.ts): kept beside the
// pictures for every browser to read, and worked out from the Owner's words
// by the judge model chosen in God's View (it sees the picture, and its
// object list when one was found), for a fraction of a cent. Only the plan
// is the model's: the game moves the painted pixels itself.

import { resolve } from 'node:path';
import sharp from 'sharp';
import { MOST_MOTIONS, MOTION_KINDS, MOTION_WORDS, validateMotions, type SceneryMotion } from '@co-mmo/shared';
import { parseJsonObject, type ChatModel } from '../ai/chat.ts';
import type { Budget } from '../budget.ts';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';
import type { PictureObject } from './objects.ts';

/** One picture's motions, the words they came from, and when they were kept. */
export interface KeptMotion {
  motions: SceneryMotion[];
  words?: string;
  at: number;
}

/** A plan from the Owner's words, before it is kept. */
export interface MotionPlan {
  motions: SceneryMotion[];
  /** What the model says it made move, in a line. */
  note: string;
  usd: number;
  model: string;
}

/** What the planning model is asked. */
export const MOTION_SYSTEM = [
  'You plan small, looping motions for a still game picture (a prop or scenery piece on a plain background), from what the artist asks.',
  'The game moves the painted pixels of a box on the picture; it draws nothing new. The ways a box can move:',
  ...MOTION_KINDS.map((k) => `- ${k}: ${MOTION_WORDS[k]}`),
  'Give each moving part a tight box as [ymin, xmin, ymax, xmax], whole numbers from 0 to 1000 across the picture, around ONLY the part that moves (the flame, not the lamp).',
  'strength is 0.1 (barely) to 1 (a lot): keep it subtle, 0.3 to 0.6, unless asked otherwise. seconds is one beat: flames 0.6 to 1.2, swaying 2 to 5, water 0.8 to 2, glows 1.5 to 4, drifting bits 2 to 6. For drift, up is true for bubbles and sparks, false for leaves.',
  `At most ${MOST_MOTIONS} parts. Reply with JSON only: {"motions":[{"kind":"flicker","box":[100,420,300,580],"strength":0.5,"seconds":0.9}],"note":"The lantern flame flickers."}`,
].join('\n');

/** The model's answer as checked motions (boxes turned to fractions, left, top, right, bottom) and its note. */
export function readPlan(text: string): { motions: SceneryMotion[]; note: string } {
  const parsed = parseJsonObject(text);
  const list = Array.isArray(parsed?.motions) ? (parsed.motions as unknown[]) : [];
  const turned = list.slice(0, MOST_MOTIONS).flatMap((raw) => {
    const m = raw as { kind?: unknown; box?: unknown; strength?: unknown; seconds?: unknown; up?: unknown };
    const box = Array.isArray(m.box) && m.box.length === 4 && m.box.every((n) => typeof n === 'number') ? (m.box as number[]).map((n) => n / 1000) : undefined;
    if (!box) return [];
    const [y0, x0, y1, x1] = box as [number, number, number, number];
    const one = validateMotions([{ kind: m.kind, box: [x0, y0, x1, y1], strength: Number(m.strength ?? 0.4), seconds: Number(m.seconds ?? 2), up: m.up === true }]);
    return typeof one === 'string' ? [] : one;
  });
  return { motions: turned, note: typeof parsed?.note === 'string' ? parsed.note.slice(0, 200) : '' };
}

/** Every picture's kept motions, and planning new ones. */
export class SceneryMotions {
  private readonly doc: KeptDoc<Record<string, KeptMotion>>;

  constructor(kept: Kept, private readonly budget: Budget) {
    this.doc = new KeptDoc(kept, 'art-studio', 'scenery-motions', resolve('data', 'art', 'scenery-motions.json'));
  }

  /** Each moving picture's motions, for the game. */
  async all(): Promise<Record<string, SceneryMotion[]>> {
    return Object.fromEntries(Object.entries((await this.doc.read()) ?? {}).map(([asset, k]) => [asset, k.motions]));
  }

  /** One picture's kept motions. */
  async of(asset: string): Promise<KeptMotion | undefined> {
    return (await this.doc.read())?.[asset];
  }

  /** Keeps a picture's motions (checked), or with none takes them away. Returns why when they cannot be kept. */
  async keep(asset: string, motions: unknown, words?: string): Promise<string | undefined> {
    const checked = validateMotions(motions);
    if (typeof checked === 'string') return checked;
    const all = { ...(await this.doc.read()) };
    if (checked.length) all[asset] = { motions: checked, ...(words ? { words: words.slice(0, 300) } : {}), at: Date.now() };
    else delete all[asset];
    await this.doc.write(all);
    return undefined;
  }

  /** Works out motions for the picture from the Owner's words (paid, a fraction of a cent). */
  async plan(png: Buffer, words: string, model: ChatModel, name: string, objects: readonly PictureObject[] = []): Promise<MotionPlan> {
    if (this.budget.paused()) throw new Error(this.budget.state().why ?? 'Nothing more is paid for now.');
    const flat = await sharp(png).flatten({ background: { r: 200, g: 200, b: 200 } }).resize({ width: 768, height: 768, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    const known = objects.length
      ? `\nThings already found in it, with boxes as fractions (left, top, right, bottom): ${objects.map((o) => `${o.name} [${o.box.map((n) => n.toFixed(2)).join(', ')}]`).join('; ')}.`
      : '';
    const res = await model.complete({
      system: MOTION_SYSTEM,
      purpose: 'Scenery motion',
      messages: [{ role: 'user', content: `The picture is "${name}". The artist asks: ${words.slice(0, 500)}${known}`, images: [{ mimeType: 'image/png', data: flat }] }],
      json: true,
      maxTokens: 800,
    });
    this.budget.spend('chat', model, res.usd);
    return { ...readPlan(res.text), usd: res.usd, model: model.model };
  }
}

/** One per store, shared by the game's read and the Studio's routes, so each game (and each test's) keeps its own. */
const byStore = new WeakMap<object, SceneryMotions>();

/** The store's scenery motions. */
export function sceneryMotions(store: { kept: Kept }, budget: Budget): SceneryMotions {
  let found = byStore.get(store);
  if (!found) byStore.set(store, (found = new SceneryMotions(store.kept, budget)));
  return found;
}
