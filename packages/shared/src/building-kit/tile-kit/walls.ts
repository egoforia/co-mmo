import type { WallSide } from '../../edge-walls.ts';
import type { WallEnd, WallFill, WallPart } from '../../tile-buildings/pieces.ts';
import { Z, add, arch, cross, offsetRing, prism, rect, scale, type Face, type Mapping, type Paint, type PrismPaint, type Vec2, type Vec3 } from '../geometry.ts';
import { RUNS } from '../sizes.ts';
import { CORNER, KIT_SIDE, LAP, TILE_BAYS as W, TILE_KIT as k } from './sizes.ts';
import type { Painter, PieceShape } from './shapes.ts';

// One tile of wall, footing, cut wall or underbeam. A pair of tiles (a panel
// or a doorway) is built whole and then cut to its tile, so the two halves
// always meet. Along a wall, x runs left to right as seen from outside, as in
// the rest of the kit; the piece's own start is its western or northern end.

/** A flat outline pushed through the wall from depth d0 to d1. */
interface Slab {
  outline: Vec2[];
  holes?: Vec2[][];
  d0: number;
  d1: number;
  paint: PrismPaint;
}

/** What a wall tile is built from: where its pair starts, how long the pair is, and the stretch of it this piece keeps. */
interface Stretch {
  /** A point at x along the wall and y up, d proud of its centre line. */
  at: (x: number, y: number, d?: number) => Vec3;
  frame: [Vec3, Vec3, Vec3];
  length: number;
  /** Where this tile's own start is. */
  pin: Vec3;
  /** The tile itself, and what is kept of it: less at a corner, a lap more at the end nearer the camera. */
  tile: [number, number];
  keep: [number, number];
}

const isPair = (fill: WallFill) => fill !== 'plain' && fill !== 'window';
const isSecond = (fill: WallFill) => fill === 'panel-end' || fill === 'door-end';

function stretchOf(side: WallSide, fill: WallFill, start: WallEnd, end: WallEnd): Stretch {
  const { out } = RUNS[KIT_SIDE[side]];
  const ex = cross(Z, out);
  const length = isPair(fill) ? 2 * W : W;
  // How far along the pair this tile starts, west to east or north to south.
  const from = isSecond(fill) ? W : 0;
  // Seen from outside, south and west walls run the same way as the grid; the other two run backwards.
  const same = side === 'south' || side === 'west';
  const along = scale(ex, same ? 1 : -1);
  const o: Vec3 = same ? [0, 0, 0] : scale(along, length);
  const [lo, hi] = [from + (start === 'corner' ? CORNER : 0), from + W - (end === 'corner' ? CORNER : 0) + LAP];
  const flip = ([a, b]: [number, number]): [number, number] => (same ? [a, b] : [length - b, length - a]);
  return { at: (x, y, d = 0) => add(add(add(o, scale(ex, x)), scale(Z, y)), scale(out, d)), frame: [o, ex, Z], length, pin: scale(along, from), tile: flip([from, from + W]), keep: flip([lo, hi]) };
}

/** An outline cut to the stretch lo..hi along the wall; undefined when nothing is left. */
function clip(outline: Vec2[], [lo, hi]: [number, number]): Vec2[] | undefined {
  let pts = outline;
  for (const [edge, sign] of [[lo, 1], [hi, -1]] as const) {
    const inside = (p: Vec2) => (p[0] - edge) * sign >= -1e-9;
    pts = pts.flatMap((p, i) => {
      const q = pts[(i + 1) % pts.length]!;
      const out: Vec2[] = inside(p) ? [p] : [];
      if (inside(p) !== inside(q)) out.push([edge, p[1] + ((q[1] - p[1]) * (edge - p[0])) / (q[0] - p[0])]);
      return out;
    });
  }
  const wide = Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
  return pts.length > 2 && wide > 1e-6 ? pts : undefined;
}

const fit = (bl: Vec3, br: Vec3, tl: Vec3): Mapping => ({ kind: 'fit', bl, br, tl });

/** One piece of wall. */
export function wallShape(part: WallPart, side: WallSide, fill: WallFill, start: WallEnd, end: WallEnd, paint: Painter): PieceShape {
  const s = stretchOf(side, fill, start, end);
  const { slabs, posts } = PARTS[part](s, side, fill, start, end, paint);
  const faces: Face[] = [];
  for (const slab of slabs) {
    const outline = clip(slab.outline, s.keep);
    if (outline) faces.push(...prism(outline, s.frame, slab.d0, slab.d1, slab.paint, { holes: slab.holes ?? [], part: `${part}.${side}` }));
  }
  const upright = paint('timber', Z);
  const top = paint('timber');
  for (const [from, to] of posts) {
    for (const right of [false, true]) {
      const outline = clip(rect(...postAt(s, side, start, end, right), from, to), s.keep);
      if (outline) faces.push(...prism(outline, s.frame, -k.post / 2, k.post / 2, { front: upright, back: upright, side: (n) => (n[2] > 0.5 ? top : upright) }, { part: `${part}.${side}.post` }));
    }
  }
  return { faces, pin: s.pin };
}

/** Where the half post at the left (or right) end of a tile stands along the wall; no width when there is none. */
function postAt(s: Stretch, side: WallSide, start: WallEnd, end: WallEnd, right: boolean): [number, number] {
  const same = side === 'south' || side === 'west';
  const here = right === same ? end : start;
  const x = right ? s.tile[1] : s.tile[0];
  const h = here === 'post' ? k.post / 2 : 0;
  return [x - h, x + h];
}

type Built = { slabs: Slab[]; posts: [number, number][] };

const PARTS: Record<WallPart, (s: Stretch, side: WallSide, fill: WallFill, start: WallEnd, end: WallEnd, paint: Painter) => Built> = {
  wall: fullWall,
  foot: footing,
  stub,
  under,
};

/** A whole wall, a storey high: near walls as seen from outside, far ones as seen from the room. */
function fullWall(s: Stretch, side: WallSide, fill: WallFill, start: WallEnd, end: WallEnd, paint: Painter): Built {
  const near = side === 'south' || side === 'east';
  const top = k.H - k.plateH;
  // The floor hides the foot of a wall seen from the room.
  const z0 = near ? 0 : k.floor;
  const half = k.post / 2;
  const panel = fill === 'panel-start' || fill === 'panel-end';
  const front: Paint = panel ? { tex: 'panel', mapping: fit(s.at(half, 0, k.t / 2), s.at(s.length - half, 0, k.t / 2), s.at(half, top, k.t / 2)) } : paint('plaster');
  const back: Paint = { tex: 'inside', mapping: fit(s.at(s.length - half, 0, -k.t / 2), s.at(half, 0, -k.t / 2), s.at(s.length - half, top, -k.t / 2)) };
  const hole = openingOf(s, side, fill, start, end);
  const slabs: Slab[] = [];
  if (fill === 'door-start' || fill === 'door-end') {
    const [x0, x1] = [Math.min(...hole!.map((p) => p[0])), Math.max(...hole!.map((p) => p[0]))];
    // A notch from the threshold up round the arch, so either half is one outline.
    const round = [...hole!.slice(2)].reverse();
    slabs.push({ outline: [[0, z0], [x0, z0], ...round.filter((p) => p[1] > k.floor), [x1, z0], [s.length, z0], [s.length, top], [0, top]], d0: -k.t / 2, d1: k.t / 2, paint: { front, back, side: paint('plaster') } });
    // The threshold under the leaf.
    if (z0 < k.floor) slabs.push({ outline: rect(x0, x1, z0, k.floor), d0: -k.t / 2, d1: k.t / 2, paint: { front: paint('stone'), side: paint('stone') } });
  } else {
    slabs.push({ outline: rect(0, s.length, z0, top), ...(hole ? { holes: [hole] } : {}), d0: -k.t / 2, d1: k.t / 2, paint: { front, back, side: paint('plaster') } });
  }
  if (hole) slabs.push(...dressing(s, hole, fill === 'window' ? 'window' : 'door', paint));
  const timber = paint('timber', s.frame[1]);
  // From outside only the beam's outer half can show; its top inside is under a roof or a floor.
  slabs.push({ outline: rect(0, s.length, top, k.H), d0: near ? 0 : -k.plateW / 2, d1: k.plateW / 2, paint: { front: timber, back: timber, side: timber } });
  return { slabs, posts: [[z0, top]] };
}

/** The opening of a doorway (in the middle of its pair) or a window (in the middle of the wall left between its posts). */
function openingOf(s: Stretch, side: WallSide, fill: WallFill, start: WallEnd, end: WallEnd): Vec2[] | undefined {
  if (fill === 'door-start' || fill === 'door-end') return arch(s.length / 2 - k.doorW / 2, k.doorW, k.floor, k.doorH, k.doorFacets);
  if (fill !== 'window') return undefined;
  const same = side === 'south' || side === 'west';
  const room = (e: WallEnd) => (e === 'corner' ? CORNER : k.post / 2);
  const [lo, hi] = [room(same ? start : end), W - room(same ? end : start)];
  const w = Math.min(k.winW, hi - lo - 2 * k.trimW);
  const c = Math.min(Math.max(W / 2, lo + w / 2 + k.trimW), hi - w / 2 - k.trimW);
  return rect(c - w / 2, c + w / 2, k.winSill, k.winSill + k.winH);
}

/** What stands in an opening: the leaf or the pane, the timber round it, and a window's sill. */
function dressing(s: Stretch, hole: Vec2[], kind: 'door' | 'window', paint: Painter): Slab[] {
  const lf = k.leaf / 2;
  const [xs, ys] = [hole.map((p) => p[0]), hole.map((p) => p[1])];
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const outside: Paint = { tex: kind, mapping: fit(s.at(x0, y0, lf), s.at(x1, y0, lf), s.at(x0, y1, lf)) };
  const inside: Paint = { tex: kind, mapping: fit(s.at(x1, y0, -lf), s.at(x0, y0, -lf), s.at(x1, y1, -lf)) };
  const slabs: Slab[] = [{ outline: hole, d0: -lf, d1: lf, paint: { front: outside, back: inside } }];
  for (const q of offsetRing(hole, k.trimW, kind === 'door')) {
    const g = paint('timber', add(scale(s.frame[1], q[1]![0] - q[0]![0]), scale(Z, q[1]![1] - q[0]![1])));
    slabs.push({ outline: q, d0: k.t / 2, d1: k.t / 2 + k.trimD, paint: { front: g, side: g } }, { outline: q, d0: -k.t / 2 - k.trimD, d1: -k.t / 2, paint: { back: g, side: g } });
  }
  if (kind === 'window') {
    const g = paint('timber', s.frame[1]);
    const sy = y0 - k.trimW;
    slabs.push({ outline: rect(x0 - k.trimW, x1 + k.trimW, sy - 0.05, sy), d0: k.t / 2, d1: k.t / 2 + k.trimD + k.sillD, paint: { front: g, side: g } });
  }
  return slabs;
}

/** The width of a doorway with its trim, along its pair. */
const doorSpan = (s: Stretch): [number, number] => [s.length / 2 - k.doorW / 2 - k.trimW, s.length / 2 + k.doorW / 2 + k.trimW];

/** The stone footing outside a ground wall, with a notch at a doorway. */
function footing(s: Stretch, _side: WallSide, fill: WallFill, _start: WallEnd, _end: WallEnd, paint: Painter): Built {
  const h = k.plinthH;
  const stone = paint('stone');
  return { slabs: [{ outline: notched(s, fill, 0, h), d0: k.t / 2, d1: CORNER, paint: { front: stone, side: stone } }], posts: [] };
}

/** A near wall cut low for a cutaway, with a gap at a doorway. Its posts stand a little proud of the cut. */
function stub(s: Stretch, _side: WallSide, fill: WallFill, _start: WallEnd, _end: WallEnd, paint: Painter): Built {
  const h = k.floor + k.cut;
  const plaster = paint('plaster');
  return { slabs: [{ outline: notched(s, fill, 0, h), d0: -k.t / 2, d1: k.t / 2, paint: { front: plaster, side: plaster } }], posts: [[0, h + 0.04]] };
}

/** A low wall's outline, down to the threshold across a doorway. */
function notched(s: Stretch, fill: WallFill, y0: number, y1: number): Vec2[] {
  if (fill !== 'door-start' && fill !== 'door-end') return rect(0, s.length, y0, y1);
  const [a, b] = doorSpan(s);
  return [[0, y0], [s.length, y0], [s.length, y1], [b, y1], [b, k.floor], [a, k.floor], [a, y1], [0, y1]];
}

/** The beam under a wall that hangs over the storey below. */
function under(s: Stretch, _side: WallSide, _fill: WallFill, _start: WallEnd, _end: WallEnd, paint: Painter): Built {
  const timber = paint('timber', s.frame[1]);
  return { slabs: [{ outline: rect(0, s.length, -k.plateH, 0), d0: 0, d1: k.plateW / 2, paint: { front: timber, side: timber } }], posts: [] };
}
