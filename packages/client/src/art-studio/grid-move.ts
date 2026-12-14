// Moving a picture on the Place canvas along the isometric grid. W A S D and
// the arrows step it the way the game's arrow keys walk a player (PR #72): Up
// is north (up and to the right), Right east, Down south, Left west. A press
// is a quarter of a tile, Shift a whole tile, Alt one screen pixel straight
// across. Steps land on the grid's quarter marks, so a run of presses never
// drifts off it. Only set pieces and scenery move this way, and only while
// their "Can be moved" switch is on (AssetFit.fixed).

import { ISO_TILE } from '@co-mmo/shared';
import type { FitState } from './fit-tool.ts';

/** Groups whose pictures can be dragged and stepped on the canvas. */
export const MOVE_GROUPS = ['pieces', 'scenery'];

/** How big one step is. */
export type StepSize = 'quarter' | 'tile' | 'pixel';

const HALF_W = ISO_TILE.width / 2;
const HALF_H = ISO_TILE.height / 2;
/** Grid steps, in tiles, for each size but a pixel. */
const TILES: Record<Exclude<StepSize, 'pixel'>, number> = { quarter: 0.25, tile: 1 };

/** True when this asset's picture may be dragged or stepped now. */
export function canMove(group: string, state: Pick<FitState, 'fixed'> | undefined): boolean {
  return !!state && MOVE_GROUPS.includes(group) && !state.fixed;
}

/** A move on screen, in game pixels, as tiles along the grid's two edges (east, south). */
export function toGrid(x: number, y: number): { east: number; south: number } {
  return { east: (x / HALF_W + y / HALF_H) / 2, south: (y / HALF_H - x / HALF_W) / 2 };
}

/** Tiles along the grid's edges as a move on screen, in game pixels. */
export function fromGrid(east: number, south: number): { x: number; y: number } {
  return { x: (east - south) * HALF_W, y: (east + south) * HALF_H };
}

const snap = (n: number, q: number) => Math.round(n / q) * q;

/** One press of a moving key: its way along the grid ([east, south]), its way straight across the screen, and how far. */
export interface GridStep {
  grid: [number, number];
  screen: [number, number];
  size: StepSize;
}

/**
 * Where an offset (picture pixels, drawn at `scale`) lands after one step:
 * a quarter or whole tile along the grid, ending on the nearest quarter mark
 * (so a whole-tile step from a quarter mark keeps the quarter), or one screen
 * pixel over for a pixel step. The result is in whole picture pixels, as fits
 * are kept, rounded once here so a step there and back returns to the start.
 */
export function stepOffset(offset: [number, number], step: GridStep, scale: number): [number, number] {
  if (step.size === 'pixel') {
    // At least one picture pixel, the same size each way, so Alt there-and-back never drifts.
    const by = (n: number) => (n ? Math.sign(n) * Math.max(1, Math.round(Math.abs(n) / scale)) : 0);
    return [offset[0] + by(step.screen[0]), offset[1] + by(step.screen[1])];
  }
  const q = TILES[step.size];
  const g = toGrid(offset[0] * scale, offset[1] * scale);
  return onMark(g.east + step.grid[0] * q, g.south + step.grid[1] * q, scale);
}

/** An offset snapped to the grid's quarter marks, for a drag with Shift held. */
export function snapOffset(offset: [number, number], scale: number): [number, number] {
  const g = toGrid(offset[0] * scale, offset[1] * scale);
  return onMark(g.east, g.south, scale);
}

/** The whole picture pixel nearest the quarter mark closest to a place on the grid. */
function onMark(east: number, south: number, scale: number): [number, number] {
  const to = fromGrid(snap(east, 0.25), snap(south, 0.25));
  return [Math.round(to.x / scale), Math.round(to.y / scale)];
}

/** A move in words, by tiles along the grid: "0.25 tile east, 0.5 tile north", or "on its tiles". */
export function moveWords(offset: [number, number], scale: number): string {
  const g = toGrid(offset[0] * scale, offset[1] * scale);
  const part = (n: number, plus: string, minus: string) => {
    const r = Math.round(n * 100) / 100;
    return r ? `${Math.abs(r)} ${Math.abs(r) === 1 ? 'tile' : 'tiles'} ${r > 0 ? plus : minus}` : '';
  };
  return [part(g.east, 'east', 'west'), part(g.south, 'south', 'north')].filter(Boolean).join(', ') || 'on its tiles';
}
