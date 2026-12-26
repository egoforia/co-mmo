// Which pieces of a building drawn tile by tile show, and where each stands on
// the screen: its outside from afar, one storey opened up while we are on it
// or close by, and the storeys under us seen from upstairs. Plain sums, so
// they can be tested without a browser; tile-buildings.ts draws them.

import { TILE_PIECE_STOREY, TILE_PIECE_U, REVEAL_REACH, boundsOf, footprintOf, layStorey, type SheetPiece, type StandingPiece, type TileBuilding, type TileRect } from '@co-mmo/shared';
import { PROJECTION } from '../projection.ts';
import { floorDepthOffset, floorLift, roomFloorDepth } from './depth.ts';

/** How much bigger the world shows a piece than its picture: half a bay across is one tile's diamond. */
export const TILE_PIECE_SCALE = PROJECTION.ground.width / TILE_PIECE_U;
/** How high a storey's walls stand on the screen, in pixels; more than the height between two floors we walk on (floorLift). */
const STOREY_RISE = TILE_PIECE_STOREY * TILE_PIECE_SCALE;

/** One piece on the screen: its picture's pin goes at (x, y). */
export interface PlacedPiece {
  piece: string;
  x: number;
  y: number;
  depth: number;
  /** The storey it belongs to. */
  storey: number;
  /** Only this much of it shows, in screen pixels up from its pin: what stands under the floor we are on. */
  rise?: number;
}

/** What a building shows: all of it from outside, one storey opened up, or nothing. */
export type TileShowing = 'outside' | 'hidden' | number;

const grounds = new WeakMap<TileBuilding, { tiles: readonly (readonly [number, number])[]; box: TileRect }>();

/** Every tile the building stands on or hangs over. */
function groundOf(b: TileBuilding) {
  let found = grounds.get(b);
  if (!found) {
    const tiles = footprintOf(b.storeys);
    grounds.set(b, (found = { tiles, box: boundsOf(tiles) }));
  }
  return found;
}

/** True when (x, y) is within `reach` tiles of any tile the building stands on or hangs over. */
export function nearTileBuilding(b: TileBuilding, x: number, y: number, reach = REVEAL_REACH): boolean {
  const { tiles, box } = groundOf(b);
  const away = (left: number, top: number, width: number, height: number) => Math.hypot(Math.max(left - x, 0, x - left - width), Math.max(top - y, 0, y - top - height));
  return away(box.x, box.y, box.width, box.height) <= reach && tiles.some(([tx, ty]) => away(tx, ty, 1, 1) <= reach);
}

/**
 * What a building shows someone at `at` of its land on floor `mine`, with
 * `here` the storey underfoot: the storey they are on, the ground one from
 * close by, and its outside otherwise. The world editor can look at a floor
 * with no storey underfoot; what is close by opens then too.
 */
export function tileShowing(b: TileBuilding, at: { x: number; y: number }, mine: number, here?: { building?: string }): TileShowing {
  if (mine < 0) return 'hidden';
  const open = here ? here.building === b.id : nearTileBuilding(b, at.x, at.y);
  return open && mine < b.storeys.length ? mine : 'outside';
}

/** A piece's place on the screen at a storey's height, `ox` and `oy` the land's corner in the world. */
function place(p: StandingPiece, ox: number, oy: number, lift: number, storey: number): PlacedPiece {
  const at = PROJECTION.toScreen(ox + p.x, oy + p.y);
  // Of two pieces at one place the higher storey's goes in front.
  return { piece: p.piece, x: at.x, y: at.y - lift - (p.lift ?? 0) * TILE_PIECE_SCALE, depth: PROJECTION.depth(ox + oy + p.near, 0) + storey * 0.01, storey };
}

/** The whole building from outside, every storey at its full height. */
export function outsidePieces(b: TileBuilding, ox: number, oy: number): PlacedPiece[] {
  return b.storeys.flatMap((_, i) => layStorey(b.storeys, i, 'outside').map((p) => place(p, ox, oy, i * STOREY_RISE, i)));
}

/** One storey opened up: its floor under everyone, its far walls whole and its near walls low. */
export function cutawayPieces(b: TileBuilding, floor: number, ox: number, oy: number): PlacedPiece[] {
  const box = boundsOf(b.storeys[floor]!.tiles);
  return layStorey(b.storeys, floor, 'cutaway').map((p) => {
    const placed = place(p, ox, oy, floorLift(floor), 0);
    return { ...placed, storey: floor, depth: p.flat ? roomFloorDepth(ox + box.x, oy + box.y, floor) : placed.depth + floorDepthOffset(floor) };
  });
}

/** Pieces that lie on top of a storey rather than standing on its floor. */
const ON_TOP = /^(roof|parapet|corner-parapet|hip|eave|corner-eave|chimney|tower-top|dome)\//;
/** Pieces that reach from a storey's floor to its top. */
const FULL_HEIGHT = /^(wall\/|corner\/|tower\/|pillar$)/;

/**
 * The storeys under floor `mine`, seen from up there. Floors we walk on are
 * closer together than the storeys of a building seen from outside, so the
 * walls are cut where the next floor starts and the roofs come down with it.
 */
export function underPieces(b: TileBuilding, mine: number, ox: number, oy: number): PlacedPiece[] {
  return b.storeys.slice(0, mine).flatMap((_, i) => {
    const rise = floorLift(i + 1) - floorLift(i);
    return layStorey(b.storeys, i, 'outside').map((p) => {
      // A roof's picture is pinned to the floor of its storey, a full storey below where it lies.
      const placed = place(p, ox, oy, floorLift(i) - (ON_TOP.test(p.piece) ? STOREY_RISE - rise : 0), i);
      return FULL_HEIGHT.test(p.piece) ? { ...placed, rise } : placed;
    });
  });
}

/** How many rows of a piece's picture to leave out from its top so only `rise` screen pixels above its pin show. */
export function rowsCut([, , , h, , pinY]: SheetPiece, rise: number | undefined): number {
  return rise === undefined ? 0 : Math.min(h, Math.max(0, Math.round(pinY - rise / TILE_PIECE_SCALE)));
}
