import type { WallSide } from '../edge-walls.ts';
import { cornerInside, crownNear, edgeInside, fullTowers, towerTops, towerWalls, towersCut } from './crown-layout.ts';
import { domeTiles, towersOn, towersThrough } from './crowns.ts';
import { CHIMNEY_SPOTS, HIP_RISE, HIP_STEPS, hipRoof } from './hips.ts';
import { FAR_SIDES, NEAR_SIDES, PILLAR_PIECE, chimneyPiece, cornerEavePiece, cornerPiece, cornerShows, eavePiece, fillUnder, flatPiece, hipPiece, parapetPiece, wallPiece, type WallEnd, type WallFill, type WallPart } from './pieces.ts';
import { ACROSS, coverOf, outsideEdges, wallRuns, type EdgeFill, type PlanEdge, type PlanTile, type StoreyPlan } from './plan.ts';

// Laying a tile building out as pictures: which piece stands on which corner
// of the grid, and in what order. Everything sorts by how near the camera it
// stands (x + y), so walkers pass behind and in front of a wing, and through
// a courtyard, as they do with any other thing in the world.

/** How a storey is shown: from outside, or as a cutaway with its near walls low and its room in view. */
export type StoreyView = 'outside' | 'cutaway';

/** One piece standing in the world. */
export interface StandingPiece {
  piece: string;
  /** The corner of the grid it is pinned to. */
  x: number;
  y: number;
  /** Where it sorts among everything standing on the land, as a place's x + y. */
  near: number;
  /** How far above its storey's own height it is, in pieces' pixels: a roof's steps. */
  lift?: number;
  /** Laid flat under everyone on that floor, not standing among them. */
  flat?: boolean;
}

/** The storeys as cover tests; one that is not there covers nothing. */
const covers = (storeys: readonly StoreyPlan[], i: number) => coverOf(storeys[i]?.tiles ?? []);

/** Tiles of one straight wall with how each is dressed: pairs of plain tiles share a panel, everything else stands between posts. */
export function dressRun(fills: readonly EdgeFill[]): { fill: WallFill; start: WallEnd; end: WallEnd }[] {
  const out: { fill: WallFill; start: WallEnd; end: WallEnd }[] = [];
  for (let n = 0; n < fills.length; n++) {
    const pair = fills[n] === 'door-start' || (fills[n] === 'wall' && fills[n + 1] === 'wall');
    const start: WallEnd = n ? 'post' : 'corner';
    if (!pair) {
      out.push({ fill: fills[n] === 'window' ? 'window' : 'plain', start, end: n === fills.length - 1 ? 'corner' : 'post' });
      continue;
    }
    const [a, b] = fills[n] === 'door-start' ? (['door-start', 'door-end'] as const) : (['panel-start', 'panel-end'] as const);
    n++;
    out.push({ fill: a, start, end: 'middle' }, { fill: b, start: 'middle', end: n === fills.length - 1 ? 'corner' : 'post' });
  }
  return out;
}

/** Where a tile's wall starts (its western or northern corner), and how near its middle is. */
function edgeAt([x, y]: PlanTile, side: WallSide): { x: number; y: number; near: number } {
  const at = { x: x + (side === 'east' ? 1 : 0), y: y + (side === 'south' ? 1 : 0) };
  return { ...at, near: at.x + at.y + 0.5 };
}

/** Which of the four tiles round a corner of the grid are covered. */
const maskAt = (on: (x: number, y: number) => boolean, x: number, y: number) => (on(x - 1, y - 1) ? 1 : 0) + (on(x, y - 1) ? 2 : 0) + (on(x - 1, y) ? 4 : 0) + (on(x, y) ? 8 : 0);

/** The four tiles round every corner where an outline turns, as a mask (CORNER_MASKS). */
export function cornersOf(tiles: readonly PlanTile[]): { x: number; y: number; mask: number }[] {
  const on = coverOf(tiles);
  const seen = new Set<string>();
  const out: { x: number; y: number; mask: number }[] = [];
  for (const [tx, ty] of tiles) {
    for (const [x, y] of [[tx, ty], [tx + 1, ty], [tx, ty + 1], [tx + 1, ty + 1]] as const) {
      const key = `${x},${y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const mask = maskAt(on, x, y);
      const count = [1, 2, 4, 8].filter((b) => mask & b).length;
      if (count % 2) out.push({ x, y, mask });
    }
  }
  return out;
}

/** The walls of storey `i` on some sides, dressed and laid as one part each. */
function walls(plan: StoreyPlan, sides: readonly WallSide[], parts: readonly WallPart[], only: (part: WallPart, tile: PlanTile, side: WallSide) => boolean, inside: (edge: PlanEdge) => boolean): StandingPiece[] {
  // The wall beside a tower ends at a post there, as it does at a window.
  const fills = new Map(outsideEdges(plan).map((e) => [`${e.x},${e.y},${e.side}`, inside([e.x, e.y, e.side]) ? 'window' : e.fill]));
  return wallRuns(plan.tiles).filter((r) => sides.includes(r.side)).flatMap(({ side, tiles }) =>
    dressRun(tiles.map(([x, y]) => fills.get(`${x},${y},${side}`)!)).flatMap((d, n) =>
      parts.filter((part) => !inside([...tiles[n]!, side]) && only(part, tiles[n]!, side)).map((part): StandingPiece => ({ piece: wallPiece(part, side, fillUnder(part, d.fill), d.start, d.end), ...edgeAt(tiles[n]!, side) }))));
}

/** Everything a storey's roof runs up to: its own tiles and those of the storey above, whose walls rise from it with no edge there. */
const roofedOver = (storeys: readonly StoreyPlan[], i: number): PlanTile[] => [...storeys[i]!.tiles, ...(storeys[i + 1]?.tiles ?? []).filter(([x, y]) => !covers(storeys, i)(x, y))];

/** How many steps storey `i`'s hipped roof may climb. */
const hipSteps = (storeys: readonly StoreyPlan[], i: number) => (storeys[i + 1]?.tiles.some(([x, y]) => covers(storeys, i)(x, y)) ? HIP_STEPS.underWalls : HIP_STEPS.top);

/** Whether a chimney can stand on a tile of storey `i`'s roof: open to the sky, and level, on one slope or on a straight ridge. */
export function chimneyFits(storeys: readonly StoreyPlan[], i: number, tile: PlanTile): boolean {
  if (!storeys[i] || !covers(storeys, i)(...tile) || covers(storeys, i + 1)(...tile)) return false;
  if (coverOf([...towersOn(storeys, i), ...(storeys[i].domes ?? []).flatMap(domeTiles)])(...tile)) return false;
  return storeys[i].roof !== 'hip' || Object.hasOwn(CHIMNEY_SPOTS, hipRoof(coverOf(roofedOver(storeys, i)), hipSteps(storeys, i))(tile).shape);
}

/** The tiles of storey `i`'s roof: flat, or hipped with its steps, and any chimneys through it. */
function roofTiles(storeys: readonly StoreyPlan[], i: number, open: PlanTile[], built: PlanTile[]): StandingPiece[] {
  const { roof, chimneys } = storeys[i]!;
  const at = roof === 'hip' ? hipRoof(coverOf(built), hipSteps(storeys, i)) : () => ({ shape: 'flat', step: 0 });
  const stack = coverOf(chimneys ?? []);
  const under = crownNear(storeys, i);
  return open.flatMap(([x, y]): StandingPiece[] => {
    const { shape, step } = at([x, y]);
    const place = { x, y, near: under(x, y) ?? x + y + 1.6, ...(step ? { lift: step * HIP_RISE } : {}) };
    const spot = stack(x, y) && CHIMNEY_SPOTS[shape];
    return [{ piece: hipPiece(shape, x, y), ...place }, ...(spot ? [{ piece: chimneyPiece(spot), ...place }] : [])];
  });
}

/** The roof over every tile of storey `i` with no storey on it, and the parapet or eaves along its open edges. */
function roofs(storeys: readonly StoreyPlan[], i: number): StandingPiece[] {
  const above = covers(storeys, i + 1);
  const open = storeys[i]!.tiles.filter(([x, y]) => !above(x, y));
  const built = roofedOver(storeys, i);
  const hipped = storeys[i]!.roof === 'hip';
  const on = coverOf(built);
  const roofed = coverOf(open);
  const out = roofTiles(storeys, i, open, built);
  const towers = towersThrough(storeys, i);
  const [inside, cornerIn] = [edgeInside(towers), cornerInside(towers)];
  const runs = wallRuns(built);
  for (const { side, tiles } of runs) {
    tiles.forEach((t, n) => {
      if (!roofed(...t) || inside([...t, side])) return;
      const at = edgeAt(t, side);
      const along = side === 'north' || side === 'south' ? t[0] : t[1];
      out.push({ piece: (hipped ? eavePiece : parapetPiece)(side, n === 0, n === tiles.length - 1, along), ...at, near: at.near + 0.2 });
    });
  }
  for (const { x, y, mask } of cornersOf(built)) {
    const round = [[x - 1, y - 1], [x, y - 1], [x - 1, y], [x, y]] as const;
    // An outer corner belongs to its one tile; an inner one is there when a roof reaches it.
    if (!cornerIn(x, y) && round.some(([tx, ty]) => on(tx, ty) && roofed(tx, ty))) out.push({ piece: hipped ? cornerEavePiece(mask) : cornerPiece('corner-parapet', mask), x, y, near: x + y + 0.2 });
  }
  return out;
}

/**
 * The pieces of storey `i` of a building in one view. From outside it is the
 * walls that face the camera and any roof with no storey on it; as a cutaway,
 * its floor, the inside of its far walls, and its near walls cut low.
 */
export function layStorey(storeys: readonly StoreyPlan[], i: number, view: StoreyView): StandingPiece[] {
  const plan = storeys[i]!;
  const below = covers(storeys, i - 1);
  const out: StandingPiece[] = (plan.pillars ?? []).map(([x, y]) => ({ piece: PILLAR_PIECE, x, y, near: x + y + 1 }));
  // A wall over open air needs a beam of its own; one on a wall, or rising from a roof, does not.
  const hangs = ([x, y]: PlanTile, side: WallSide) => i > 0 && !below(x, y) && !below(x + ACROSS[side][0], y + ACROSS[side][1]);
  const wants = (part: WallPart, tile: PlanTile, side: WallSide) => (part === 'foot' ? i === 0 : part !== 'under' || hangs(tile, side));
  // Outside, a tower hides whatever runs into it. Opened up, one cut low hides only the low walls.
  const towers = towersThrough(storeys, i);
  const hides = view === 'outside' ? towers : fullTowers(storeys, i);
  const [inNear, inFar, cornerIn] = [edgeInside(towers), edgeInside(hides), cornerInside(hides)];
  const corners = cornersOf(plan.tiles).filter((c) => !cornerIn(c.x, c.y));
  // So does a corner, unless the same one is right under it or roof runs up to it all round.
  const held = ({ x, y, mask }: { x: number; y: number; mask: number }) => mask === maskAt(below, x, y) || (mask | maskAt(below, x, y)) === 15;
  const at = (part: 'corner' | 'corner-cut' | 'corner-foot' | 'corner-under') => corners
    .filter((c) => cornerShows(part, c.mask) && (part === 'corner-foot' ? !i : part !== 'corner-under' || (i > 0 && !held(c))))
    .map(({ x, y, mask }): StandingPiece => ({ piece: cornerPiece(part, mask), x, y, near: x + y }));
  if (view === 'outside') {
    out.push(...walls(plan, NEAR_SIDES, ['under', 'wall', 'foot'], wants, inNear), ...at('corner-under'), ...at('corner'), ...at('corner-foot'), ...towerWalls(storeys, i), ...roofs(storeys, i), ...towerTops(storeys, i));
  } else {
    out.push(
      ...plan.tiles.map(([x, y]): StandingPiece => ({ piece: flatPiece('floor', x, y), x, y, near: x + y + 1, flat: true })),
      ...walls(plan, FAR_SIDES, ['wall'], () => true, inFar),
      ...walls(plan, NEAR_SIDES, ['under', 'stub', 'foot'], wants, inNear),
      ...at('corner-under'), ...at('corner-cut'), ...at('corner-foot'),
      ...towersCut(storeys, i),
    );
  }
  // Farther ones first; what shares a place keeps the order it was laid in.
  return out.sort((a, b) => Number(Boolean(b.flat)) - Number(Boolean(a.flat)) || a.near - b.near);
}
