// The try log (docs/ground-and-water.md, The quality loop): every ground,
// water or building floor painted in the Art Studio is written down with
// what made it (model, cost, words) and what the free checks measured, and
// the Owner gives the picture the game shows a verdict, keep, close or
// wrong, with one word on why. A repaint can be painted three times at once
// (a pick of three): the Owner picks the best of them, which is put back if
// a later one is showing. The verdicts and picks are what the limits are
// later tuned from (npm run quality-tune), so the checks keep learning what
// the Owner means by good.
import { resolve } from 'node:path';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';
import type { Recipe } from '../art-recipes.ts';
import type { ArtVersion } from '../art-history.ts';
import type { GroundCheck } from './ground-check.ts';
import { ArtRequestError } from './types.ts';

/** The Owner's verdict on one try. */
export type TryVerdict = 'keep' | 'close' | 'wrong';
export const TRY_VERDICTS: readonly TryVerdict[] = ['keep', 'close', 'wrong'];

/** How many pictures a pick of three paints. */
export const PICK_OF = 3;

/** What made a picture: its model, cost and words, and when its recipe was made (which finds its version later). */
export type MadeBy = Pick<GroundTry, 'model' | 'usd' | 'prompt' | 'madeAt'>;

/** One painted version of a ground, water or floor. */
export interface GroundTry {
  /** When it was logged, as a base-36 time. */
  id: string;
  asset: string;
  at: number;
  kind: GroundCheck['kind'];
  model?: string;
  usd?: number;
  /** The words it was painted from, cut short. */
  prompt?: string;
  /** When its recipe was made: the same in its version kept aside, so it can be found and put back. */
  madeAt?: number;
  /** What each free check measured, by check id, and the ids of those that failed. */
  measures: Record<string, number>;
  failed: string[];
  verdict?: TryVerdict;
  /** One word on why. */
  reason?: string;
  judgedAt?: number;
  /** The pick of three it was painted in, and whether the Owner picked it. */
  batch?: string;
  picked?: boolean;
}

/** A try as the Inspector shows it: where its picture is, and whether the game shows it now. */
export type ShownTry = GroundTry & { url?: string; version?: string; shown: boolean };

/** The most tries kept, oldest dropped first. */
const MAX_TRIES = 2000;

/** What made a picture, from its recipe: the first step's model, cost and words. */
export function madeBy(recipe: Recipe | undefined): MadeBy {
  const step = recipe?.steps[0];
  if (!step) return {};
  return { model: step.model, usd: recipe.steps.reduce((sum, s) => sum + s.usd, 0), prompt: step.prompt.slice(0, 4000), madeAt: recipe.at };
}

/** One word, lower case, letters and hyphens only; nothing when there is none. */
export function oneWord(text: unknown): string | undefined {
  const word = String(text ?? '').trim().toLowerCase().split(/\s+/)[0]?.replace(/[^\p{L}-]/gu, '').slice(0, 30);
  return word || undefined;
}

/** A ground's checks and what made it, for the picture the game shows now; undefined for a picture that is no ground. */
export type ShownNow = (asset: string) => Promise<{ check: GroundCheck; made: MadeBy } | undefined>;

/** A ground's checks and what made it, as `ShownNow` answers; undefined when there are no checks. */
export function shownWith(check: GroundCheck | undefined, recipe: Recipe | undefined): Awaited<ReturnType<ShownNow>> {
  return check && { check, made: madeBy(recipe) };
}

/** What the log reads from the Art Studio: the picture shown now, earlier versions, and putting one back. */
export interface TrySources {
  shown: ShownNow;
  versions?: (asset: string) => Promise<ArtVersion[]>;
  /** Where the picture shown now is served from. */
  url?: (asset: string) => Promise<string | undefined>;
  restore?: (asset: string, version: string) => Promise<void>;
}

const entryOf = (asset: string, at: number, check: GroundCheck, made: MadeBy, batch?: string): GroundTry => ({
  id: at.toString(36), asset, at, kind: check.kind, ...made, measures: check.measures ?? {}, failed: check.rows.filter((r) => !r.pass).map((r) => r.id), ...(batch ? { batch } : {}),
});

/** The Art Studio's try log, kept in the database. */
export class TryLog {
  private readonly doc: KeptDoc<GroundTry[]>;
  private queue: Promise<unknown> = Promise.resolve();
  /** Picks of three being painted, by picture: their batch and how many are still to come. */
  private readonly coming = new Map<string, { batch: string; left: number }>();
  /** The last time a try was logged, so two in the same millisecond keep their order. */
  private lastAt = 0;

  constructor(kept: Kept | undefined, artDir: string, private readonly sources: TrySources = { shown: async () => undefined }) {
    this.doc = new KeptDoc(kept, 'art-studio', 'tries', resolve(artDir, 'tries.json'));
  }

  /** Every try, newest first; only `asset`'s when one is named. */
  async list(asset?: string): Promise<GroundTry[]> {
    const all = (await this.doc.read()) ?? [];
    return all.filter((t) => !asset || t.asset === asset).sort((a, b) => b.at - a.at);
  }

  /** `asset`'s tries for the Inspector, each with its picture and whether the game shows it now. */
  async shownList(asset: string): Promise<ShownTry[]> {
    const [tries, now, versions, url] = await Promise.all([this.list(asset), this.sources.shown(asset), this.sources.versions?.(asset) ?? [], this.sources.url?.(asset)]);
    const nowAt = now?.made.madeAt;
    return tries.map((t) => {
      const shown = nowAt !== undefined ? t.madeAt === nowAt : t === tries[0];
      const kept = !shown && t.madeAt !== undefined ? versions.find((v) => v.recipe?.at === t.madeAt) : undefined;
      return { ...t, shown, ...(shown && url ? { url: `/${url.replace(/^\//, '')}` } : kept ? { url: kept.url, version: kept.id } : {}) };
    });
  }

  /** Marks the next `count` paints of `asset` as one pick of three. */
  expect(asset: string, count = PICK_OF): string {
    const batch = Date.now().toString(36);
    this.coming.set(asset, { batch, left: count });
    return batch;
  }

  /** Writes down the picture `asset` shows now, just painted; a picture that is no ground is left out. */
  async logShown(asset: string): Promise<void> {
    const now = await this.sources.shown(asset);
    const coming = this.coming.get(asset);
    if (coming && --coming.left <= 0) this.coming.delete(asset);
    this.lastAt = Math.max(Date.now(), this.lastAt + 1);
    if (now) await this.painted(asset, now.check, now.made, this.lastAt, coming?.batch);
  }

  /** Writes down a picture just painted, with what made it and what its checks measured. */
  painted(asset: string, check: GroundCheck, made: MadeBy, at = Date.now(), batch?: string): Promise<GroundTry> {
    return this.change((all) => {
      const entry = entryOf(asset, at, check, made, batch);
      all.push(entry);
      return entry;
    });
  }

  /**
   * The Owner's verdict on the picture `asset` shows now: its try, or when it
   * was painted before the log began, a try written down now. A second
   * verdict replaces the first. `reason` is cut to one word.
   */
  judge(asset: string, verdict: TryVerdict, reason: string | undefined, now: ShownNow = this.sources.shown): Promise<GroundTry> {
    if (!TRY_VERDICTS.includes(verdict)) return Promise.reject(new ArtRequestError('A verdict is keep, close or wrong.'));
    return this.change(async (all) => {
      const found = await now(asset);
      const mine = all.filter((t) => t.asset === asset).sort((a, b) => b.at - a.at);
      let entry = (found?.made.madeAt !== undefined ? mine.find((t) => t.madeAt === found.made.madeAt) : undefined) ?? (found?.made.madeAt === undefined ? mine[0] : undefined);
      if (!entry) {
        if (!found) throw new ArtRequestError('Only a painted ground, water or floor gets a verdict.');
        entry = entryOf(asset, Date.now(), found.check, found.made);
        all.push(entry);
      }
      Object.assign(entry, { verdict, judgedAt: Date.now() });
      const word = oneWord(reason);
      if (word) entry.reason = word;
      else delete entry.reason;
      return entry;
    });
  }

  /**
   * The Owner picks one try of a pick of three: it is put back when a later
   * one is showing, kept, and the others of its three are marked not picked.
   */
  async pick(asset: string, id: string, reason?: string): Promise<GroundTry> {
    const tries = await this.shownList(asset);
    const chosen = tries.find((t) => t.id === id);
    if (!chosen) throw new ArtRequestError('That try is not in the log any more.');
    if (!chosen.shown) {
      if (!chosen.version || !this.sources.restore) throw new ArtRequestError('That picture is not kept any more, so it cannot be put back.');
      await this.sources.restore(asset, chosen.version);
    }
    return this.change((all) => {
      const entry = all.find((t) => t.asset === asset && t.id === id)!;
      for (const t of all) if (t.asset === asset && entry.batch && t.batch === entry.batch && t !== entry) t.picked = false;
      Object.assign(entry, { picked: true, verdict: 'keep', judgedAt: Date.now() });
      const word = oneWord(reason);
      if (word) entry.reason = word;
      return entry;
    });
  }

  /** Reads, changes and writes the log one change at a time. */
  private change<T>(edit: (all: GroundTry[]) => T | Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const all = (await this.doc.read()) ?? [];
      const out = await edit(all);
      await this.doc.write(all.sort((a, b) => a.at - b.at).slice(-MAX_TRIES));
      return out;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }
}
