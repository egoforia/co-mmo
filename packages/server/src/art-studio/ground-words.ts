// A plain ground's own words, as the Owner changes them in the paint review
// (the Ground words form): its structure, counted shapes, two colour codes,
// details and mood. Saved words take the place of the ones its recipe has
// in every review and repaint, so what was approved is what is painted, and
// they can be put back. The review also says what in the words went wrong
// for grounds before (groundWordWarnings) and the water beside it, to judge
// the shore by.
import { resolve } from 'node:path';
import { groundWordWarnings, type GroundWords } from '@co-mmo/shared';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';
import type { KitAsset } from '../assets/kit.ts';
import { surfaceStats } from '../assets/surface-check.ts';
import type { ArtCatalog } from './catalog.ts';
import { groundInfo } from './ground-check.ts';
import { ArtRequestError } from './types.ts';

/** What the paint review shows for a plain ground: its words now and its recipe's, whether they are saved, and the warnings. */
export interface GroundWordsView {
  words: GroundWords;
  usual: GroundWords;
  saved: boolean;
  warnings: string[];
  /** The average lightness of the water beside it, to judge the shore by. */
  neighbour?: number;
}

/** True for a ground the Owner can give its own words: a plain ground tile, not water or a wall face. */
export function plainGround(kit: KitAsset | undefined): kit is KitAsset {
  return kit?.kind === 'tile' && !kit.water && !kit.framing && !kit.patches;
}

/** A ground's words, read from its description. */
export function wordsOf(kit: KitAsset): GroundWords {
  return {
    structure: kit.silhouetteHook, shapes: kit.body, main: kit.colors.main, second: kit.colors.secondary ?? '',
    details: (kit.details ?? []).join('; '), mood: kit.mood,
  };
}

/** The ground described with these words in place of its own. */
export function withWords(kit: KitAsset, w: GroundWords): KitAsset {
  const details = w.details.split(';').map((d) => d.trim()).filter(Boolean);
  return {
    ...kit, silhouetteHook: w.structure, body: w.shapes, mood: w.mood, details,
    colors: { ...kit.colors, main: w.main, ...(w.second ? { secondary: w.second } : {}) },
  };
}

const FIELDS = ['structure', 'shapes', 'main', 'second', 'details', 'mood'] as const;

/** Words from a request, trimmed and bounded; undefined when they are not a ground's words. */
export function readWords(body: unknown): GroundWords | undefined {
  if (!body || typeof body !== 'object') return undefined;
  const b = body as Record<string, unknown>;
  if (typeof b.structure !== 'string' || typeof b.main !== 'string') return undefined;
  return Object.fromEntries(FIELDS.map((k) => [k, String(b[k] ?? '').trim().slice(0, 600)])) as unknown as GroundWords;
}

/** The Owner's saved ground words, kept in the database and laid over the catalog's grounds. */
export class GroundWordsChoice {
  private readonly doc: KeptDoc<Record<string, GroundWords>>;
  /** Loaded once, then kept as saved, so the catalog can read it as it builds prompts. */
  readonly ready: Promise<void>;

  constructor(kept: Kept | undefined, artDir: string, private readonly catalog: ArtCatalog, private readonly readArt?: (file: string) => Promise<Buffer>) {
    this.doc = new KeptDoc(kept, 'art-studio', 'ground-words', resolve(artDir, 'ground-words.json'));
    this.ready = this.doc.read().then((all) => {
      for (const [id, w] of Object.entries(all ?? {})) catalog.groundWords.set(id, w);
    }, () => undefined);
  }

  /** What the paint review shows for `asset`, or nothing when it is not a plain ground. */
  async view(asset: string): Promise<GroundWordsView | undefined> {
    await this.ready;
    const usual = this.catalog.shippedKit(asset);
    if (!plainGround(usual)) return undefined;
    const saved = this.catalog.groundWords.get(asset);
    const words = saved ?? wordsOf(usual);
    const neighbour = await this.neighbourLightness(asset, usual);
    return { words, usual: wordsOf(usual), saved: Boolean(saved), warnings: groundWordWarnings(words, neighbour), ...(neighbour !== undefined ? { neighbour } : {}) };
  }

  /** Saves a ground's words; none puts back its recipe's. */
  async save(asset: string, words: GroundWords | undefined): Promise<void> {
    await this.ready;
    if (!plainGround(this.catalog.shippedKit(asset))) throw new ArtRequestError('Only plain grounds keep their own words.');
    const all = { ...(await this.doc.read()) };
    if (words) all[asset] = words;
    else delete all[asset];
    await this.doc.write(all);
    if (words) this.catalog.groundWords.set(asset, words);
    else this.catalog.groundWords.delete(asset);
  }

  private async neighbourLightness(asset: string, kit: KitAsset): Promise<number | undefined> {
    const water = groundInfo(asset, kit)?.neighbour;
    const file = water ? await this.catalog.pictureFile(water) : undefined;
    const png = file && this.readArt ? await this.readArt(file).catch(() => undefined) : undefined;
    return png ? (await surfaceStats(png)).mean : undefined;
  }
}
