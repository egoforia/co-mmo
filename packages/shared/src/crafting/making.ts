// Making takes time (Crafting book v2, the Owner's choice on 2026-12-01):
// every item takes CRAFT_MS, one or many, with no cap on how many. The
// server makes them one by one, checking each, and stops on a hit, a walk
// away, running out, or Stop. The game is meant to be harsh.

/** How long one item takes to make, ms. */
export const CRAFT_MS = 5000;

/** How far a player may drift from where they started making before it stops, tiles. */
export const CRAFT_STAY = 0.75;

/** How many to make: a number, or as many as the bag allows. */
export type MakeCount = number | 'all';

/** True for a count the server accepts: a whole number from 1, or "all". */
export function isMakeCount(v: unknown): v is MakeCount {
  return v === 'all' || (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 1_000_000);
}

/** "3 of 10 made", or "3 made so far" when making all you can. */
export function makingWords(done: number, total: MakeCount): string {
  return total === 'all' ? `${done} made so far` : `${done} of ${total} made`;
}
