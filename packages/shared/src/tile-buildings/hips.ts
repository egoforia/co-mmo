import type { PlanTile } from './plan.ts';

// The shape of a hipped roof over any outline. It climbs evenly from every
// outside wall, so a point of it is as high as it is far from the nearest
// one, counted along the grid. A tile of it is then one of a few shapes
// lifted so many steps, which a fixed set of pieces draws (pieces.ts). This
// file knows tiles only, no plans and no pictures.

/** How many steps, a tile in from the wall each, a roof climbs before it runs flat; fewer where the walls of a storey above rise from it, to leave its windows clear. */
export const HIP_STEPS = { top: 6, underWalls: 2 };

/** A step's rise in the pixels pieces are pictured at (TILE_PIECE_U). */
export const HIP_RISE = 40;

/**
 * One tile's shape: which corners (north-west, north-east, south-west,
 * south-east) are a step above the lowest, then which edges (north, east,
 * south, west) rise to a ridge half a step up in their middle. A tile's own
 * middle is always half a step up. 'flat' is a level tile.
 */
export type HipShape = string;

/** The corners each edge runs between, by their place in a shape's name. */
export const HIP_EDGES = [[0, 1], [1, 3], [2, 3], [0, 2]] as const;

/** Every shape a tile of a hipped roof can have, level ones apart. */
export function hipShapes(): HipShape[] {
  const bits = Array.from({ length: 16 }, (_, n) => n.toString(2).padStart(4, '0'));
  const low = (corners: string, i: number) => HIP_EDGES[i]!.every((c) => corners[c] === '0');
  return bits.filter((c) => c !== '1111').flatMap((corners) => bits.filter((edges) => [...edges].every((e, i) => e === '0' || low(corners, i))).map((edges) => `${corners}-${edges}`));
}

/** What a chimney can stand on: a level tile, one straight slope (by the way it faces), or a straight ridge (by the way it runs). */
export const CHIMNEY_SPOTS: Record<HipShape, string> = {
  flat: 'flat', '1100-0000': 'south', '0011-0000': 'north', '1010-0000': 'east', '0101-0000': 'west', '0000-0101': 'ridge-east', '0000-1010': 'ridge-south',
};

/** The shape of each tile of a hipped roof over covered tiles, and how many steps up its lowest corner is. */
export function hipRoof(on: (x: number, y: number) => boolean, steps: number): (tile: PlanTile) => { shape: HipShape; step: number } {
  // How many tiles in from the outline a tile is: 1 beside it, a corner counting as beside.
  const known = new Map<string, number>();
  const depth = (x: number, y: number): number => {
    const key = `${x},${y}`;
    let d = known.get(key);
    if (d === undefined) {
      d = on(x, y) ? 1 : 0;
      while (d && d <= steps && ring(x, y, d).every(([a, b]) => on(a, b))) d++;
      known.set(key, d);
    }
    return d;
  };
  return ([x, y]) => {
    const corner = (cx: number, cy: number) => Math.min(steps, depth(cx - 1, cy - 1), depth(cx, cy - 1), depth(cx - 1, cy), depth(cx, cy));
    const corners = [corner(x, y), corner(x + 1, y), corner(x, y + 1), corner(x + 1, y + 1)];
    const step = Math.min(...corners);
    if (step >= steps) return { shape: 'flat', step };
    const beside = [depth(x, y - 1), depth(x + 1, y), depth(x, y + 1), depth(x - 1, y)];
    const edges = HIP_EDGES.map(([a, b], i) => (corners[a] === step && corners[b] === step && beside[i]! > step ? 1 : 0));
    return { shape: `${corners.map((c) => c - step).join('')}-${edges.join('')}`, step };
  };
}

/** The tiles exactly `r` away from one, counting a diagonal step as one. */
function ring(x: number, y: number, r: number): PlanTile[] {
  const out: PlanTile[] = [];
  for (let n = -r; n < r; n++) out.push([x + n, y - r], [x + r, y + n], [x - n, y + r], [x - r, y - n]);
  return out;
}
