// The sums behind still scenery (still-scenery.ts): which stretch of a list
// sorted by depth is drawn between one moving thing and the next. No Phaser
// here, so they are tested on their own.

import type { Box } from './cull.ts';

/** A picture that never moves: its box on the screen plane, its depth, and which set of pictures its paint is in. */
export interface Still extends Box {
  depth: number;
  /** Pictures of one page are drawn together; a run never holds two. */
  page: number;
}

/** A stretch of the sorted stills, drawn in one go just before `before`, a place in the list of the others. */
export interface Run {
  before: number;
  from: number;
  to: number;
  page: number;
}

/** Sorts stills far to near; equal depths keep the order they were added in. */
export function sortStills<S extends Still>(stills: S[]): S[] {
  return stills.sort((a, b) => a.depth - b.depth);
}

const offView = (s: Box, view: Box): boolean => s.right < view.left || s.left > view.right || s.bottom < view.top || s.top > view.bottom;

/**
 * The runs of `stills` (sorted) to draw among others at `depths` (sorted
 * too), so each still is behind what is nearer and in front of what is
 * farther. A run ends where another thing or another page comes between, and
 * its ends are trimmed of stills out of `view`. A still at the very depth of
 * another thing is drawn first.
 */
export function stillRuns(stills: readonly Still[], depths: readonly number[], view: Box): Run[] {
  const runs: Run[] = [];
  let run: Run | undefined;
  let before = 0;
  for (let i = 0; i < stills.length; i++) {
    const s = stills[i]!;
    if (offView(s, view)) continue;
    while (before < depths.length && depths[before]! < s.depth) before++;
    if (run && run.before === before && run.page === s.page) run.to = i + 1;
    else runs.push((run = { before, from: i, to: i + 1, page: s.page }));
  }
  return runs;
}

/** Puts something made for each run in its place among `others`. */
export function weave<T>(others: readonly T[], runs: readonly Run[], make: (run: Run, index: number) => T): T[] {
  if (!runs.length) return others as T[];
  const all: T[] = [];
  let next = 0;
  runs.forEach((run, i) => {
    while (next < run.before) all.push(others[next++]!);
    all.push(make(run, i));
  });
  while (next < others.length) all.push(others[next++]!);
  return all;
}
