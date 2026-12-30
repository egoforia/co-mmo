// The Sanctum's old bell tower as exact parts, after its first painted picture
// (assets/anchors/raw/sanctum-bell-tower.png). No other kit house is ruined,
// open at the top or built of whole stone walls, so it has a form of its own
// instead of the kit's posts and beams. Its outlines are traced on that
// picture, in the picture's own pixels, and set on the walls they were painted
// on; every face then takes its paint from the same place in the picture.

import { Z, add, box, prism, rect, region, scale, type Face, type Mapping, type Paint, type Vec2, type Vec3 } from './geometry.ts';
import type { KitBuilding } from './building.ts';
import { facet, ring, spire } from './crown.ts';
import * as TRACE from './bell-tower-trace.ts';

/** How far the walls' outer faces stand outside the floor's edges, as in every kit house. */
const OUT = 0.06;
/** How thick the walls are where their tops show. */
const THICK = 0.25;
/** The stone step round the foot: how far out from the floor's edges, and how high. */
const STEP = { out: 0.42, h: 0.14 };
/** The belfry's floor and the beam its bell hangs from. */
const BELFRY = 3.95;

// The picture's camera: where the walls' near corner meets the step, and its pixels to a bay across, back and up.
const [CX, CY] = [512, 899];
const ACROSS = 155 / (2 + 2 * OUT);
const BACK = ACROSS * Math.tan(Math.PI / 6);
/** The tower is painted taller than wide by more than its floor allows: four fifths of that height keeps its door a door. */
const RISE = (ACROSS * Math.SQRT2 * Math.sqrt(2 / 3)) / 0.8;

/** Picture pixels of a kit point, as rows [per a, per b, per z, start]. */
const LOOK: { u: [number, number, number, number]; v: [number, number, number, number] } = {
  u: [ACROSS, -ACROSS, 0, CX],
  v: [-BACK, -BACK, -RISE, CY - 2 * BACK * OUT + RISE * STEP.h],
};

/** Paint taken from the picture (or a layer of it) at the place each point was painted. */
const pictured = (tex = 'picture', v = LOOK.v): Paint => ({ tex, mapping: { kind: 'picture', u: LOOK.u, v } satisfies Mapping });

/** The step is lower than it was painted: its sides squeeze their paint. */
const STEP_PAINT = pictured('picture', [LOOK.v[0], LOOK.v[1], -35 / STEP.h, CY - 2 * BACK * OUT + 35]);

/** Where a traced pixel lies on a near wall, `d` out from the floor's edge: how far along from the near corner, and how high. */
export function traced([x, y]: Vec2, wall: 'left' | 'front', d = OUT): Vec2 {
  const along = (wall === 'left' ? CX - x : x - CX) / ACROSS - d;
  return [along, (LOOK.v[3] + BACK * (d - along) - y) / RISE];
}

/** The planes of the four walls: along each from the near end, up, and out. `at` is where the floor's edge is. */
const planes = (b: KitBuilding) => ({
  left: { o: [0, b.D, 0] as Vec3, ex: [0, -1, 0] as Vec3, flip: b.D },
  front: { o: [0, 0, 0] as Vec3, ex: [1, 0, 0] as Vec3, flip: 0 },
  right: { o: [b.W, 0, 0] as Vec3, ex: [0, 1, 0] as Vec3, flip: 0 },
  back: { o: [b.W, b.D, 0] as Vec3, ex: [-1, 0, 0] as Vec3, flip: b.W },
});
type Wall = keyof ReturnType<typeof planes>;

/** A slab in a wall's plane, its outline given along the wall from the near corner (near walls) or the near end (far walls). */
function slab(b: KitBuilding, wall: Wall, outline: Vec2[], d0: number, d1: number, paint: { front?: Paint; back?: Paint; side: Paint }, part: string, holes: Vec2[][] = [], tag = ''): Face[] {
  const { o, ex, flip } = planes(b)[wall];
  const turn = (p: Vec2): Vec2 => (flip ? [flip - p[0], p[1]] : p);
  return prism(outline.map(turn), [o, ex, Z], d0, d1, paint, { part, holes: holes.map((h) => h.map(turn)), sideTag: (_a, _b, n) => (n[2] > 0.5 ? tag : '') });
}

/** Builds the tower: whole from outside, or a storey's cutaway. */
export function addBellTower(b: KitBuilding): void {
  step(b);
  if (b.cut === null) outside(b);
  else if (b.cut === 2) belfry(b);
  else cutaway(b, b.cut);
}

function step(b: KitBuilding): void {
  const e = STEP.out;
  // open in the middle: a cutaway's floor lies a little lower than the step's top
  const { outline, holes } = region([-e, b.W + e, -e, b.D + e], b.cut === null ? [] : [[0, b.W, 0, b.D]])[0]!;
  b.add(prism(outline, [[0, 0, 0], [1, 0, 0], [0, 1, 0]], 0, STEP.h, { front: STEP_PAINT, side: STEP_PAINT }, { holes, part: 'step' }), 'footing');
}

function outside(b: KitBuilding): void {
  const paint = pictured();
  const inner = pictured('picture-inside');
  const inside = { front: paint, back: inner, side: paint };
  const near = { left: TRACE.LEFT.map((p) => traced(p, 'left')), front: TRACE.FRONT.map((p) => traced(p, 'front')) };
  const door = TRACE.DOOR.map((p) => traced(p, 'left'));
  const arch = TRACE.ARCH.map((p) => traced(p, 'front'));
  const names = ['tower.left', 'tower.front', 'tower.right', 'tower.back'];
  b.add(slab(b, 'left', near.left, OUT - THICK, OUT, inside, names[0]!, [door]), 'bay', { side: 'left' });
  // the front wall starts behind the left one, so the two never share a corner
  b.add(slab(b, 'front', near.front.map((p): Vec2 => [Math.max(p[0], THICK - OUT), p[1]]), OUT - THICK, OUT, inside, names[1]!, [arch]), 'bay', { side: 'front' });
  farWalls(b, arch);
  b.rel('rests on', names, ['step'], 'the walls stand on their step');
  // the shadowed way in, as deep as the wall
  b.add(slab(b, 'left', door, OUT - THICK, OUT - THICK + 0.04, { front: paint, side: paint }, 'tower.door'), 'door', { side: 'left' });
  // string courses stand proud of the walls
  for (const [i, { wall, line }] of TRACE.COURSES.entries()) {
    const at = line.map((p) => traced(p, wall));
    b.add(slab(b, wall, at, OUT, OUT + 0.05, { front: paint, side: paint }, `course.${i}`), 'trim', { side: wall });
  }
  for (const [i, { at, side }] of TRACE.BUTTRESS.entries()) buttress(b, at, side, `buttress.${i}`);
  const e = THICK - OUT;
  b.add(box(e, b.W - e, e, b.D - e, BELFRY - 0.1, BELFRY, inner, inner, 'belfry.floor'), 'floor', { storey: 2 });
  bell(b);
  lantern(b);
  // sight passes through the open arches and the broken corner
  const { o, ex } = planes(b).front;
  const see = (wall: 'left' | 'front', line: Vec2[]): Vec3[] => line.map(([x, z]) => (wall === 'front' ? add(add(o, scale(ex, x)), [0, -OUT, z]) : [-OUT, x, z]));
  b.open.push(see('front', arch), see('left', TRACE.LEFT_OPEN.map((p) => traced(p, 'left'))), see('front', TRACE.FRONT_OPEN.map((p) => traced(p, 'front'))));
}

/** The far walls up to their broken tops, each with the same arch, seen from inside in `inner`; `d` is how far their inner faces stand out from the floor's edges. */
function farWalls(b: KitBuilding, arch: Vec2[], inner = pictured('picture-inside'), d = OUT - THICK): void {
  const paint = pictured();
  for (const [wall, line, name] of [['right', TRACE.FAR_RIGHT, 'tower.right'], ['back', TRACE.FAR_LEFT, 'tower.back']] as const) {
    const [from, to] = [-d, b.D + (wall === 'back' ? d : d + THICK)];
    const top = line.map((p) => farPoint(p, wall, b, d)).map((p): Vec2 => [Math.min(Math.max(p[0], from), to), p[1]]);
    b.add(slab(b, wall, [[from, STEP.h], [to, STEP.h], [to, top[0]![1]], ...top, [from, top[top.length - 1]![1]]], d, d + THICK, { front: inner, back: inner, side: paint }, name, [arch]), 'bay', { side: wall });
  }
}

/**
 * The belfry opened up: its far walls and arches as they show from outside,
 * the near ones cut low. It was painted higher up than the kit's third
 * storey, so it is built where it was painted and then let down onto it. The
 * bell hangs in it as furniture (world/bell-tower.ts), so people can pass
 * behind it.
 */
function belfry(b: KitBuilding): void {
  const arch = TRACE.ARCH.map((p) => traced(p, 'front'));
  const paint = pictured();
  const top = b.paint('timber', [1, 0, 0]);
  const t = b.k.t / 2;
  const down = b.floorTop(2) - BELFRY;
  const stone = b.paint('stone');
  // bare stone like the rooms below; their tops keep the painting's
  // set back as far as the rooms' below, so the stairs' head fits between them
  farWalls(b, arch, stone, -t);
  // so do the arches' sides, where the painting had the bell in front of them
  const head = Math.max(...arch.map((p) => p[1])) + 0.01;
  for (const f of b.faces) if (f.part.startsWith('tower.') && !f.holes.length && f.pts.every((p) => p[2] < head)) Object.assign(f, stone);
  const low = BELFRY + b.k.cut;
  for (const [wall, x0, x1] of [['left', -OUT, b.D + OUT], ['front', OUT, b.W + OUT]] as const) {
    b.add(slab(b, wall, rect(x0, x1, STEP.h, low), -t, t, { front: paint, back: pictured('picture-inside'), side: top }, `cut.${wall}`, [], 'cut'), 'bay', { side: wall, storey: 2 });
  }
  b.add(box(t, b.W - t, t, b.D - t, BELFRY - 0.15, BELFRY, b.paint('floor', [1, 0, 0]), top, 'floor2'), 'floor', { storey: 2 });
  b.rooms.push({ a: [t, b.W - t], b: [t, b.D - t], z: [BELFRY + down, BELFRY + down + 3], storey: 2 });
  // sight passes through the arches, their very edges too
  const middle = (i: 0 | 1) => arch.reduce((sum, p) => sum + p[i], 0) / arch.length;
  const mid: Vec2 = [middle(0), middle(1)];
  const see = arch.map(([x, z]): Vec2 => [mid[0] + (x - mid[0]) * 1.03, mid[1] + (z - mid[1]) * 1.03 + down]);
  b.open.push(see.map(([x, z]): Vec3 => [b.W - t, x, z]), see.map(([x, z]): Vec3 => [x, b.D - t, z]));
  lower(b, down);
}

/** Moves everything built up or down, its paint with it. */
function lower(b: KitBuilding, by: number): void {
  const moved = (p: Vec3): Vec3 => [p[0], p[1], p[2] + by];
  for (const f of b.faces) {
    f.pts = f.pts.map(moved);
    f.holes = f.holes.map((h) => h.map(moved));
    const m = f.mapping;
    if (m.kind === 'picture') f.mapping = { ...m, v: [m.v[0], m.v[1], m.v[2], m.v[3] - m.v[2] * by] };
  }
  for (const s of new Set(b.parts.flatMap((p) => p.solids))) s.o = moved(s.o);
}

/** The bell as it hangs in the opened belfry (its picture as furniture): its beam comes from the far wall, over the arch, and is cut where the near wall is. `floor` is how high the belfry's floor lies under it. */
export function bellAlone(b: KitBuilding): { faces: Face[]; floor: number } {
  const before = b.faces.length;
  bell(b, { from: 0.4, to: b.D - THICK + OUT, up: 0.4 });
  return { faces: b.faces.slice(before), floor: BELFRY };
}

/** Where a pixel traced on a far wall's inner face lies: along the wall from its near end, and how high. */
function farPoint([x, y]: Vec2, wall: 'right' | 'back', b: KitBuilding, d: number): Vec2 {
  const deep = (wall === 'right' ? b.W : b.D) + d;
  const along = deep - (wall === 'right' ? x - CX : CX - x) / ACROSS;
  return [along, (LOOK.v[3] - BACK * (deep + along) - y) / RISE];
}

/** A buttress against the front wall: a side view (out from the wall, up) as wide as [from, to] along it. */
function buttress(b: KitBuilding, at: Vec2, side: { out: number; foot: number; low: number; high: number }, name: string): void {
  const paint = pictured();
  // side view in the plane of -b and z, pushed along a
  const line: Vec2[] = [[OUT, side.foot], [side.out, side.foot], [side.out, side.low], [OUT, side.high]];
  b.add(prism(line, [[0, 0, 0], [0, -1, 0], Z], -at[1], -at[0], { front: paint, back: paint, side: paint }, { part: name }), 'trim', { side: 'front' });
}

/** The bell on its beam, in the middle of the belfry: the beam runs from `beam.from` to `beam.to` deep, `beam.up` over the bell. */
function bell(b: KitBuilding, beam = { from: THICK - OUT - 0.1, to: b.D - 0.1, up: 0.12 }): void {
  const c: Vec2 = [b.W / 2, b.D / 2];
  const zOf = (y: number) => (LOOK.v[3] - BACK * (c[0] + c[1]) - y) / RISE;
  const paint = pictured('picture-bell');
  const rings = TRACE.BELL.map(([half, y]) => ({ line: ring(c[0], c[1], (half / ACROSS / Math.SQRT2) * Math.cos(Math.PI / 24), 24), z: zOf(y), r: half }));
  const faces: Face[] = [];
  const solids = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    const [hi, lo] = [rings[i]!, rings[i + 1]!];
    const mid: Vec3 = [c[0], c[1], (hi.z + lo.z) / 2];
    for (let j = 0; j < 24; j++) {
      const k = (j + 1) % 24;
      const at = (r: typeof hi, q: number): Vec3 => [r.line[q]![0], r.line[q]![1], r.z];
      faces.push(facet([at(lo, j), at(lo, k), at(hi, k), at(hi, j)], mid, paint, 'bell'));
    }
    solids.push(...prism(hi.r < lo.r ? hi.line : lo.line, [[0, 0, lo.z], [1, 0, 0], [0, 1, 0]], 0, hi.z - lo.z, { front: paint }).map((f) => f.solid!));
  }
  faces.push(...prism(rings[0]!.line, [[0, 0, rings[0]!.z - 0.01], [1, 0, 0], [0, 1, 0]], 0, 0.01, { front: paint }, { part: 'bell' }));
  for (const f of faces) f.solid = solids[0];
  b.parts.push({ role: 'dome', name: 'bell', faces, solids });
  b.faces.push(...faces);
  const top = rings[0]!.z;
  const [z0, z1] = [top + beam.up, top + beam.up + 0.16];
  const wood = pictured('picture-beam');
  b.add(box(c[0] - 0.08, c[0] + 0.08, beam.from, beam.to, z0, z1, wood, wood, 'bell.beam'), 'beam');
  b.add(box(c[0] - 0.12, c[0] + 0.12, c[1] - 0.06, c[1] + 0.06, top, z1 + 0.05, paint, paint, 'bell.yoke'), 'trim');
  b.rel('rests on', ['bell.yoke'], ['bell'], 'the yoke holds the bell');
}

/** The lantern beside the door, on its bracket. */
function lantern(b: KitBuilding): void {
  const { at, half, foot, glass, eave, tip } = TRACE.LANTERN;
  const [a, p] = at;
  const paint = pictured();
  const glow = pictured('window@picture');
  const zOf = (y: number) => (LOOK.v[3] - BACK * (a + p) - y) / RISE;
  const square = (h: number): [number, number, number, number] => [a - h, a + h, p - h, p + h];
  b.add(box(...square(half * 1.2), zOf(foot), zOf(glass[1]), paint, paint, 'lantern.foot'), 'trim');
  b.add(box(...square(half), zOf(glass[1]), zOf(glass[0]), paint, glow, 'lantern.glass'), 'trim');
  const eaves = rect(a - half * 1.25, a + half * 1.25, p - half * 1.25, p + half * 1.25);
  b.add(prism(eaves, [[0, 0, zOf(glass[0])], [1, 0, 0], [0, 1, 0]], 0, zOf(eave) - zOf(glass[0]), { front: paint, side: paint }, { part: 'lantern.eave' }), 'trim');
  const cap = spire(eaves, [a, p], zOf(eave), zOf(tip) - zOf(eave), paint, 'lantern.cap');
  b.parts.push({ role: 'trim', name: 'lantern.cap', ...cap });
  b.faces.push(...cap.faces);
  const wood = pictured('picture-beam');
  b.add(box(a - 0.02, -OUT, p - 0.02, p + 0.02, zOf(tip) - 0.03, zOf(tip) + 0.02, wood, wood, 'lantern.bracket'), 'trim');
}

/** One storey with its near walls cut low, on the walls below it. */
function cutaway(b: KitBuilding, i: number): void {
  const { k } = b;
  const paint = pictured();
  const top = b.paint('timber', [1, 0, 0]);
  const t = k.t / 2;
  const zt = b.floorTop(i);
  const low = zt + k.cut;
  const high = i * k.H + k.H;
  b.rooms.push({ a: [t, b.W - t], b: [t, b.D - t], z: [zt, high], storey: i });
  const door = TRACE.DOOR.map((p) => traced(p, 'left'));
  const [d0, d1] = [Math.min(...door.map((p) => p[0])), Math.max(...door.map((p) => p[0]))];
  const stub = (wall: 'left' | 'front', line: Vec2[], name: string) => {
    const f = slab(b, wall, line, -t, t, { front: paint, back: b.paint('stone'), side: top }, name, [], 'cut');
    b.add(f, 'bay', { side: wall, storey: i });
  };
  const e = b.D + OUT;
  const base = 0; // down inside the step, whose top is above the floor
  stub('left', i ? rect(-OUT, e, base, low) : [[-OUT, base], [d0, base], [d0, low], [-OUT, low]], 'cut.left');
  if (!i) stub('left', [[d1, base], [e, base], [e, low], [d1, low]], 'cut.left.far');
  stub('front', rect(OUT, b.W + OUT, base, low), 'cut.front');
  for (const wall of ['right', 'back'] as const) {
    const far = wall === 'right' ? [OUT, b.D + OUT] : [OUT, b.W - OUT];
    // the wall below the floor, then the room's own, bare stone like the outside
    const n = wall === 'right' ? b.D : b.W;
    for (let j = 0; j < n; j++) {
      const [x0, x1] = [j ? j : far[0]!, j + 1 < n ? j + 1 : far[1]!];
      const f = slab(b, wall, rect(x0, x1, i ? high - k.H : base, high), -t, t, { front: b.paint('stone'), back: b.paint('stone'), side: top }, `cut.${wall}.${j}`, [], 'cut');
      b.add(f, 'bay', { side: wall, storey: i, bay: j });
      if (i) b.add(slab(b, wall, rect(x0, x1, base, high - k.H), -t, t, { front: b.paint('stone'), side: top }, `under.${wall}.${j}`), 'bay', { side: wall, bay: j });
    }
  }
  b.add(box(t, b.W - t, t, b.D - t, i ? zt - 0.15 : 0, zt, b.paint('floor', [1, 0, 0]), top, `floor${i}`), 'floor', { storey: i });
}
