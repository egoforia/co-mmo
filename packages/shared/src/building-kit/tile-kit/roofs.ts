import type { WallSide } from '../../edge-walls.ts';
import { HIP_EDGES, HIP_RISE, type HipShape } from '../../tile-buildings/hips.ts';
import { TILE_PIECE_STOREY } from '../../tile-buildings/pieces.ts';
import { Face, box, cross, sub, unit, type Vec3 } from '../geometry.ts';
import type { Painter, PieceShape } from './shapes.ts';
import { FLAT_ROOF, LAP, TILE_BAYS as W, TILE_KIT as k, fromCorner } from './sizes.ts';

// The pieces of a hipped roof: its tiles, the eaves it reaches out over the
// walls with, and a chimney through it. Points here are tiles east and south
// of a corner of the grid, and bays up from the storey's floor.

type Point = [east: number, south: number, up: number];

/** How far a roof climbs over one tile, in bays, and where it starts, over the outline. */
const RISE = (k.H * HIP_RISE) / TILE_PIECE_STOREY;
const BASE = k.H + FLAT_ROOF.t;
/** How far the eaves reach out over the walls, in tiles. */
const EAVE = 0.32;
const lap = LAP / W;

/** One sloping face, its covering laid from the eave up. The texture is measured on the ground plan, so its rows meet from tile to tile at any height. */
function slope(points: Point[], paint: Painter, part: string): Face {
  const pts = points.map(([e, s, z]) => fromCorner(e, s, z));
  const n = pts.map((_, i) => cross(sub(pts[1]!, pts[0]!), sub(pts[(i + 2) % pts.length]!, pts[0]!))).find((v) => Math.hypot(...v) > 1e-6)!;
  const up = unit(n[2] < 0 ? [-n[0], -n[1], -n[2]] : n);
  const face = new Face(pts, up, 'roof', paint('roof').mapping, [], part);
  if (Math.hypot(up[0], up[1]) > 1e-6) face.et = unit([-up[0], -up[1], 0]);
  return face;
}

/** A tile of roof by its shape, at the tile of its two-tile pattern. */
export function hipShape(shape: HipShape, phase: string, paint: Painter): PieceShape {
  const [x, y] = [Number(phase[0]), Number(phase[1])];
  const [corners, edges] = shape.split('-').map((s) => [...s].map(Number)) as [number[], number[]];
  const at = (e: number, s: number, up: number): Point => [x + e, y + s, BASE + up * RISE];
  const spots = [at(0, 0, corners[0]!), at(1, 0, corners[1]!), at(0, 1, corners[2]!), at(1, 1, corners[3]!)];
  const middle = at(0.5, 0.5, 0.5);
  const faces = HIP_EDGES.flatMap(([a, b], i) => {
    const [p, q] = [spots[a]!, spots[b]!];
    const mid = at((p[0] + q[0]) / 2 - x, (p[1] + q[1]) / 2 - y, edges[i] ? 0.5 : (corners[a]! + corners[b]!) / 2);
    // Straight along this edge: one face; at a ridge or valley, two.
    const parts: [Point, Point][] = edges[i] ? [[p, mid], [mid, q]] : [[p, q]];
    return parts.map(([from, to]) => slope([middle, ...runOn(middle, from, to, i)], paint, 'roof.hip'));
  });
  return { faces, pin: fromCorner(x, y) };
}

/** A face's far edge from `from` to `to`, run a lap on along its own slope where it is the south or east edge of its tile. */
function runOn(middle: Point, from: Point, to: Point, edge: number): Point[] {
  if (edge !== 1 && edge !== 2) return [from, to];
  const by = lap / 0.5;
  // Along the slope, straight out from the middle of the tile.
  const along = edge === 1 ? 1 : 0;
  const t = (middle[along] - from[along]) / (to[along] - from[along]);
  const foot = from[2] + (to[2] - from[2]) * t;
  const out = (p: Point): Point => {
    const q: Point = [...p];
    q[1 - along]! += lap;
    q[2] += (foot - middle[2]) * by;
    return q;
  };
  return [from, out(from), out(to), to];
}

/** How far down the roof is so many tiles outside the outline. */
const down = (tiles: number) => BASE - tiles * RISE;

/** The board along an eave's edge that faces the camera. */
function fascia(from: [number, number], to: [number, number], faces: 'south' | 'east', paint: Painter): Face {
  const z = down(EAVE);
  const n: Vec3 = faces === 'south' ? [-1, 0, 0] : [0, -1, 0];
  const pts = [fromCorner(...from, z), fromCorner(...to, z), fromCorner(...to, z - FLAT_ROOF.t), fromCorner(...from, z - FLAT_ROOF.t)];
  return new Face(pts, n, 'timber', paint('timber', faces === 'south' ? [0, 1, 0] : [1, 0, 0]).mapping, [], 'roof.fascia');
}

/** One tile of eave outside a wall, short of a corner piece at either end. */
export function eaveShape(side: WallSide, start: boolean, end: boolean, phase: number, paint: Painter): PieceShape {
  const [lo, hi] = [phase + (start ? EAVE : 0), phase + 1 - (end ? EAVE : 0) + lap];
  const flatRun = side === 'north' || side === 'south';
  const near = side === 'south' || side === 'east';
  const out = near ? EAVE : -EAVE;
  const place = (along: number, across: number): [number, number] => (flatRun ? [along, across] : [across, along]);
  const faces = [slope([[...place(lo, 0), BASE], [...place(hi, 0), BASE], [...place(hi, out), down(EAVE)], [...place(lo, out), down(EAVE)]], paint, 'roof.eave')];
  if (near) faces.push(fascia(place(lo, out), place(hi, out), side, paint));
  return { faces, pin: fromCorner(...place(phase, 0)) };
}

/** Which way the tile each bit of a corner's mask names lies from it (CORNER_MASKS). */
const WAYS: Record<number, [east: number, south: number]> = { 1: [-1, -1], 2: [1, -1], 4: [-1, 1], 8: [1, 1] };

/** The eaves' turn round a corner: outside the one tile of an outer corner, or into the gap of an inner one. */
export function cornerEaveFaces(mask: number, paint: Painter): Face[] {
  const bits = [1, 2, 4, 8].filter((b) => mask & b);
  const inner = bits.length === 3;
  const [e, s] = WAYS[inner ? 15 - mask : mask]!;
  // Arms towards the camera run a lap on.
  const reach = (way: number) => way * (EAVE + (way > 0 ? lap : 0));
  if (inner) {
    return [
      slope([[0, 0, BASE], [reach(e), 0, BASE], [reach(e), s * EAVE, down(EAVE)], [e * EAVE, s * EAVE, down(EAVE)]], paint, 'roof.eave.corner'),
      slope([[0, 0, BASE], [0, reach(s), BASE], [e * EAVE, reach(s), down(EAVE)], [e * EAVE, s * EAVE, down(EAVE)]], paint, 'roof.eave.corner'),
    ];
  }
  const [oe, os] = [-e * EAVE, -s * EAVE];
  const faces = [
    slope([[reach(e), 0, BASE], [0, 0, BASE], [oe, os, down(EAVE)], [reach(e), os, down(EAVE)]], paint, 'roof.eave.corner'),
    slope([[0, reach(s), BASE], [0, 0, BASE], [oe, os, down(EAVE)], [oe, reach(s), down(EAVE)]], paint, 'roof.eave.corner'),
  ];
  if (os > 0) faces.push(fascia([Math.min(oe, reach(e)), os], [Math.max(oe, reach(e)), os], 'south', paint));
  if (oe > 0) faces.push(fascia([oe, Math.min(os, reach(s))], [oe, Math.max(os, reach(s))], 'east', paint));
  return faces;
}

/** How high the roof is under a chimney, on each spot one can stand (CHIMNEY_SPOTS), by where in its tile. */
const UNDER: Record<string, (east: number, south: number) => number> = {
  flat: () => 0,
  south: (_e, s) => 1 - s,
  north: (_e, s) => s,
  east: (e) => 1 - e,
  west: (e) => e,
  'ridge-east': (_e, s) => Math.min(s, 1 - s),
  'ridge-south': (e) => Math.min(e, 1 - e),
};

/** A stone chimney through the middle of a roof tile, with its cap. */
export function chimneyShape(spot: string, paint: Painter): PieceShape {
  const under = UNDER[spot]!;
  const half = k.chimney / 2 / W;
  const [lo, hi] = [0.5 - half, 0.5 + half];
  const foot = (e: number, s: number) => BASE + under(e, s) * RISE;
  const top = BASE + (spot === 'flat' ? 0 : RISE / 2) + k.chimneyUp;
  const stone = paint('stone').mapping;
  // Its two sides that face the camera, down to where each meets the roof.
  const side = (line: (t: number) => [number, number], n: Vec3) => {
    const feet = [lo, 0.5, hi].map((t): Vec3 => fromCorner(...line(t), foot(...line(t))));
    return new Face([...feet, fromCorner(...line(hi), top), fromCorner(...line(lo), top)], n, 'stone', stone, [], 'chimney');
  };
  const cap = half + 0.06;
  const c = -W / 2;
  const r = cap * W;
  return {
    faces: [side((t) => [t, hi], [-1, 0, 0]), side((t) => [hi, t], [0, -1, 0]), ...box(c - r, c + r, c - r, c + r, top, top + 0.07, paint('timber'), paint('timber', [1, 0, 0]), 'chimney.cap')],
    pin: [0, 0, 0],
  };
}
