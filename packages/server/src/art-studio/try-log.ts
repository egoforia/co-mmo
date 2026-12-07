// The try log (docs/ground-and-water.md, The quality loop): every ground,
// water or building floor painted in the Art Studio is written down with
// what made it (model, cost, words) and what the free checks measured, and
// the Owner gives the picture the game shows a verdict, keep, close or
// wrong, with one word on why. The verdicts are what the limits are later
// tuned from (npm run quality-tune), so the checks keep learning what the
// Owner means by good.
import { resolve } from 'node:path';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';
import type { Recipe } from '../art-recipes.ts';
import type { GroundCheck } from './ground-check.ts';
import { ArtRequestError } from './types.ts';

/** The Owner's verdict on one try. */
export type TryVerdict = 'keep' | 'close' | 'wrong';
export const TRY_VERDICTS: readonly TryVerdict[] = ['keep', 'close', 'wrong'];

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
  /** What each free check measured, by check id, and the ids of those that failed. */
  measures: Record<string, number>;
  failed: string[];
  verdict?: TryVerdict;
  /** One word on why. */
  reason?: string;
  judgedAt?: number;
}

/** The most tries kept, oldest dropped first. */
const MAX_TRIES = 2000;

/** What made a picture, from its recipe: the first step's model, cost and words. */
export function madeBy(recipe: Recipe | undefined): Pick<GroundTry, 'model' | 'usd' | 'prompt'> {
  const step = recipe?.steps[0];
  if (!step) return {};
  return { model: step.model, usd: recipe.steps.reduce((sum, s) => sum + s.usd, 0), prompt: step.prompt.slice(0, 4000) };
}

/** One word, lower case, letters and hyphens only; nothing when there is none. */
export function oneWord(text: unknown): string | undefined {
  const word = String(text ?? '').trim().toLowerCase().split(/\s+/)[0]?.replace(/[^\p{L}-]/gu, '').slice(0, 30);
  return word || undefined;
}

/** A ground's checks and what made it, as `ShownNow` answers; undefined when there are no checks. */
export function shownWith(check: GroundCheck | undefined, recipe: Recipe | undefined): Awaited<ReturnType<ShownNow>> {
  return check && { check, made: madeBy(recipe) };
}

/** A ground's checks and what made it, for the picture the game shows now; undefined for a picture that is no ground. */
export type ShownNow = (asset: string) => Promise<{ check: GroundCheck; made: Pick<GroundTry, 'model' | 'usd' | 'prompt'> } | undefined>;

/** The Art Studio's try log, kept in the database. */
export class TryLog {
  private readonly doc: KeptDoc<GroundTry[]>;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(kept: Kept | undefined, artDir: string, private readonly shown: ShownNow = async () => undefined) {
    this.doc = new KeptDoc(kept, 'art-studio', 'tries', resolve(artDir, 'tries.json'));
  }

  /** Writes down the picture `asset` shows now, just painted; a picture that is no ground is left out. */
  async logShown(asset: string): Promise<void> {
    const now = await this.shown(asset);
    if (now) await this.painted(asset, now.check, now.made);
  }

  /** Every try, newest first; only `asset`'s when one is named. */
  async list(asset?: string): Promise<GroundTry[]> {
    const all = (await this.doc.read()) ?? [];
    return all.filter((t) => !asset || t.asset === asset).sort((a, b) => b.at - a.at);
  }

  /** Writes down a picture just painted, with what made it and what its checks measured. */
  painted(asset: string, check: GroundCheck, made: Pick<GroundTry, 'model' | 'usd' | 'prompt'>, at = Date.now()): Promise<GroundTry> {
    return this.change((all) => {
      const entry: GroundTry = { id: at.toString(36), asset, at, kind: check.kind, ...made, measures: check.measures ?? {}, failed: check.rows.filter((r) => !r.pass).map((r) => r.id) };
      all.push(entry);
      return entry;
    });
  }

  /**
   * The Owner's verdict on the picture `asset` shows now: its newest try, or
   * when it was painted before the log began, a try written down now from
   * `now()`. A second verdict replaces the first. `reason` is cut to one word.
   */
  judge(asset: string, verdict: TryVerdict, reason: string | undefined, now: () => ReturnType<ShownNow> = () => this.shown(asset)): Promise<GroundTry> {
    if (!TRY_VERDICTS.includes(verdict)) return Promise.reject(new ArtRequestError('A verdict is keep, close or wrong.'));
    return this.change(async (all) => {
      let entry = all.filter((t) => t.asset === asset).sort((a, b) => b.at - a.at)[0];
      if (!entry) {
        const found = await now();
        if (!found) throw new ArtRequestError('Only a painted ground, water or floor gets a verdict.');
        const at = Date.now();
        entry = { id: at.toString(36), asset, at, kind: found.check.kind, ...found.made, measures: found.check.measures ?? {}, failed: found.check.rows.filter((r) => !r.pass).map((r) => r.id) };
        all.push(entry);
      }
      Object.assign(entry, { verdict, judgedAt: Date.now() });
      const word = oneWord(reason);
      if (word) entry.reason = word;
      else delete entry.reason;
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
