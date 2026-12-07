// What the Owner's verdicts say about the free checks' limits
// (docs/ground-and-water.md, The quality loop). For each check, the tries
// the Owner kept or picked are set against the ones judged wrong or passed
// over in a pick of three: where the limit lets wrong ones through or turns
// kept ones down, the limit that would have sorted them best is suggested.
// Nothing changes by itself: a suggestion is for the Owner to take, by a
// change to the limit in assets/surface-check.ts.
import { REPEAT_MAX_BLOTCH, REPEAT_MAX_EDGE, REPEAT_MAX_SEAM, SURFACE_MAX_GRAIN, SURFACE_MAX_SPREAD, WATER_MIN_HUE_STEP, WATER_MIN_STEP } from '../assets/surface-check.ts';
import { TILE_MAX_LIGHTNESS } from '../assets/style-check.ts';
import type { GroundTry } from './try-log.ts';

/** One check's limit: the measure it reads, its name for the Owner, and whether a value must stay under (`max`) or over (`min`) it. */
interface Limit { measure: string; label: string; limit: number; bound: 'max' | 'min'; abs?: boolean }

/** The limits the verdicts are set against, as the Ground checks show them. */
export const TUNED_LIMITS: readonly Limit[] = [
  { measure: 'spread', label: 'Big contrast', limit: SURFACE_MAX_SPREAD, bound: 'max' },
  { measure: 'grain', label: 'Fine detail', limit: SURFACE_MAX_GRAIN, bound: 'max' },
  { measure: 'lightness', label: 'Dark enough', limit: TILE_MAX_LIGHTNESS, bound: 'max' },
  { measure: 'seam', label: 'Edges meet', limit: REPEAT_MAX_SEAM, bound: 'max' },
  { measure: 'edge', label: 'Even to the edges', limit: REPEAT_MAX_EDGE, bound: 'max', abs: true },
  { measure: 'blotch', label: 'No big patches', limit: REPEAT_MAX_BLOTCH, bound: 'max' },
  { measure: 'shoreLightness', label: 'Shore, by lightness', limit: WATER_MIN_STEP, bound: 'min' },
  { measure: 'shoreColour', label: 'Shore, by colour', limit: WATER_MIN_HUE_STEP, bound: 'min' },
];

/** How many kept and how many turned-down tries a check needs before anything is suggested. */
export const MIN_EACH = 5;

/** What the verdicts say about one check. */
export interface LimitReport {
  measure: string;
  label: string;
  limit: number;
  bound: 'max' | 'min';
  /** Tries kept or picked, and tries judged wrong or passed over, that this check measured. */
  kept: number;
  turnedDown: number;
  /** Kept tries the limit fails, and turned-down tries it passes. */
  keptFailed: number;
  turnedDownPassed: number;
  /** The limit that would have sorted the verdicts best, when it does clearly better than today's. */
  suggest?: number;
  /** In plain words, for the Owner. */
  says: string;
}

/** True when a try is kept by the Owner, false when turned down, undefined when it says nothing (no verdict, or Close). */
export function keptOrNot(t: GroundTry): boolean | undefined {
  if (t.verdict === 'keep' || t.picked === true) return true;
  if (t.verdict === 'wrong' || (t.picked === false && t.verdict !== 'close')) return false;
  return undefined;
}

const passes = (l: Limit, value: number, limit = l.limit) => (l.bound === 'max' ? value <= limit : value >= limit);
const round = (v: number) => Math.round(v * 10) / 10;

/** Each check's limit set against the Owner's verdicts, with a suggested limit where the verdicts clearly sort better by another. */
export function tuneLimits(tries: readonly GroundTry[]): LimitReport[] {
  return TUNED_LIMITS.map((l) => {
    const judged = tries.flatMap((t) => {
      const kept = keptOrNot(t);
      const raw = t.measures[l.measure];
      return kept === undefined || raw === undefined ? [] : [{ kept, value: l.abs ? Math.abs(raw) : raw }];
    });
    const kept = judged.filter((j) => j.kept).length;
    const turnedDown = judged.length - kept;
    const wrongAt = (limit: number) => judged.filter((j) => j.kept !== passes(l, j.value, limit)).length;
    const keptFailed = judged.filter((j) => j.kept && !passes(l, j.value)).length;
    const turnedDownPassed = judged.filter((j) => !j.kept && passes(l, j.value)).length;
    const base = { measure: l.measure, label: l.label, limit: l.limit, bound: l.bound, kept, turnedDown, keptFailed, turnedDownPassed };
    if (kept < MIN_EACH || turnedDown < MIN_EACH) {
      return { ...base, says: `Not enough verdicts yet: ${kept} kept and ${turnedDown} turned down, ${MIN_EACH} of each are needed.` };
    }
    // Try a limit halfway between each pair of neighbouring values; keep the one that sorts the verdicts best.
    const values = [...new Set(judged.map((j) => j.value))].sort((a, b) => a - b);
    let best = { limit: l.limit, wrong: wrongAt(l.limit) };
    for (let i = 0; i + 1 < values.length; i++) {
      const limit = round((values[i]! + values[i + 1]!) / 2);
      const wrong = wrongAt(limit);
      if (wrong < best.wrong) best = { limit, wrong };
    }
    const today = wrongAt(l.limit);
    // A suggestion only when it sorts clearly better: at least two more verdicts, and a tenth of them.
    if (today - best.wrong >= Math.max(2, Math.ceil(judged.length / 10))) {
      return { ...base, suggest: best.limit, says: `Today's limit (${l.limit}) disagrees with ${today} of your ${judged.length} verdicts; ${best.limit} would disagree with ${best.wrong}.` };
    }
    if (!today) return { ...base, says: `Agrees with all ${judged.length} of your verdicts.` };
    return { ...base, says: `Disagrees with ${today} of your ${judged.length} verdicts, but no other limit does clearly better: the look itself decides those, not this check.` };
  });
}
