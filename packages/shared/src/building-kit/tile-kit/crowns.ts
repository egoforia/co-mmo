import type { TowerPart } from '../../tile-buildings/pieces.ts';
import { CROWN, facet, ring, shrink, spire } from '../crown.ts';
import { prism, rect, type Face, type Paint, type Vec2, type Vec3 } from '../geometry.ts';
import type { Painter, PieceShape } from './shapes.ts';
import { FLAT_ROOF as F, TILE_BAYS as W, TILE_KIT as k, fromCorner } from './sizes.ts';

// The towers and domes of buildings drawn tile by tile. Each is as wide as
// the tiles it takes and is made round the kit's own centre, so the rows of
// its covering meet from facet to facet.

const CENTRE: Vec2 = [0, 0];
/** The belt round a tower at the top of every storey: how high it is and how far it stands out. */
const BELT = { h: 0.09, out: 0.03 };
/** How much higher than a cut wall a cut tower is, so its top shows whole. */
const CUT_OVER = 0.08;
/** How far a dome's drum stays inside the tiles it takes, in bays. */
const DRUM_IN = 0.08;

/** An outline in plan pushed from z0 up to z1. */
const upright = (outline: Vec2[], z0: number, z1: number, side: Paint, top: Paint, part: string): Face[] => prism(outline, [[0, 0, z0], [1, 0, 0], [0, 1, 0]], 0, z1 - z0, { front: top, side }, { part });

/** The plan of a tower or a dome `half` bays from its middle to each flat side. */
const planOf = (square: boolean, half: number): Vec2[] => (square ? rect(-half, half, -half, half) : ring(...CENTRE, half, CROWN.sides));

/** One part of a tower over so many tiles, pinned to the corner of the grid in its middle. */
export function towerShape(part: TowerPart, square: boolean, size: number, top: string | undefined, paint: Painter): PieceShape {
  const half = (size * W) / 2;
  const at = (out: number) => planOf(square, half + out);
  const [stone, plaster] = [paint('stone'), paint('plaster')];
  switch (part) {
    case 'tower':
      return { faces: [...upright(at(0), 0, k.H - BELT.h, plaster, stone, 'tower'), ...upright(at(BELT.out), k.H - BELT.h, k.H, paint('timber'), stone, 'tower.belt')], pin: [0, 0, 0] };
    case 'tower-cut':
      return { faces: upright(at(0), 0, k.floor + k.cut + CUT_OVER, plaster, stone, 'tower.cut'), pin: [0, 0, 0] };
    case 'tower-foot':
      return { faces: footing(at(0), at(k.plinthOut), stone), pin: [0, 0, 0] };
    case 'tower-top':
      return { faces: top === 'flat' ? battlements(at(CROWN.capOut), paint) : capped(at(CROWN.capOut), half + CROWN.capOut, top!, paint), pin: [0, 0, 0] };
  }
}

/** The stone round a tower's foot, only where it stands in front of the tower: it is drawn over it. */
function footing(wall: Vec2[], edge: Vec2[], stone: Paint): Face[] {
  return edge.flatMap((p, i) => {
    const next = (i + 1) % edge.length;
    const q = edge[next]!;
    const towardsCamera = -(p[0] + q[0] + p[1] + q[1]) > 0.1;
    return towardsCamera ? upright([p, q, wall[next]!, wall[i]!], 0, k.plinthH, stone, stone, 'tower.foot') : [];
  });
}

/** A flat tower top behind a parapet with merlons: one on every corner, and more along a wide side. */
function battlements(outline: Vec2[], paint: Painter): Face[] {
  const [stone, plaster] = [paint('stone'), paint('plaster')];
  const [z0, z1, z2] = [k.H, k.H + CROWN.capH, k.H + CROWN.capH + CROWN.parapetH];
  const deck = upright(outline, z0, z1, stone, paint('roof'), 'tower.deck');
  const half = Math.max(...outline.map(([a]) => a));
  const inner = shrink(outline, CENTRE, 1 - CROWN.parapetT / half);
  const spot = (i: number, t: number, from: Vec2[]): Vec2 => {
    const [p, q] = [from[i]!, from[(i + 1) % from.length]!];
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };
  const walls = outline.flatMap((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const gaps = Math.max(1, Math.round((long / CROWN.merlonW - 1) / 2));
    // Half a merlon at either end makes a whole one round the corner.
    const step = 1 / (2 * gaps);
    const part = (from: number, to: number, za: number, zb: number) => upright([spot(i, from, outline), spot(i, to, outline), spot(i, to, inner), spot(i, from, inner)], za, zb, plaster, stone, 'tower.parapet');
    const merlons = Array.from({ length: gaps + 1 }, (_, n) => part(Math.max(0, (2 * n - 0.5) * step), Math.min(1, (2 * n + 0.5) * step), z2, z2 + CROWN.merlonH));
    return [...part(0, 1, z1, z2), ...merlons.flat()];
  });
  return [...deck, ...walls];
}

/** An eave with a pointed roof or a dome on it. */
function capped(outline: Vec2[], half: number, top: string, paint: Painter): Face[] {
  const z = k.H + CROWN.capH;
  const eave = upright(outline, k.H, z, paint('timber'), paint('timber'), 'tower.eave');
  if (top === 'dome') return [...eave, ...cupola(shrink(outline, CENTRE, 1 - CROWN.capOut / half), half - CROWN.capOut, z, paint)];
  return [...eave, ...spire(outline, CENTRE, z, 2 * half * CROWN.cone, paint('roof'), 'tower.roof').faces];
}

/** Bands of flat facets up a quarter circle over an outline, with a finial on its crown. */
function cupola(outline: Vec2[], r: number, z: number, paint: Painter): Face[] {
  const roof = paint('roof');
  const inside: Vec3 = [0, 0, z];
  const last = Math.acos(CROWN.crownR / r);
  const level = (i: number) => {
    const up = (last * i) / CROWN.bands;
    return { plan: shrink(outline, CENTRE, Math.cos(up)), z: z + r * Math.sin(up) };
  };
  const bands = Array.from({ length: CROWN.bands }, (_, i) => {
    const [lo, hi] = [level(i), level(i + 1)];
    const on = ([a, b]: Vec2, height: number): Vec3 => [a, b, height];
    return outline.map((_p, j) => {
      const next = (j + 1) % outline.length;
      return facet([on(lo.plan[j]!, lo.z), on(lo.plan[next]!, lo.z), on(hi.plan[next]!, hi.z), on(hi.plan[j]!, hi.z)], inside, roof, 'dome');
    });
  });
  const crown = level(CROWN.bands);
  const cap = facet(crown.plan.map(([a, b]): Vec3 => [a, b, crown.z]), inside, roof, 'dome');
  return [...bands.flat(), cap, ...spire(ring(...CENTRE, CROWN.finialR, CROWN.sides), CENTRE, crown.z, CROWN.finialH, paint('stone'), 'dome.finial').faces];
}

/** A dome on its drum over so many tiles of flat roof, pinned to their north-west corner. */
export function domeShape(size: number, paint: Painter): PieceShape {
  const r = (size * W) / 2 - DRUM_IN;
  const base = planOf(false, r);
  const z = k.H + F.t;
  const drum = upright(base, z, z + CROWN.drumH, paint('plaster'), paint('stone'), 'dome.drum');
  return { faces: [...drum, ...cupola(base, r, z + CROWN.drumH, paint)], pin: fromCorner(-size / 2, -size / 2) };
}
