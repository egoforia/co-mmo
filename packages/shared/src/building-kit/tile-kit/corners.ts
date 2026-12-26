import type { CornerPart } from '../../tile-buildings/pieces.ts';
import { Z, prism, region, type Face, type Paint, type Vec2, type Vec3 } from '../geometry.ts';
import { CORNER as C, FLAT_ROOF as F, LAP, TILE_KIT as k } from './sizes.ts';
import type { Painter } from './shapes.ts';

// The square where two walls of an outline meet: its post, the ends of both
// walls, and the turn of the beam, the footing and the parapet. Which of the
// four tiles round it are covered says everything: one is an outer corner,
// three an inner one. In plan, a runs north and b west from the corner.

type Box = [a0: number, a1: number, b0: number, b1: number];

/** The quarter of the plan each bit of a mask is (CORNER_MASKS: north-west, north-east, south-west, south-east). */
const QUARTERS: Record<number, (r: number) => Box> = {
  1: (r) => [0, r, 0, r],
  2: (r) => [0, r, -r, 0],
  4: (r) => [-r, 0, 0, r],
  8: (r) => [-r, 0, -r, 0],
};
const BITS = [1, 2, 4, 8] as const;
const quarters = (mask: number, r: number) => BITS.filter((b) => mask & b).map((b) => QUARTERS[b]!(r));
const grown = ([a0, a1, b0, b1]: Box, by: number): Box => [a0 - by, a1 + by, b0 - by, b1 + by];
/** The part two boxes share, or none. */
function shared(p: Box, q: Box): Box[] {
  const r: Box = [Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[2], q[2]), Math.min(p[3], q[3])];
  return r[1] - r[0] > 1e-9 && r[3] - r[2] > 1e-9 ? [r] : [];
}

/** One end of a wall running from the corner: which way it goes, and whether it faces the camera. */
interface Arm {
  way: 'north' | 'south' | 'east' | 'west';
  near: boolean;
}

/** The two walls that meet at a corner. */
function armsOf(mask: number): Arm[] {
  const on = (bit: number) => Boolean(mask & bit);
  const arms: (Arm & { is: boolean })[] = [
    { way: 'north', is: on(1) !== on(2), near: on(1) },
    { way: 'south', is: on(4) !== on(8), near: on(4) },
    { way: 'west', is: on(1) !== on(4), near: on(1) },
    { way: 'east', is: on(2) !== on(8), near: on(2) },
  ];
  return arms.filter((a) => a.is).map(({ way, near }) => ({ way, near }));
}

/** A far wall's end as the room sees it: the inside picture runs on from the corner, a bay wide. */
function insideOf({ way }: Arm): Paint {
  const far = ({ north: [1, 0, 0], south: [-1, 0, 0], west: [0, 1, 0], east: [0, -1, 0] } satisfies Record<Arm['way'], Vec3>)[way];
  // From the room, a north wall runs west to east and a west wall south to north.
  const [bl, br]: [Vec3, Vec3] = way === 'west' || way === 'south' ? [far, [0, 0, 0]] : [[0, 0, 0], far];
  return { tex: 'inside', mapping: { kind: 'fit', bl, br, tl: [bl[0], bl[1], k.H - k.plateH] } };
}

/** The strip `half` either side of an arm's centre line, out to the corner square's edge; arms towards the camera run a lap on. */
function strip({ way }: Arm, half: number): Box {
  if (way === 'north') return [0, C, -half, half];
  if (way === 'south') return [-C - LAP, 0, -half, half];
  if (way === 'west') return [-half, half, 0, C];
  return [-half, half, -C - LAP, 0];
}

/** A block over a plan with pieces cut out of it. */
function block(box: Box, cuts: Box[], z0: number, z1: number, top: Paint, side: Paint, part: string): Face[] {
  return region(box, cuts).flatMap(({ outline, holes }) => prism(outline, [[0, 0, z0], [1, 0, 0], [0, 1, 0]] as [Vec3, Vec3, Vec3], 0, z1 - z0, { front: top, side }, { holes: holes as Vec2[][], part }));
}

/** The faces of one corner piece. */
export function cornerFaces(part: CornerPart, mask: number, paint: Painter): Face[] {
  const arms = armsOf(mask);
  const whole: Box = [-C - LAP, C, -C - LAP, C];
  const [stone, plaster, timber] = [paint('stone'), paint('plaster'), paint('timber', Z)];
  // The outside, grown so far from the covered tiles.
  const around = (from: number, to: number): { box: Box; cuts: Box[] }[] => quarters(mask, 1).flatMap((q) => shared(whole, grown(q, to))).map((box, i, all) => ({ box, cuts: [...quarters(mask, 1).map((q) => grown(q, from)), ...all.slice(0, i)] }));
  const ringed = (from: number, to: number, z0: number, z1: number, top: Paint, side: Paint, name: string) => around(from, to).flatMap(({ box, cuts }) => block(box, cuts, z0, z1, top, side, name));
  switch (part) {
    case 'corner-foot': {
      // Behind the walls it cannot be seen, and drawn after them it would show through.
      const t = k.t / 2;
      return around(t, C).flatMap(({ box, cuts }) => block(box, [...cuts, [-t, 1, t, 1], [t, 1, -t, 1]], 0, k.plinthH, stone, stone, 'foot.corner'));
    }
    case 'corner-under':
      return ringed(0, k.plateW / 2, -k.plateH, 0, paint('timber'), paint('timber'), 'under.corner');
    case 'corner-parapet':
      return parapet(ringed, stone, plaster);
    case 'corner':
      return [...post(mask, 0, k.H - k.plateH, false, timber, paint('timber')), ...arms.filter((a) => a.near).flatMap((a) => block(strip(a, k.t / 2), [], 0, k.H - k.plateH, plaster, plaster, 'wall.corner')),
        ...ringed(0, k.plateW / 2, k.H - k.plateH, k.H, paint('timber'), paint('timber'), 'beam.corner')];
    case 'corner-cut': {
      const low = k.floor + k.cut;
      const tall = arms.some((a) => !a.near);
      return [
        ...post(mask, 0, tall ? k.H - k.plateH : low + 0.04, true, timber, paint('timber')),
        ...arms.flatMap((a) => (a.near ? block(strip(a, k.t / 2), [], 0, low, plaster, plaster, 'stub.corner') : block(strip(a, k.t / 2), [], k.floor, k.H - k.plateH, plaster, insideOf(a), 'wall.corner'))),
        ...arms.filter((a) => !a.near).flatMap((a) => block(strip(a, k.plateW / 2), [], k.H - k.plateH, k.H, paint('timber'), paint('timber', a.way === 'north' || a.way === 'south' ? [1, 0, 0] : [0, 1, 0]), 'beam.corner')),
        ...(tall ? block([-k.plateW / 2, k.plateW / 2, -k.plateW / 2, k.plateW / 2], [], k.H - k.plateH, k.H, paint('timber'), paint('timber'), 'beam.corner') : []),
      ];
    }
  }
}

/** The corner's post, standing on the floor where a room is and on the ground outside. */
function post(mask: number, z0: number, z1: number, inRoom: boolean, side: Paint, top: Paint): Face[] {
  const h = k.post / 2;
  return BITS.flatMap((b) => block(QUARTERS[b]!(h), [], inRoom && mask & b ? k.floor : z0, z1, top, side, 'post.corner'));
}

type Ringed = (from: number, to: number, z0: number, z1: number, top: Paint, side: Paint, name: string) => Face[];

/** A parapet's corner, with the roof's edge under it. */
function parapet(ringed: Ringed, stone: Paint, plaster: Paint): Face[] {
  return [...ringed(0, F.parapetT, k.H, k.H + F.t, stone, stone, 'roof.corner'), ...ringed(0, F.parapetT, k.H + F.t, k.H + F.t + F.parapetH, stone, plaster, 'parapet.corner')];
}
