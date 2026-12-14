// What is in a picture, as a vision model sees it: each thing on it ("blue
// flower", "stone border") with the box it sits in, for the Studio's object
// list (show or hide objects, recolour a thing, animate the flame). Asked of
// the judge model chosen in God's View (any provider that takes pictures),
// once per picture: the list is kept by the picture's bytes, so a repaint
// asks again and an older version keeps its own.

import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { parseJsonObject, type ChatModel } from '../ai/chat.ts';
import type { Budget } from '../budget.ts';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';

/** One thing in a picture: its plain name and its box, as fractions of the picture (left, top, right, bottom, 0 to 1). */
export interface PictureObject {
  name: string;
  box: [number, number, number, number];
}

/** A thing hidden here for free, and the version it can be brought back from. */
export interface HiddenObject extends PictureObject {
  /** The version (history id, or "shipped") that still shows it. */
  from: string;
}

/** A picture's objects, and what finding them cost. */
export interface ObjectList {
  objects: PictureObject[];
  usd: number;
  model: string;
  /** Things hidden here (art-studio/object-edit.ts), shown with a closed eye. */
  hidden?: HiddenObject[];
}

/** The most objects kept for one picture. */
export const MOST_OBJECTS = 32;

/** What the model is asked. Boxes in Gemini's own way (y first, 0 to 1000), which other models follow well too. */
export const OBJECTS_SYSTEM = [
  'You list the separate things painted in one game picture (a prop, plant, building part or effect on a plain background), so an artist can hide, recolour or animate each.',
  'Name each thing in 1 to 3 plain lowercase words ("blue flower", "stone border", "flame"). One entry per thing you can see; several alike things are several entries with the same name.',
  'Give each a tight box as [ymin, xmin, ymax, xmax], whole numbers from 0 to 1000 across the picture.',
  `At most ${MOST_OBJECTS} entries; skip the background. Reply with JSON only: {"objects":[{"name":"flame","box":[120,400,300,560]}]}`,
].join('\n');

/** The model's answer as clean objects: known names, boxes turned to fractions (left, top, right, bottom) and kept inside the picture. */
export function readObjects(text: string): PictureObject[] {
  const parsed = parseJsonObject(text);
  const list = Array.isArray(parsed?.objects) ? (parsed.objects as unknown[]) : [];
  const out: PictureObject[] = [];
  for (const raw of list) {
    const o = raw as { name?: unknown; box?: unknown };
    const name = typeof o.name === 'string' ? o.name.replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 40) : '';
    const box = Array.isArray(o.box) && o.box.length === 4 && o.box.every((n) => typeof n === 'number' && Number.isFinite(n)) ? (o.box as number[]) : undefined;
    if (!name || !box) continue;
    const f = (n: number) => Math.max(0, Math.min(1, n / 1000));
    const [y0, x0, y1, x1] = box.map(f) as [number, number, number, number];
    if (x1 <= x0 || y1 <= y0) continue;
    out.push({ name, box: [x0, y0, x1, y1] });
    if (out.length >= MOST_OBJECTS) break;
  }
  return out;
}

/** The kept object lists, by the picture's bytes, and finding new ones. */
export class PictureObjects {
  private readonly doc: KeptDoc<Record<string, ObjectList>>;

  constructor(kept: Kept, private readonly budget: Budget) {
    this.doc = new KeptDoc(kept, 'art-studio', 'objects', resolve('data', 'art', 'objects.json'));
  }

  /** The list kept for these bytes, if they were looked at before. */
  async kept(png: Buffer): Promise<ObjectList | undefined> {
    return (await this.doc.read())?.[key(png)];
  }

  /** Keeps a list for new bytes, after a hide or show made them here (no model asked). */
  async put(png: Buffer, list: ObjectList): Promise<void> {
    await this.doc.write({ ...(await this.doc.read()), [key(png)]: list });
  }

  /** Finds the objects with `model` (paid, a fraction of a cent) and keeps the list. */
  async find(png: Buffer, model: ChatModel, name: string): Promise<ObjectList> {
    if (this.budget.paused()) throw new Error(this.budget.state().why ?? 'Nothing more is paid for now.');
    // On grey, so the model sees the thing's edges and not a checkerboard or magenta.
    const flat = await sharp(png).flatten({ background: { r: 200, g: 200, b: 200 } }).resize({ width: 768, height: 768, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    const res = await model.complete({
      system: OBJECTS_SYSTEM,
      purpose: 'Object list',
      messages: [{ role: 'user', content: `List the things in "${name}".`, images: [{ mimeType: 'image/png', data: flat }] }],
      json: true,
      maxTokens: 1500,
    });
    this.budget.spend('chat', model, res.usd);
    const list: ObjectList = { objects: readObjects(res.text), usd: res.usd, model: model.model };
    await this.put(png, list);
    return list;
  }
}

const key = (png: Buffer) => createHash('sha1').update(png).digest('hex').slice(0, 20);
