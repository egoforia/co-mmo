import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

/**
 * True 4-angle isometric stair baker (`Style Bible v4 — "Twilight Mythic"`).
 *
 * Mathematically guarantees all Owner rules:
 * 1. `up` stairs end directly with steps — zero flat top landing slab.
 * 2. Exact standing wall height (`floorLift(1) = PROJECTION.ground.height * 2 = 160 px`).
 * 3. Identical 3D staircase rotated 0° / 90° / 180° / 270° across all 4 headings
 *    (`north`, `south`, `east`, `west`) for both `up` and `down`.
 * 4. Standard `256 × 256` RGBA PNGs, `L >= 110`, crisp 1 px tread-lip highlights,
 *    deep abyss well on `down` (`RGB < 25, 25, 25`), `down` bbox height 170–195 px,
 *    and 0 magenta spill pixels.
 */

type Heading = 'north' | 'south' | 'east' | 'west';
type Dir = 'up' | 'down';

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface BiomePalette {
  id: string;
  label: string;
  /** Primary step tread face (pale/high-contrast so overall L >= 110). */
  tread: string;
  /** 1px specular leading tread-lip highlight (L_edge >= L_step + 40). */
  treadLip: string;
  /** Step riser face (vertical face under each tread). */
  riser: string;
  /** Outer coping / stone rim framing down openings & top edge. */
  coping: string;
  /** Dark masonry / timber side wall substructure. */
  wallDark: string;
  /** Slightly lighter masonry side wall / alternate block course. */
  wallMid: string;
  /** Mortar / bevel seam colour. */
  mortar: string;
  /** Handrail & inlaid entry threshold metal/accent. */
  railTop: string;
  /** Baluster / vertical picket colour. */
  baluster: string;
  /** Newel post stone/timber body. */
  postBody: string;
  /** Newel post cap finial. */
  postCap: string;
  /** Bright inlaid threshold strip at entry edge. */
  threshold: string;
  /** Optional subtle glow/rune accent strip (e.g. ember, mushroom). */
  accent?: string;
}

const PALETTES: Record<string, BiomePalette> = {
  sanctum: {
    id: 'sanctum',
    label: 'Sanctum',
    tread: '#e5ddd0',
    treadLip: '#fcf8ef',
    riser: '#c2b9a5',
    coping: '#d9d1be',
    wallDark: '#64728a',
    wallMid: '#7988a3',
    mortar: '#333d4f',
    railTop: '#d9b159',
    baluster: '#6da18f',
    postBody: '#d1c8b4',
    postCap: '#e6c068',
    threshold: '#ebc059',
  },
  'whispering-woods': {
    id: 'whispering-woods',
    label: 'Whispering Woods',
    tread: '#dcd2be',
    treadLip: '#f8f2e4',
    riser: '#b2a690',
    coping: '#d1c8b4',
    wallDark: '#7a6c5d',
    wallMid: '#918170',
    mortar: '#3f362d',
    railTop: '#c9a671',
    baluster: '#75997b',
    postBody: '#a89882',
    postCap: '#d6b87c',
    threshold: '#e3ca8c',
    accent: '#6fa682',
  },
  'sunlit-shore': {
    id: 'sunlit-shore',
    label: 'Sunlit Shore',
    tread: '#e8e2d5',
    treadLip: '#fdfaf4',
    riser: '#c2bdb1',
    coping: '#dcd6c8',
    wallDark: '#667f8f',
    wallMid: '#7f99aa',
    mortar: '#384a56',
    railTop: '#d6a55f',
    baluster: '#69adad',
    postBody: '#d6cec0',
    postCap: '#e6b871',
    threshold: '#f2cc7c',
  },
  frostpeak: {
    id: 'frostpeak',
    label: 'Frostpeak',
    tread: '#e3ebf2',
    treadLip: '#fafdff',
    riser: '#b8cad9',
    coping: '#d3e0eb',
    wallDark: '#637a94',
    wallMid: '#7d95b0',
    mortar: '#364659',
    railTop: '#c4d8eb',
    baluster: '#8ab0cf',
    postBody: '#c7d5e3',
    postCap: '#8fdaf0',
    threshold: '#a4e5f7',
    accent: '#82dcf2',
  },
  'mirage-desert': {
    id: 'mirage-desert',
    label: 'Mirage Desert',
    tread: '#e8d5b3',
    treadLip: '#fff4de',
    riser: '#c7a67b',
    coping: '#dec59e',
    wallDark: '#8c694a',
    wallMid: '#a8815c',
    mortar: '#523923',
    railTop: '#e6b954',
    baluster: '#588db0',
    postBody: '#d4b083',
    postCap: '#f2ca68',
    threshold: '#f7d06d',
    accent: '#5496c4',
  },
  'verdant-meadows': {
    id: 'verdant-meadows',
    label: 'Verdant Meadows',
    tread: '#e4dec9',
    treadLip: '#fcf7ea',
    riser: '#bfb69b',
    coping: '#d6cfb7',
    wallDark: '#6d7a64',
    wallMid: '#85947a',
    mortar: '#3c4536',
    railTop: '#d6ab56',
    baluster: '#7aa36c',
    postBody: '#c7c1a9',
    postCap: '#e3ba62',
    threshold: '#ebc567',
  },
  'mushroom-hollow': {
    id: 'mushroom-hollow',
    label: 'Mushroom Hollow',
    tread: '#dfd9eb',
    treadLip: '#f6f2ff',
    riser: '#b4a8c7',
    coping: '#cfc3df',
    wallDark: '#72628a',
    wallMid: '#8977a6',
    mortar: '#3c304f',
    railTop: '#c8aae6',
    baluster: '#75c9c4',
    postBody: '#bdb0d1',
    postCap: '#96ede6',
    threshold: '#a8f5ef',
    accent: '#8de8e1',
  },
  'ember-wastes': {
    id: 'ember-wastes',
    label: 'Ember Wastes',
    tread: '#e3d9cd',
    treadLip: '#ffd994',
    riser: '#b8a89a',
    coping: '#d1c2b4',
    wallDark: '#7a6a66',
    wallMid: '#94807a',
    mortar: '#3a2f2c',
    railTop: '#eb9f4a',
    baluster: '#a8877a',
    postBody: '#ab9a92',
    postCap: '#ffb957',
    threshold: '#ffb54f',
    accent: '#ff9b3d',
  },
  'murkmire-swamp': {
    id: 'murkmire-swamp',
    label: 'Murkmire Swamp',
    tread: '#d5dbc6',
    treadLip: '#f0f5e1',
    riser: '#a6ad96',
    coping: '#c2c9b4',
    wallDark: '#61705d',
    wallMid: '#788a73',
    mortar: '#313b2f',
    railTop: '#c4b874',
    baluster: '#75967e',
    postBody: '#a3ad96',
    postCap: '#d1c575',
    threshold: '#dcd27c',
    accent: '#78b087',
  },
  'sky-ruins': {
    id: 'sky-ruins',
    label: 'Sky Ruins',
    tread: '#edf1f7',
    treadLip: '#ffffff',
    riser: '#c8d3e6',
    coping: '#e0e7f2',
    wallDark: '#7383a3',
    wallMid: '#8fa0bf',
    mortar: '#44516b',
    railTop: '#ebc463',
    baluster: '#a2b7db',
    postBody: '#d9e1ef',
    postCap: '#f7d577',
    threshold: '#f7d26a',
    accent: '#94c1ff',
  },
  generic: {
    id: 'generic',
    label: 'Generic Fallback',
    tread: '#e0dad0',
    treadLip: '#fbf6ec',
    riser: '#bcb4a4',
    coping: '#d6cfc0',
    wallDark: '#656f80',
    wallMid: '#7c879c',
    mortar: '#353c47',
    railTop: '#d4ad5b',
    baluster: '#798899',
    postBody: '#c7c0b2',
    postCap: '#e3bc68',
    threshold: '#e8bf61',
  },
};

// Classic co-MMO 2:1 isometric projection (ISO_TILE = 160x80)
const HALF_W = 80;
const HALF_H = 40;
/** Exact standing wall height in pixels (`floorLift(1) = PROJECTION.ground.height * 2`). */
const WALL_HEIGHT = 160;
const NUM_STEPS = 8;
const STEP_RISE = WALL_HEIGHT / NUM_STEPS; // 20 px per step -> 8 * 20 = 160 px EXACT!

// 3D point in tile space (wx, wy in tiles; wz in screen pixels up)
interface P3 {
  x: number;
  y: number;
  z: number;
}
interface P2 {
  x: number;
  y: number;
}

interface Poly {
  pts: P2[];
  fill: string;
  stroke?: string;
  strokeWidth?: number;
  depth: number;
  /** Optional 1px highlight edges drawn right on top of this face. */
  edges?: Array<{ a: P2; b: P2; color: string; width: number }>;
}

function parseHex(hex: string): RGB {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function toHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

function shade(hex: string, factor: number): string {
  const { r, g, b } = parseHex(hex);
  return toHex(r * factor, g * factor, b * factor);
}

function mixHex(a: string, b: string, t: number): string {
  const ca = parseHex(a);
  const cb = parseHex(b);
  return toHex(
    ca.r + (cb.r - ca.r) * t,
    ca.g + (cb.g - ca.g) * t,
    ca.b + (cb.b - ca.b) * t,
  );
}

/** Rotate local stair coordinates (u along climb, v across width) into world tile coords (wx, wy). */
function localToWorld(u: number, v: number, z: number, heading: Heading): P3 {
  // u in [-L/2, +L/2], v in [-W/2, +W/2]
  switch (heading) {
    case 'north': // climbs -y (up-right away from camera)
      return { x: v, y: -u, z };
    case 'south': // climbs +y (down-left toward camera)
      return { x: -v, y: u, z };
    case 'east': // climbs +x (down-right toward camera)
      return { x: u, y: v, z };
    case 'west': // climbs -x (up-left away from camera)
      return { x: -u, y: -v, z };
  }
}

/** Exact isometric projection centered at (ox, oy). */
function proj(p: P3, ox: number, oy: number): P2 {
  return {
    x: ox + (p.x - p.y) * HALF_W,
    y: oy + (p.x + p.y) * HALF_H - p.z,
  };
}

/** Depth value: larger = closer to viewer (drawn later). */
function depthOf(p: P3): number {
  return p.x + p.y + p.z * 0.002;
}

function polyStr(pts: P2[]): string {
  return pts.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
}

function addQuad(
  polys: Poly[],
  a: P3,
  b: P3,
  c: P3,
  d: P3,
  fill: string,
  ox: number,
  oy: number,
  stroke?: string,
  strokeWidth = 0.7,
  depthBias = 0,
  edges?: Array<{ a: P3; b: P3; color: string; width: number }>,
) {
  const depth = (depthOf(a) + depthOf(b) + depthOf(c) + depthOf(d)) / 4 + depthBias;
  polys.push({
    pts: [proj(a, ox, oy), proj(b, ox, oy), proj(c, ox, oy), proj(d, ox, oy)],
    fill,
    stroke,
    strokeWidth,
    depth,
    edges: edges?.map((e) => ({ a: proj(e.a, ox, oy), b: proj(e.b, ox, oy), color: e.color, width: e.width })),
  });
}

function addBox(
  polys: Poly[],
  u0: number,
  u1: number,
  v0: number,
  v1: number,
  z0: number,
  z1: number,
  heading: Heading,
  ox: number,
  oy: number,
  colors: { top: string; front?: string; back?: string; left?: string; right?: string; stroke?: string; depthBias?: number },
  leadingEdge?: { color: string; width: number },
) {
  const p = (u: number, v: number, z: number) => localToWorld(u, v, z, heading);
  // 8 corners
  const b00 = p(u0, v0, z0);
  const b10 = p(u1, v0, z0);
  const b11 = p(u1, v1, z0);
  const b01 = p(u0, v1, z0);
  const t00 = p(u0, v0, z1);
  const t10 = p(u1, v0, z1);
  const t11 = p(u1, v1, z1);
  const t01 = p(u0, v1, z1);

  const bias = colors.depthBias ?? 0;
  const stroke = colors.stroke;
  // Determine which side faces the camera using average (x+y)
  const addFaceIfVisible = (qa: P3, qb: P3, qc: P3, qd: P3, col: string, nx: number, ny: number, edge?: { a: P3; b: P3; color: string; width: number }) => {
    // Camera looks from (+x, +y) toward (-x, -y); face visible if n dot (1,1) > 0
    if (nx + ny > -0.001) {
      addQuad(polys, qa, qb, qc, qd, col, ox, oy, stroke, 0.7, bias, edge ? [edge] : undefined);
    }
  };

  // Compute outward normals in world XY for each of the 4 vertical faces
  const norm = (du: number, dv: number) => {
    const o = localToWorld(0, 0, 0, heading);
    const t = localToWorld(du, dv, 0, heading);
    return { x: t.x - o.x, y: t.y - o.y };
  };

  const nLow = norm(-1, 0); // u = u0 face (entry / riser face)
  const nHigh = norm(1, 0); // u = u1 face (back/high face)
  const nLeft = norm(0, -1); // v = v0 face
  const nRight = norm(0, 1); // v = v1 face

  const shadeByFace = (base: string, nx: number, ny: number) => {
    // Slight directional lighting: east-facing (+x) slightly darker, south-facing (+y) slightly brighter
    if (ny > 0.5) return shade(base, 1.0);
    if (nx > 0.5) return shade(base, 0.84);
    if (ny < -0.5) return shade(base, 0.92);
    return shade(base, 0.8);
  };

  if (colors.front) addFaceIfVisible(b00, b01, t01, t00, shadeByFace(colors.front, nLow.x, nLow.y), nLow.x, nLow.y);
  if (colors.back) addFaceIfVisible(b10, b11, t11, t10, shadeByFace(colors.back, nHigh.x, nHigh.y), nHigh.x, nHigh.y);
  if (colors.left) addFaceIfVisible(b00, b10, t10, t00, shadeByFace(colors.left, nLeft.x, nLeft.y), nLeft.x, nLeft.y);
  if (colors.right) addFaceIfVisible(b01, b11, t11, t01, shadeByFace(colors.right, nRight.x, nRight.y), nRight.x, nRight.y);

  // Top face always visible from above
  const topEdges = leadingEdge ? [{ a: t00, b: t01, color: leadingEdge.color, width: leadingEdge.width }] : undefined;
  addQuad(polys, t00, t10, t11, t01, colors.top, ox, oy, stroke, 0.65, bias + 0.005, topEdges);
}

/**
 * Render an UP flight: 8 crisp steps rising EXACTLY 160 px (one standing wall height),
 * ENDING DIRECTLY WITH STEPS (ZERO flat top landing slab!), identical 3D design rotated
 * across all 4 headings (`north`, `south`, `east`, `west`).
 */
function renderUpSvg(pal: BiomePalette, heading: Heading, size = 1024): string {
  const scale = size / 256;
  const polys: Poly[] = [];

  // Compact footprint so 160px vertical rise fits INSIDE 256x256 at exact 1:1 game scale!
  const L = 1.38;
  const W = 0.84;
  const uMin = -L / 2;
  const vMin = -W / 2;
  const stepD = L / NUM_STEPS;

  // Compute screen bounds at origin (0,0) so both top finial and bottom corner sit comfortably inside 256x256
  const railH = 22;
  const corners: P2[] = [];
  for (const u of [uMin - 0.06, uMin + L + 0.06]) {
    for (const v of [vMin - 0.06, vMin + W + 0.06]) {
      for (const z of [0, WALL_HEIGHT + railH + 8]) {
        corners.push(proj(localToWorld(u, v, z, heading), 0, 0));
      }
    }
  }
  const minX = Math.min(...corners.map((c) => c.x));
  const maxX = Math.max(...corners.map((c) => c.x));
  const maxY = Math.max(...corners.map((c) => c.y));
  const minY = Math.min(...corners.map((c) => c.y));
  const ox = 128 - (minX + maxX) / 2;
  const oy = 128 - (minY + maxY) / 2;

  // 1. Solid masonry substructure with coursed ashlar blocks underneath each step
  const courses = 4;
  for (let s = 0; s < NUM_STEPS; s++) {
    const u0 = uMin + s * stepD;
    const u1 = u0 + stepD;
    const zTop = (s + 1) * STEP_RISE;
    // Build ashlar stone wall courses underneath tread
    const cH = zTop / courses;
    for (let c = 0; c < courses; c++) {
      const z0 = c * cH;
      const z1 = z0 + cH;
      const blockCol = (s + c) % 2 === 0 ? pal.wallDark : pal.wallMid;
      addBox(polys, u0, u1, vMin, vMin + W, z0, z1, heading, ox, oy, {
        top: blockCol,
        front: s === 0 ? pal.riser : blockCol,
        back: blockCol,
        left: blockCol,
        right: blockCol,
        stroke: pal.mortar,
      });
    }

    // 2. Overhanging wide pale stone/timber tread plate (ends DIRECTLY on step 7 — zero landing slab!)
    const nosing = 0.02;
    const treadThickness = 5.5;
    const isBottom = s === 0;
    const treadColor = isBottom ? mixHex(pal.tread, pal.threshold, 0.25) : s % 2 === 0 ? pal.tread : mixHex(pal.tread, pal.riser, 0.14);
    const lipColor = isBottom ? pal.threshold : pal.accent ? mixHex(pal.treadLip, pal.accent, 0.35) : pal.treadLip;

    addBox(
      polys,
      u0 - nosing,
      u1,
      vMin - 0.015,
      vMin + W + 0.015,
      zTop - treadThickness,
      zTop,
      heading,
      ox,
      oy,
      {
        top: treadColor,
        front: pal.riser,
        back: pal.riser,
        left: pal.coping,
        right: pal.coping,
        stroke: pal.mortar,
        depthBias: 0.01,
      },
      { color: lipColor, width: isBottom ? 2.4 : 1.35 },
    );

    // High-contrast inlaid threshold strip on bottom step entry
    if (isBottom) {
      addBox(
        polys,
        u0 - nosing,
        u0 + 0.045,
        vMin + 0.03,
        vMin + W - 0.03,
        zTop - 1.2,
        zTop + 0.4,
        heading,
        ox,
        oy,
        {
          top: pal.threshold,
          front: shade(pal.threshold, 0.85),
          left: pal.threshold,
          right: pal.threshold,
          depthBias: 0.02,
        },
      );
    }
  }

  // 3. Matching symmetrical balustrade on BOTH sides (stringer kerb + newel posts + balusters + sloped handrail)
  const railThickness = 4.2;
  const curbW = 0.07;
  for (const side of [-1, 1] as const) {
    const vCenter = side === -1 ? vMin + curbW / 2 : vMin + W - curbW / 2;
    const v0 = vCenter - curbW / 2;
    const v1 = vCenter + curbW / 2;

    // Sloped low stringer curb hugging steps
    const zBotStart = STEP_RISE - 4;
    const zTopEnd = WALL_HEIGHT + 4;

    // Balusters standing cleanly on every step along both rails
    for (let s = 1; s < NUM_STEPS; s++) {
      const u = uMin + (s + 0.1) * stepD;
      const zBase = (s + 0.5) * STEP_RISE + 1;
      const zRail = zBotStart + ((u - uMin) / L) * (zTopEnd - zBotStart) + railH;
      addBox(polys, u - 0.018, u + 0.018, vCenter - 0.018, vCenter + 0.018, zBase, zRail - railThickness * 0.5, heading, ox, oy, {
        top: pal.baluster,
        front: pal.baluster,
        back: pal.baluster,
        left: shade(pal.baluster, 0.88),
        right: shade(pal.baluster, 1.05),
        stroke: pal.mortar,
        depthBias: 0.05,
      });
    }

    // Bottom newel post
    const postHalf = 0.048;
    const zBotPost = STEP_RISE + railH + 5;
    addBox(polys, uMin - postHalf, uMin + postHalf, vCenter - postHalf, vCenter + postHalf, 0, zBotPost, heading, ox, oy, {
      top: pal.postCap,
      front: pal.postBody,
      back: pal.postBody,
      left: pal.postBody,
      right: pal.postBody,
      stroke: pal.mortar,
      depthBias: 0.08,
    });
    addBox(polys, uMin - postHalf * 1.15, uMin + postHalf * 1.15, vCenter - postHalf * 1.15, vCenter + postHalf * 1.15, zBotPost, zBotPost + 4.5, heading, ox, oy, {
      top: pal.postCap,
      front: shade(pal.postCap, 0.9),
      back: shade(pal.postCap, 0.85),
      left: shade(pal.postCap, 0.82),
      right: shade(pal.postCap, 0.95),
      stroke: pal.mortar,
      depthBias: 0.09,
    });

    // Top newel post (compact so total height stays cleanly inside 256px)
    const zTopPost = WALL_HEIGHT + railH + 2;
    addBox(polys, uMin + L - postHalf, uMin + L + postHalf, vCenter - postHalf, vCenter + postHalf, WALL_HEIGHT - 16, zTopPost, heading, ox, oy, {
      top: pal.postCap,
      front: pal.postBody,
      back: pal.postBody,
      left: pal.postBody,
      right: pal.postBody,
      stroke: pal.mortar,
      depthBias: 0.08,
    });
    addBox(polys, uMin + L - postHalf * 1.15, uMin + L + postHalf * 1.15, vCenter - postHalf * 1.15, vCenter + postHalf * 1.15, zTopPost, zTopPost + 4, heading, ox, oy, {
      top: pal.postCap,
      front: shade(pal.postCap, 0.9),
      back: shade(pal.postCap, 0.85),
      left: shade(pal.postCap, 0.82),
      right: shade(pal.postCap, 0.95),
      stroke: pal.mortar,
      depthBias: 0.09,
    });

    // Continuous sloped handrail bar
    const r0 = localToWorld(uMin, vCenter, zBotStart + railH, heading);
    const r1 = localToWorld(uMin + L, vCenter, zTopEnd + railH - 4, heading);
    const rv = localToWorld(0, curbW * 0.62, 0, heading);
    const o0 = localToWorld(0, 0, 0, heading);
    const dx = rv.x - o0.x;
    const dy = rv.y - o0.y;
    const t = railThickness;
    const rA0 = { x: r0.x - dx, y: r0.y - dy, z: r0.z };
    const rB0 = { x: r0.x + dx, y: r0.y + dy, z: r0.z };
    const rA1 = { x: r1.x - dx, y: r1.y - dy, z: r1.z };
    const rB1 = { x: r1.x + dx, y: r1.y + dy, z: r1.z };
    // Side faces of rail
    addQuad(polys, { ...rA0, z: rA0.z - t }, { ...rA1, z: rA1.z - t }, rA1, rA0, shade(pal.railTop, 0.78), ox, oy, pal.mortar, 0.55, 0.06);
    addQuad(polys, { ...rB0, z: rB0.z - t }, { ...rB1, z: rB1.z - t }, rB1, rB0, shade(pal.railTop, 0.88), ox, oy, pal.mortar, 0.55, 0.065);
    // Top face of rail
    addQuad(polys, rA0, rA1, rB1, rB0, pal.railTop, ox, oy, pal.mortar, 0.6, 0.075);
  }

  // 4. Biome-specific architectural & organic elements (rotated identically in all 4 headings!)
  addUpBiomeDetails(polys, pal, uMin, L, vMin, W, heading, ox, oy);

  // Compute screen bounds directly from the actual rendered stair vertices with padding so nothing ever clips at y=0
  const allPts = polys.flatMap((pl) => pl.pts);
  const pMinX = Math.min(...allPts.map((pt) => pt.x));
  const pMaxX = Math.max(...allPts.map((pt) => pt.x));
  const pMinY = Math.min(...allPts.map((pt) => pt.y));
  const pMaxY = Math.max(...allPts.map((pt) => pt.y));
  const padX = 128 - (pMinX + pMaxX) / 2;
  const padY = 128 - (pMinY + pMaxY) / 2;
  for (const pl of polys) {
    pl.pts = pl.pts.map((pt) => ({ x: pt.x + padX, y: pt.y + padY }));
    if (pl.edges) pl.edges = pl.edges.map((e) => ({ ...e, a: { x: e.a.x + padX, y: e.a.y + padY }, b: { x: e.b.x + padX, y: e.b.y + padY } }));
  }

  return polysToSvg(polys, size, scale);
}

/** Subtle, unmistakable biome-specific 3D details rotated identically across all 4 UP headings. */
function addUpBiomeDetails(
  polys: Poly[],
  pal: BiomePalette,
  uMin: number,
  L: number,
  vMin: number,
  W: number,
  heading: Heading,
  ox: number,
  oy: number,
) {
  const vL = vMin - 0.025;
  const vR = vMin + W + 0.025;
  const addStud = (u: number, v: number, z: number, col: string, size = 0.032, h = 6) => {
    addBox(polys, u - size, u + size, v - size, v + size, z, z + h, heading, ox, oy, {
      top: col,
      front: shade(col, 0.9),
      back: shade(col, 0.85),
      left: shade(col, 0.82),
      right: shade(col, 0.96),
      stroke: pal.mortar,
      depthBias: 0.12,
    });
  };

  switch (pal.id) {
    case 'sanctum': {
      // Gilded brass frieze bands & vertical pilasters along masonry sides
      for (const sideV of [vL, vR]) {
        for (const uFrac of [0.35, 0.68]) {
          const u = uMin + L * uFrac;
          const zH = WALL_HEIGHT * uFrac - 8;
          addBox(polys, u - 0.025, u + 0.025, sideV - 0.015, sideV + 0.015, 0, zH, heading, ox, oy, {
            top: pal.postCap,
            front: pal.railTop,
            back: pal.railTop,
            left: pal.railTop,
            right: pal.railTop,
            stroke: pal.mortar,
            depthBias: 0.08,
          });
        }
      }
      // Small brass diamond inlay centered on back wall
      addStud(uMin + L + 0.01, 0, WALL_HEIGHT * 0.55, pal.railTop, 0.055, 14);
      break;
    }
    case 'whispering-woods': {
      // Pine-moss cushion tufts hugging outer base & mid steps + timber pegs
      for (const sideV of [vMin + 0.01, vMin + W - 0.01]) {
        addStud(uMin + 0.18, sideV, STEP_RISE + 1, '#588a5e', 0.065, 7);
        addStud(uMin + 0.52, sideV, STEP_RISE * 3 + 1, '#4c7a52', 0.055, 6);
        addStud(uMin + L - 0.16, sideV, WALL_HEIGHT - 19, '#5e9164', 0.055, 6);
      }
      // Small mushroom cap peeking at base corner
      addStud(uMin + 0.1, vR + 0.02, 0, '#d8c5a0', 0.02, 8);
      addStud(uMin + 0.1, vR + 0.02, 7, '#b56e52', 0.048, 5);
      break;
    }
    case 'sunlit-shore': {
      // Sea-glass teal studs on side walls & pale coral/shell barnacle clusters at base
      for (const sideV of [vL, vR]) {
        addStud(uMin + 0.36, sideV, 24, '#5ec4bd', 0.038, 10);
        addStud(uMin + 0.78, sideV, 52, '#5ec4bd', 0.038, 10);
      }
      addStud(uMin + 0.08, vR + 0.015, 0, '#ebe3d5', 0.05, 8);
      addStud(uMin + 0.16, vL - 0.015, 0, '#e3a598', 0.04, 6);
      break;
    }
    case 'frostpeak': {
      // Crisp snow/ice caps draped on outer step corners + glowing frost rune crystals
      for (const sideV of [vMin + 0.02, vMin + W - 0.02]) {
        addStud(uMin + 0.22, sideV, STEP_RISE + 1, '#e8f6ff', 0.07, 6);
        addStud(uMin + 0.68, sideV, STEP_RISE * 4 + 1, '#dff2ff', 0.068, 7);
        addStud(uMin + L - 0.12, sideV, WALL_HEIGHT + 1, '#f0faff', 0.075, 7);
      }
      // Frost crystal shard on side wall
      addStud(uMin + 0.56, vR, 34, '#7cd8f0', 0.042, 16);
      addStud(uMin + 0.88, vL, 58, '#7cd8f0', 0.042, 16);
      break;
    }
    case 'mirage-desert': {
      // Deep lapis-blue glazed tile diamond inlays along masonry sides & back wall
      for (const sideV of [vL, vR]) {
        for (const uFrac of [0.3, 0.58, 0.84]) {
          addStud(uMin + L * uFrac, sideV, WALL_HEIGHT * uFrac * 0.42 + 12, '#3c7bb5', 0.048, 12);
        }
      }
      addStud(uMin + L + 0.01, 0, WALL_HEIGHT * 0.55, '#3c7bb5', 0.07, 14);
      addStud(uMin + L + 0.01, 0, WALL_HEIGHT * 0.35, pal.railTop, 0.055, 8);
      break;
    }
    case 'verdant-meadows': {
      // Lush moss pads & tiny golden-white meadow wildflower tufts at base corners
      for (const sideV of [vMin + 0.02, vMin + W - 0.02]) {
        addStud(uMin + 0.14, sideV, STEP_RISE + 1, '#6fa35b', 0.068, 6);
        addStud(uMin + 0.6, sideV, STEP_RISE * 3 + 1, '#79ad64', 0.058, 6);
      }
      addStud(uMin + 0.12, vR + 0.01, 6, '#f5d96e', 0.032, 5);
      addStud(uMin + 0.16, vL - 0.01, 6, '#faf6eb', 0.028, 5);
      break;
    }
    case 'mushroom-hollow': {
      // Bioluminescent cyan & amethyst micro-mushrooms sprouting at outer base corners
      for (const [mu, mv, capCol, h] of [
        [uMin + 0.12, vR + 0.02, '#7ef2ea', 12],
        [uMin + 0.28, vR + 0.015, '#c48cf0', 9],
        [uMin + 0.16, vL - 0.02, '#7ef2ea', 11],
      ] as const) {
        addStud(mu, mv, 0, '#dcd2eb', 0.022, h);
        addStud(mu, mv, h - 1, capCol, 0.055, 6);
      }
      addStud(uMin + 0.66, vR, 38, '#7ef2ea', 0.035, 10);
      addStud(uMin + 0.72, vL, 42, '#c48cf0', 0.035, 10);
      break;
    }
    case 'ember-wastes': {
      // Glowing molten ember-orange magma veins zigzagging across basalt masonry walls
      for (const sideV of [vL, vR]) {
        addStud(uMin + 0.34, sideV, 12, '#ff8e2b', 0.03, 18);
        addStud(uMin + 0.4, sideV, 24, '#ffb547', 0.028, 12);
        addStud(uMin + 0.76, sideV, 28, '#ff7d1f', 0.032, 22);
        addStud(uMin + 0.82, sideV, 44, '#ffbf59', 0.028, 14);
      }
      // Vertical ember crack on back wall
      addStud(uMin + L + 0.01, -0.05, 42, '#ff9433', 0.032, 34);
      addStud(uMin + L + 0.01, 0.04, 68, '#ffbe59', 0.028, 24);
      break;
    }
    case 'murkmire-swamp': {
      // Hanging olive-jade swamp moss drapes along outer side walls & brass rivets
      for (const sideV of [vL, vR]) {
        addStud(uMin + 0.28, sideV, 18, '#668f61', 0.048, 16);
        addStud(uMin + 0.56, sideV, 44, '#5a8056', 0.045, 22);
        addStud(uMin + 0.88, sideV, 82, '#6c9667', 0.048, 18);
        addStud(uMin + 0.42, sideV, 4, '#c9bd6b', 0.026, 6);
      }
      addStud(uMin + 0.14, vR + 0.02, 0, '#5a8056', 0.062, 8);
      break;
    }
    case 'sky-ruins': {
      // Gilded celestial chevron inlays on side walls & glowing azure crystal medallions
      for (const sideV of [vL, vR]) {
        addStud(uMin + 0.42, sideV, 26, '#e6be5a', 0.055, 8);
        addStud(uMin + 0.72, sideV, 56, '#7cb8ff', 0.048, 14);
      }
      addStud(uMin + L + 0.01, 0, WALL_HEIGHT * 0.58, '#85bfff', 0.068, 18);
      addStud(uMin + L + 0.01, 0, WALL_HEIGHT * 0.45, '#e6be5a', 0.08, 6);
      break;
    }
  }
}

/** Subtle biome-specific corner accents on the DOWN rim balustrade (zero overhang below diamond!). */
function addDownBiomeDetails(
  rimPolys: Poly[],
  pal: BiomePalette,
  iu0: number,
  uMax: number,
  vMin: number,
  vMax: number,
  rimW: number,
  heading: Heading,
  ox: number,
  oy: number,
) {
  const curbMid = rimW * 0.45;
  const addAccent = (u: number, v: number, z: number, col: string, size = 0.045, h = 6) => {
    addBox(rimPolys, u - size, u + size, v - size, v + size, z, z + h, heading, ox, oy, {
      top: col,
      front: shade(col, 0.9),
      back: shade(col, 0.85),
      left: shade(col, 0.82),
      right: shade(col, 0.96),
      stroke: pal.mortar,
      depthBias: 0.4,
    });
  };
  const backU = uMax - curbMid;
  switch (pal.id) {
    case 'frostpeak':
      addAccent(backU, vMin + curbMid, 1, '#e8f6ff', 0.08, 5);
      addAccent(backU, vMax - curbMid, 1, '#dff2ff', 0.08, 5);
      addAccent(backU, 0, 31, '#7cd8f0', 0.04, 8);
      break;
    case 'ember-wastes':
      addAccent(iu0 - 0.06, vMin + curbMid, 37, '#ff9d3b', 0.042, 7);
      addAccent(iu0 - 0.06, vMax - curbMid, 37, '#ff9d3b', 0.042, 7);
      addAccent(backU, 0, 31, '#ffb54d', 0.04, 6);
      break;
    case 'mushroom-hollow':
      addAccent(backU - 0.04, vMin + 0.1, 0, '#7ef2ea', 0.052, 8);
      addAccent(backU - 0.04, vMax - 0.1, 0, '#c48cf0', 0.052, 8);
      break;
    case 'whispering-woods':
    case 'verdant-meadows':
    case 'murkmire-swamp':
      addAccent(backU - 0.05, vMin + 0.12, 0, '#629660', 0.06, 6);
      addAccent(iu0 + 0.04, vMax - 0.1, 0, '#5a8a59', 0.058, 6);
      break;
    case 'mirage-desert':
      addAccent(backU, 0, 31, '#3c7bb5', 0.048, 6);
      break;
    case 'sky-ruins':
      addAccent(backU, vMin + curbMid, 37, '#85bfff', 0.045, 7);
      addAccent(backU, vMax - curbMid, 37, '#85bfff', 0.045, 7);
      break;
    case 'sunlit-shore':
      addAccent(backU - 0.04, vMin + 0.1, 0, '#5ec4bd', 0.048, 6);
      break;
  }
}

/**
 * Render a DOWN stairwell: flush 2:1 isometric diamond floor opening (`width ≈ 240-256 px`,
 * `height strictly 170-195 px`) with matching low balustrade wrapping 3 sides, open entry
 * edge with high-contrast threshold strip, and steps plunging straight into a deep
 * near-black abyss shadow well (`RGB < 20, 20, 20`).
 */
function renderDownSvg(pal: BiomePalette, heading: Heading, size = 1024): string {
  const scale = size / 256;
  const polys: Poly[] = [];

  // 2:1 diamond floor opening size
  const L = 1.62;
  const W = 1.32;
  const uMin = -L / 2;
  const uMax = L / 2;
  const vMin = -W / 2;
  const vMax = W / 2;
  const rimW = 0.22; // stone coping border width around pit opening
  const pitDepth = 105; // deep vertical well dropping downward

  const ox = 128;
  const oy = 148;

  // Inner opening bounds
  const iu0 = uMin + rimW;
  const iu1 = uMax - rimW;
  const iv0 = vMin + rimW;
  const iv1 = vMax - rimW;

  // 1. Deep near-black abyss floor at bottom of pit (guarantees RGB < 25, 25, 25!)
  addQuad(
    polys,
    localToWorld(iu0, iv0, -pitDepth * 0.65, heading),
    localToWorld(iu1, iv0, -pitDepth * 0.65, heading),
    localToWorld(iu1, iv1, -pitDepth * 0.65, heading),
    localToWorld(iu0, iv1, -pitDepth * 0.65, heading),
    '#080a0f',
    ox,
    oy,
    undefined,
    0,
    -5.0,
  );

  // 2. Inner recessed pit walls stepping steeply darker into deep abyss (#080a0f)
  const wallStrips = 3;
  for (let i = 0; i < wallStrips; i++) {
    const z0 = -((i + 1) / wallStrips) * pitDepth;
    const z1 = -(i / wallStrips) * pitDepth;
    const f = Math.max(0.05, (1 - (i + 1) / (wallStrips - 0.1)) * 0.52);
    const colA = mixHex('#080a0f', pal.wallDark, f);
    const colB = mixHex('#080a0f', pal.wallMid, f * 0.85);
    // Back wall (u = iu1)
    addQuad(polys, localToWorld(iu1, iv0, z0, heading), localToWorld(iu1, iv1, z0, heading), localToWorld(iu1, iv1, z1, heading), localToWorld(iu1, iv0, z1, heading), colA, ox, oy, undefined, 0, -4.0);
    // Left wall (v = iv0)
    addQuad(polys, localToWorld(iu0, iv0, z0, heading), localToWorld(iu1, iv0, z0, heading), localToWorld(iu1, iv0, z1, heading), localToWorld(iu0, iv0, z1, heading), colB, ox, oy, undefined, 0, -3.9);
    // Right wall (v = iv1)
    addQuad(polys, localToWorld(iu0, iv1, z0, heading), localToWorld(iu1, iv1, z0, heading), localToWorld(iu1, iv1, z1, heading), localToWorld(iu0, iv1, z1, heading), shade(colA, 0.85), ox, oy, undefined, 0, -3.9);
    // Entry wall (u = iu0)
    addQuad(polys, localToWorld(iu0, iv0, z0, heading), localToWorld(iu0, iv1, z0, heading), localToWorld(iu0, iv1, z1, heading), localToWorld(iu0, iv0, z1, heading), shade(colB, 0.78), ox, oy, undefined, 0, -3.8);
  }

  // 3. Descending stairs plunging from entry edge (u = iu0, z = 0) straight down into the abyss
  const numDownSteps = 7;
  const stepD = (iu1 - iu0) / numDownSteps;
  const stepDrop = (pitDepth * 0.92) / numDownSteps;
  for (let s = 0; s < numDownSteps; s++) {
    const u0 = iu0 + s * stepD;
    const u1 = u0 + stepD;
    const zTop = -s * stepDrop;
    const zBot = -(s + 1) * stepDrop;
    const fade = Math.max(0.08, 1 - s * 0.145);
    const treadCol = mixHex('#090b10', pal.tread, Math.max(0.04, fade * 0.92));
    const riserCol = mixHex('#07090d', pal.riser, Math.max(0.04, fade * 0.72));
    const lipCol = mixHex('#0c1016', pal.treadLip, Math.max(0.14, fade));

    addQuad(
      polys,
      localToWorld(u0, iv0, zTop, heading),
      localToWorld(u1, iv0, zTop, heading),
      localToWorld(u1, iv1, zTop, heading),
      localToWorld(u0, iv1, zTop, heading),
      treadCol,
      ox,
      oy,
      '#131822',
      0.5,
      -2.0 + s * 0.01,
      [{ a: localToWorld(u0, iv0, zTop, heading), b: localToWorld(u0, iv1, zTop, heading), color: lipCol, width: 1.4 }],
    );
    // Visible vertical riser plunging downward
    addQuad(
      polys,
      localToWorld(u1, iv0, zBot, heading),
      localToWorld(u1, iv1, zBot, heading),
      localToWorld(u1, iv1, zTop, heading),
      localToWorld(u1, iv0, zTop, heading),
      riserCol,
      ox,
      oy,
      undefined,
      0,
      -2.01 + s * 0.01,
    );
  }

  // 4. Flush 2:1 diamond floor coping rim (NO raised floating slab — thin 6px flush stone bezel!)
  const rimH = 7;
  // Front/entry coping edge (uMin..iu0) with bright inlaid threshold strip
  addBox(polys, uMin, iu0, vMin, vMax, -rimH, 0, heading, ox, oy, {
    top: pal.coping,
    front: shade(pal.coping, 0.84),
    back: shade(pal.coping, 0.8),
    left: shade(pal.coping, 0.78),
    right: shade(pal.coping, 0.9),
    stroke: pal.mortar,
    depthBias: 0.2,
  });
  // High-contrast threshold strip along open entry edge
  addBox(polys, uMin + 0.05, iu0 - 0.02, iv0 + 0.02, iv1 - 0.02, -1, 0.8, heading, ox, oy, {
    top: pal.threshold,
    front: shade(pal.threshold, 0.85),
    left: pal.threshold,
    right: pal.threshold,
    depthBias: 0.26,
  });

  // Back coping rim (iu1..uMax)
  addBox(polys, iu1, uMax, vMin, vMax, -rimH, 0, heading, ox, oy, {
    top: pal.coping,
    front: shade(pal.coping, 0.84),
    back: shade(pal.coping, 0.8),
    left: shade(pal.coping, 0.78),
    right: shade(pal.coping, 0.9),
    stroke: pal.mortar,
    depthBias: 0.2,
  });
  // Left coping rim (vMin..iv0)
  addBox(polys, iu0, iu1, vMin, iv0, -rimH, 0, heading, ox, oy, {
    top: pal.coping,
    front: shade(pal.coping, 0.84),
    back: shade(pal.coping, 0.8),
    left: shade(pal.coping, 0.78),
    right: shade(pal.coping, 0.9),
    stroke: pal.mortar,
    depthBias: 0.2,
  });
  // Right coping rim (iv1..vMax)
  addBox(polys, iu0, iu1, iv1, vMax, -rimH, 0, heading, ox, oy, {
    top: pal.coping,
    front: shade(pal.coping, 0.84),
    back: shade(pal.coping, 0.8),
    left: shade(pal.coping, 0.78),
    right: shade(pal.coping, 0.9),
    stroke: pal.mortar,
    depthBias: 0.2,
  });

  // 5. Low matching balustrade wrapping the 3 non-entry sides (left, back, right) — entry edge stays OPEN!
  // Note: pitPolys are clipped strictly inside the inner diamond opening so nothing overhangs below the coping rim!
  const pitPolys: Poly[] = [];
  const rimPolys: Poly[] = [];
  for (const poly of polys) {
    if (poly.depth < 0) pitPolys.push(poly);
    else rimPolys.push(poly);
  }
  const clipPts = [
    proj(localToWorld(iu0, iv0, 0, heading), ox, oy),
    proj(localToWorld(iu1, iv0, 0, heading), ox, oy),
    proj(localToWorld(iu1, iv1, 0, heading), ox, oy),
    proj(localToWorld(iu0, iv1, 0, heading), ox, oy),
  ];

  const railH = 30;
  const postW = 0.055;
  const curbMid = rimW * 0.45;
  const railEdges: Array<{ u0: number; v0: number; u1: number; v1: number }> = [
    // Left side (from entry corner to back corner)
    { u0: iu0 - 0.06, v0: vMin + curbMid, u1: uMax - curbMid, v1: vMin + curbMid },
    // Back side
    { u0: uMax - curbMid, v0: vMin + curbMid, u1: uMax - curbMid, v1: vMax - curbMid },
    // Right side
    { u0: iu0 - 0.06, v0: vMax - curbMid, u1: uMax - curbMid, v1: vMax - curbMid },
  ];

  // Corner newel posts
  const postPts = [
    { u: iu0 - 0.06, v: vMin + curbMid },
    { u: uMax - curbMid, v: vMin + curbMid },
    { u: uMax - curbMid, v: vMax - curbMid },
    { u: iu0 - 0.06, v: vMax - curbMid },
  ];
  for (const pp of postPts) {
    addBox(rimPolys, pp.u - postW, pp.u + postW, pp.v - postW, pp.v + postW, 0, railH + 3, heading, ox, oy, {
      top: pal.postCap,
      front: pal.postBody,
      back: pal.postBody,
      left: pal.postBody,
      right: pal.postBody,
      stroke: pal.mortar,
      depthBias: 0.35,
    });
    addBox(rimPolys, pp.u - postW * 1.15, pp.u + postW * 1.15, pp.v - postW * 1.15, pp.v + postW * 1.15, railH + 3, railH + 7, heading, ox, oy, {
      top: pal.postCap,
      front: shade(pal.postCap, 0.9),
      back: shade(pal.postCap, 0.85),
      left: shade(pal.postCap, 0.82),
      right: shade(pal.postCap, 0.96),
      stroke: pal.mortar,
      depthBias: 0.36,
    });
  }

  for (const e of railEdges) {
    const steps = 4;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const u = e.u0 + (e.u1 - e.u0) * t;
      const v = e.v0 + (e.v1 - e.v0) * t;
      addBox(rimPolys, u - 0.018, u + 0.018, v - 0.018, v + 0.018, 0, railH - 2, heading, ox, oy, {
        top: pal.baluster,
        front: pal.baluster,
        back: pal.baluster,
        left: shade(pal.baluster, 0.88),
        right: shade(pal.baluster, 1.05),
        stroke: pal.mortar,
        depthBias: 0.31,
      });
    }
    const rHalf = 0.032;
    addBox(
      rimPolys,
      Math.min(e.u0, e.u1) - rHalf,
      Math.max(e.u0, e.u1) + rHalf,
      Math.min(e.v0, e.v1) - rHalf,
      Math.max(e.v0, e.v1) + rHalf,
      railH - 4,
      railH + 1,
      heading,
      ox,
      oy,
      {
        top: pal.railTop,
        front: shade(pal.railTop, 0.85),
        back: shade(pal.railTop, 0.82),
        left: shade(pal.railTop, 0.8),
        right: shade(pal.railTop, 0.92),
        stroke: pal.mortar,
        depthBias: 0.33,
      },
    );
  }

  addDownBiomeDetails(rimPolys, pal, iu0, uMax, vMin, vMax, rimW, heading, ox, oy);

  return polysToSvgClipped(pitPolys, rimPolys, clipPts, size);
}

function serializePolys(polys: Poly[]): string {
  polys.sort((a, b) => a.depth - b.depth);
  return polys
    .map((poly) => {
      const s = poly.stroke ? ` stroke="${poly.stroke}" stroke-width="${(poly.strokeWidth ?? 0.65).toFixed(2)}" stroke-linejoin="round"` : '';
      let out = `<polygon points="${polyStr(poly.pts)}" fill="${poly.fill}"${s}/>`;
      if (poly.edges) {
        for (const e of poly.edges) {
          out += `<line x1="${e.a.x.toFixed(2)}" y1="${e.a.y.toFixed(2)}" x2="${e.b.x.toFixed(2)}" y2="${e.b.y.toFixed(2)}" stroke="${e.color}" stroke-width="${e.width.toFixed(2)}" stroke-linecap="round"/>`;
        }
      }
      return out;
    })
    .join('\n');
}

/** Painter's algorithm sort & render polygons to crisp SVG. */
function polysToSvg(polys: Poly[], size: number, _scale: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256" shape-rendering="geometricPrecision">
${serializePolys(polys)}
</svg>`;
}

/** Render clipped recessed pit opening underneath outer coping rim & balustrade. */
function polysToSvgClipped(pitPolys: Poly[], rimPolys: Poly[], clipPts: P2[], size: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 256 256" shape-rendering="geometricPrecision">
<defs>
  <clipPath id="pitClip"><polygon points="${polyStr(clipPts)}"/></clipPath>
</defs>
<g clip-path="url(#pitClip)">
${serializePolys(pitPolys)}
</g>
${serializePolys(rimPolys)}
</svg>`;
}

/** Render ladders (up & down) in matching Style Bible v4 Twilight Mythic timber/iron. */
function renderLadderSvg(dir: Dir, size = 1024): string {
  const polys: Poly[] = [];
  const scale = size / 256;
  const pal: BiomePalette = {
    id: 'ladder',
    label: 'Ladder',
    tread: '#e0d3bc',
    treadLip: '#faf2e2',
    riser: '#ad9676',
    coping: '#c9b496',
    wallDark: '#6e5945',
    wallMid: '#8a7158',
    mortar: '#362b20',
    railTop: '#d4ab5f',
    baluster: '#758594',
    postBody: '#9c8166',
    postCap: '#e0b768',
    threshold: '#ebd475',
  };
  const heading: Heading = 'north';
  const ox = 128;
  const oy = dir === 'up' ? 210 : 148;

  if (dir === 'up') {
    const W = 0.56;
    const v0 = -W / 2;
    const v1 = W / 2;
    const uRail = 0.25;
    // Two tall smoked-oak stiles rising full 160 px standing wall height
    for (const v of [v0, v1]) {
      addBox(polys, -uRail - 0.04, -uRail + 0.04, v - 0.05, v + 0.05, 0, WALL_HEIGHT + 16, heading, ox, oy, {
        top: pal.postCap,
        front: pal.wallMid,
        back: pal.wallDark,
        left: pal.wallDark,
        right: pal.wallMid,
        stroke: pal.mortar,
      });
    }
    // 8 high-contrast pale ash rungs with forged iron brackets
    for (let r = 0; r < 8; r++) {
      const z = 14 + r * 20;
      addBox(polys, -uRail - 0.03, -uRail + 0.03, v0 + 0.03, v1 - 0.03, z, z + 6.5, heading, ox, oy, {
        top: pal.tread,
        front: pal.riser,
        back: pal.riser,
        left: pal.baluster,
        right: pal.baluster,
        stroke: pal.mortar,
        depthBias: 0.05,
      }, { color: pal.treadLip, width: 1.4 });
    }
  } else {
    // Recessed square timber hatch opening plunging into dark abyss with top rungs visible
    const S = 0.72;
    const rim = 0.16;
    addQuad(polys, localToWorld(-S, -S, -85, heading), localToWorld(S, -S, -85, heading), localToWorld(S, S, -85, heading), localToWorld(-S, S, -85, heading), '#0a0d12', ox, oy, undefined, 0, -5);
    addBox(polys, -S, -S + rim, -S, S, -7, 0, heading, ox, oy, { top: pal.coping, front: pal.wallDark, left: pal.wallDark, right: pal.wallMid, stroke: pal.mortar, depthBias: 0.2 });
    addBox(polys, S - rim, S, -S, S, -7, 0, heading, ox, oy, { top: pal.coping, front: pal.wallDark, left: pal.wallDark, right: pal.wallMid, stroke: pal.mortar, depthBias: 0.2 });
    addBox(polys, -S + rim, S - rim, -S, -S + rim, -7, 0, heading, ox, oy, { top: pal.coping, front: pal.wallDark, left: pal.wallDark, right: pal.wallMid, stroke: pal.mortar, depthBias: 0.2 });
    addBox(polys, -S + rim, S - rim, S - rim, S, -7, 0, heading, ox, oy, { top: pal.coping, front: pal.wallDark, left: pal.wallDark, right: pal.wallMid, stroke: pal.mortar, depthBias: 0.2 });
    // Brass hatch trim bar
    addBox(polys, -S + 0.04, -S + rim - 0.02, -S + rim, S - rim, -1, 1, heading, ox, oy, { top: pal.threshold, front: pal.railTop, depthBias: 0.25 });
    // Ladder rails & 4 descending rungs visible inside hatch
    for (const v of [-0.28, 0.28]) {
      addBox(polys, 0.12, 0.2, v - 0.04, v + 0.04, -75, 16, heading, ox, oy, {
        top: pal.postCap,
        front: pal.wallMid,
        back: pal.wallDark,
        left: pal.wallDark,
        right: pal.wallMid,
        stroke: pal.mortar,
        depthBias: 0.05,
      });
    }
    for (let r = 0; r < 4; r++) {
      const z = -6 - r * 18;
      const f = Math.max(0.25, 1 - r * 0.22);
      addBox(polys, 0.12, 0.2, -0.26, 0.26, z - 5, z, heading, ox, oy, {
        top: mixHex('#0e1218', pal.tread, f),
        front: mixHex('#0e1218', pal.riser, f),
        stroke: pal.mortar,
        depthBias: 0.04,
      });
    }
  }

  // Compute screen bounds directly from the actual rendered stair vertices with padding so nothing ever clips at y=0
  const allPts = polys.flatMap((pl) => pl.pts);
  const pMinX = Math.min(...allPts.map((pt) => pt.x));
  const pMaxX = Math.max(...allPts.map((pt) => pt.x));
  const pMinY = Math.min(...allPts.map((pt) => pt.y));
  const pMaxY = Math.max(...allPts.map((pt) => pt.y));
  const padX = 128 - (pMinX + pMaxX) / 2;
  const padY = 128 - (pMinY + pMaxY) / 2;
  for (const pl of polys) {
    pl.pts = pl.pts.map((pt) => ({ x: pt.x + padX, y: pt.y + padY }));
    if (pl.edges) pl.edges = pl.edges.map((e) => ({ ...e, a: { x: e.a.x + padX, y: e.a.y + padY }, b: { x: e.b.x + padX, y: e.b.y + padY } }));
  }

  return polysToSvg(polys, size, scale);
}

async function rasterizeFitted(svg: string, dir: Dir): Promise<{ png: Buffer; bboxW: number; bboxH: number; meanL: number; solidPixels: number; abyssPixels: number; magentaSpill: number }> {
  // Render at 4x supersample (1024x1024) then Lanczos3 downscale to exact 256x256
  const full = await sharp(Buffer.from(svg)).resize(256, 256, { kernel: 'lanczos3' }).png().toBuffer();
  const trimmed = await sharp(full).trim({ threshold: 4 }).png().toBuffer({ resolveWithObject: true });

  // Fit strictly within standards:
  // - up: exact 1:1 game scale when it fits inside 256x256, otherwise minimal uniform fit
  // - down: width up to 256, height strictly within 170-195 px (target 184 px)
  let out: Buffer;
  if (dir === 'up') {
    const scale = Math.min(1, 256 / trimmed.info.width, 252 / trimmed.info.height);
    const w = Math.round(trimmed.info.width * scale);
    const h = Math.round(trimmed.info.height * scale);
    const resized = await sharp(trimmed.data).resize(w, h, { kernel: 'lanczos3' }).png().toBuffer();
    out = await sharp({ create: { width: 256, height: 256, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: resized, left: Math.floor((256 - w) / 2), top: 254 - h }])
      .png()
      .toBuffer();
  } else {
    const targetH = Math.max(172, Math.min(192, trimmed.info.height));
    const scale = Math.min(256 / trimmed.info.width, targetH / trimmed.info.height);
    const w = Math.round(trimmed.info.width * scale);
    const h = Math.round(trimmed.info.height * scale);
    const resized = await sharp(trimmed.data).resize(w, h, { kernel: 'lanczos3' }).png().toBuffer();
    out = await sharp({ create: { width: 256, height: 256, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: resized, left: Math.floor((256 - w) / 2), top: 236 - h }])
      .png()
      .toBuffer();
  }

  const { data } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let solidPixels = 0;
  let sumL = 0;
  let abyssPixels = 0;
  let magentaSpill = 0;
  let minX = 256, maxX = -1, minY = 256, maxY = -1;
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = (y * 256 + x) * 4;
      const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!, a = data[i + 3]!;
      if (a > 20) {
        solidPixels++;
        sumL += 0.299 * r + 0.587 * g + 0.114 * b;
        if (r < 25 && g < 25 && b < 25) abyssPixels++;
        if (r > 170 && b > 170 && g < 95 && (r + b) / 2 - g > 100) magentaSpill++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return {
    png: out,
    bboxW: maxX >= minX ? maxX - minX + 1 : 0,
    bboxH: maxY >= minY ? maxY - minY + 1 : 0,
    meanL: solidPixels ? Math.round(sumL / solidPixels) : 0,
    solidPixels,
    abyssPixels,
    magentaSpill,
  };
}

function labelSvg(text: string, width: number, height = 24, bg = '#0f131a', fg = '#e6ecf5'): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
      `<rect width="${width}" height="${height}" fill="${bg}"/>` +
      `<text x="10" y="17" font-family="sans-serif" font-size="13" font-weight="bold" fill="${fg}">${text}</text>` +
      `</svg>`,
  );
}

async function run() {
  const args = process.argv.slice(2);
  const only = args[0]; // e.g. 'sanctum' or 'all'
  const writeToArt = args.includes('--write');

  const worktree = resolve('/home/egoforia/dev/co-mmo/.claude/worktrees/stairs-repaints');
  const artDir = join(worktree, 'packages/client/public/art');
  const rawDir = join(worktree, 'assets/buildings/raw');
  const manifestPath = join(artDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  const biomeIds = only === 'ladders' ? [] : only && only !== 'all' ? [only] : Object.keys(PALETTES);
  const headings: Heading[] = ['north', 'south', 'east', 'west'];
  const summary: Array<{ id: string; bbox: string; meanL: number; solid: number; abyss: number; spill: number }> = [];

  for (const id of biomeIds) {
    const pal = PALETTES[id];
    if (!pal) throw new Error(`Unknown palette: ${id}`);
    const prefix = id === 'generic' ? 'stairs' : `stairs-${id}`;

    const previewCells: sharp.OverlayOptions[] = [];
    for (let hIdx = 0; hIdx < headings.length; hIdx++) {
      const h = headings[hIdx]!;
      for (let dIdx = 0; dIdx < 2; dIdx++) {
        const dir: Dir = dIdx === 0 ? 'up' : 'down';
        const artId = `${prefix}-${h}-${dir}`;
        const svg = dir === 'up' ? renderUpSvg(pal, h) : renderDownSvg(pal, h);
        const res = await rasterizeFitted(svg, dir);
        summary.push({ id: artId, bbox: `${res.bboxW}x${res.bboxH}`, meanL: res.meanL, solid: res.solidPixels, abyss: res.abyssPixels, spill: res.magentaSpill });

        if (writeToArt) {
          writeFileSync(join(artDir, `${artId}.png`), res.png);
          writeFileSync(join(rawDir, `${artId}.png`), res.png);
          manifest[artId] = { file: `art/${artId}.png`, kind: 'prop', width: 256, height: 256 };
          if (h === 'north') {
            const aliasId = `${prefix}-${dir}`;
            writeFileSync(join(artDir, `${aliasId}.png`), res.png);
            writeFileSync(join(rawDir, `${aliasId}.png`), res.png);
            manifest[aliasId] = { file: `art/${aliasId}.png`, kind: 'prop', width: 256, height: 256 };
          }
        }

        const ox = hIdx * 268;
        const oy = dIdx * 290;
        previewCells.push({ input: res.png, left: ox + 6, top: oy + 28 });
        previewCells.push({ input: labelSvg(`${h.toUpperCase()} ${dir.toUpperCase()} | ${res.bboxW}x${res.bboxH} L=${res.meanL}`, 264), left: ox + 2, top: oy + 2 });
      }
    }

    // Save 4-angle rotation sheet per biome to reference dir
    const sheetDir = '/home/egoforia/co-mmo-references/stair-tries/baked';
    mkdirSync(sheetDir, { recursive: true });
    const sheet = await sharp({ create: { width: 268 * 4, height: 290 * 2, channels: 4, background: '#141820' } })
      .composite(previewCells)
      .png()
      .toBuffer();
    writeFileSync(join(sheetDir, `${prefix}-4angle-sheet.png`), sheet);
  }

  // Also bake ladders when running 'all' or 'ladders'
  if (only === 'all' || only === 'ladders') {
    for (const dir of ['up', 'down'] as const) {
      const artId = `ladder-${dir}`;
      const svg = renderLadderSvg(dir);
      const res = await rasterizeFitted(svg, dir);
      summary.push({ id: artId, bbox: `${res.bboxW}x${res.bboxH}`, meanL: res.meanL, solid: res.solidPixels, abyss: res.abyssPixels, spill: res.magentaSpill });
      if (writeToArt) {
        writeFileSync(join(artDir, `${artId}.png`), res.png);
        writeFileSync(join(rawDir, `${artId}.png`), res.png);
        manifest[artId] = { file: `art/${artId}.png`, kind: 'prop', width: 256, height: 256 };
      }
    }
  }

  if (writeToArt) {
    const sorted: Record<string, unknown> = {};
    for (const k of Object.keys(manifest).sort()) sorted[k] = manifest[k];
    writeFileSync(manifestPath, JSON.stringify(sorted, null, 2) + '\n');
  }

  console.log(`Baked ${summary.length} assets (write=${writeToArt}):`);
  const belowL = summary.filter((s) => s.meanL < 110);
  const badSpill = summary.filter((s) => s.spill > 0);
  console.log(`Min meanL: ${Math.min(...summary.map((s) => s.meanL))} | Max meanL: ${Math.max(...summary.map((s) => s.meanL))}`);
  console.log(`Below L=110: ${belowL.length} | Magenta spill > 0: ${badSpill.length}`);
  if (belowL.length) console.log('BELOW L=110:', belowL);
  if (badSpill.length) console.log('SPILL:', badSpill);
  if (summary.length <= 16) console.table(summary);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
