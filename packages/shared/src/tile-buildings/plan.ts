import { edgeOf, type WallSide } from '../edge-walls.ts';
import { crownsKnown, domeProblem, towerProblem, towerTiles, towersOn, type PlanDome, type PlanTower } from './crowns.ts';

// A building drawn tile by tile, as plain data: which tiles each storey
// covers, and which of its outside edges hold a doorway or a window. This
// file only knows shapes (no land, no pictures), so the editor's checks, the
// layout on a land and the pieces it is drawn from all read one outline.

/** A tile, x east and y south. */
export type PlanTile = [x: number, y: number];

/** One side of a tile of the outline. A doorway takes this tile and the next one along (east, or south). */
export type PlanEdge = [x: number, y: number, side: WallSide];

/**
 * One storey: the tiles it covers, and what stands in its outside edges
 * besides plain wall. The ground one may cover none, when pillars lift the
 * storey above clear of the ground.
 */
export interface StoreyPlan {
  tiles: PlanTile[];
  doors?: PlanEdge[];
  windows?: PlanEdge[];
  /** Tiles of this storey a pillar stands on, holding up the storey above. */
  pillars?: PlanTile[];
  /** What covers the parts with no storey on them: a flat roof with a parapet when left out, or slopes up from every wall. */
  roof?: 'hip';
  /** Tiles of this storey's roof a chimney stands on. */
  chimneys?: PlanTile[];
  /** Domes on this storey's flat roof. */
  domes?: PlanDome[];
  /** The building's towers, kept with its ground storey. */
  towers?: PlanTower[];
}

/** What fills one outside edge; a doorway's two tiles are its start and its end. */
export type EdgeFill = 'wall' | 'window' | 'door-start' | 'door-end';

/** One outside edge of a storey: the tile inside it, its side, and what fills it. */
export interface OutsideEdge {
  x: number;
  y: number;
  side: WallSide;
  fill: EdgeFill;
}

/** Most storeys, and most tiles in one storey, a tile building may have. */
export const TILE_BUILDING_LIMITS = { storeys: 4, tiles: 600 };

/** How far, in tiles, a storey may reach past what holds it up: a storey under it, or a pillar. */
export const OVERHANG_REACH = 2;

/** The step from a tile across each of its sides. */
export const ACROSS: Record<WallSide, readonly [number, number]> = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] };

const SIDES = Object.keys(ACROSS) as WallSide[];
const key = (x: number, y: number) => `${x},${y}`;

/** The tiles of a storey, to ask whether one is covered. */
export function coverOf(tiles: readonly PlanTile[]): (x: number, y: number) => boolean {
  const set = new Set(tiles.map(([x, y]) => key(x, y)));
  return (x, y) => set.has(key(x, y));
}

/** Every tile of the ground a building stands on or over: its storeys', its pillars' and its towers'. */
export function footprintOf(storeys: readonly StoreyPlan[]): PlanTile[] {
  const all = new Map(storeys.flatMap((s) => [...s.tiles, ...(s.pillars ?? []), ...(s.towers ?? []).flatMap(towerTiles)]).map((t) => [key(t[0], t[1]), t]));
  return [...all.values()];
}

/** The rectangle round some tiles. */
export function boundsOf(tiles: readonly PlanTile[]): { x: number; y: number; width: number; height: number } {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of tiles) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/** The second tile of a doorway that starts at `edge`: the next one east, or south. */
export function doorEnd([x, y, side]: PlanEdge): PlanEdge {
  return side === 'north' || side === 'south' ? [x + 1, y, side] : [x, y + 1, side];
}

const edgeKey = (x: number, y: number, side: WallSide) => {
  const e = edgeOf(x, y, side);
  return `${e.along}${e.x},${e.y}`;
};

/** Every outside edge of a storey with what fills it: round the outline, and round each courtyard. */
export function outsideEdges(plan: StoreyPlan): OutsideEdge[] {
  const covered = coverOf(plan.tiles);
  const fills = new Map<string, EdgeFill>();
  for (const [x, y, side] of plan.windows ?? []) fills.set(edgeKey(x, y, side), 'window');
  for (const door of plan.doors ?? []) {
    fills.set(edgeKey(...door), 'door-start');
    fills.set(edgeKey(...doorEnd(door)), 'door-end');
  }
  const out: OutsideEdge[] = [];
  for (const [x, y] of plan.tiles) {
    for (const side of SIDES) {
      const [dx, dy] = ACROSS[side];
      if (!covered(x + dx, y + dy)) out.push({ x, y, side, fill: fills.get(edgeKey(x, y, side)) ?? 'wall' });
    }
  }
  return out;
}

/** The straight runs of outside wall, each a list of neighbouring tiles from west to east or north to south. */
export function wallRuns(tiles: readonly PlanTile[]): { side: WallSide; tiles: PlanTile[] }[] {
  const covered = coverOf(tiles);
  const onSide = (x: number, y: number, side: WallSide) => covered(x, y) && !covered(x + ACROSS[side][0], y + ACROSS[side][1]);
  const runs: { side: WallSide; tiles: PlanTile[] }[] = [];
  for (const side of SIDES) {
    const [sx, sy] = side === 'north' || side === 'south' ? [1, 0] : [0, 1];
    for (const [x, y] of tiles) {
      // Only from a run's first tile.
      if (!onSide(x, y, side) || onSide(x - sx, y - sy, side)) continue;
      const run: PlanTile[] = [];
      for (let n = 0; onSide(x + n * sx, y + n * sy, side); n++) run.push([x + n * sx, y + n * sy]);
      runs.push({ side, tiles: run });
    }
  }
  return runs;
}

/** The empty tiles beside and round an outline that a walker outside can reach: every one but its courtyards. */
function outsideOf(tiles: readonly PlanTile[]): (x: number, y: number) => boolean {
  const covered = coverOf(tiles);
  const b = boundsOf(tiles);
  const seen = new Set<string>();
  const queue: PlanTile[] = [[b.x - 1, b.y - 1]];
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [x, y] = next;
    if (x < b.x - 1 || y < b.y - 1 || x > b.x + b.width || y > b.y + b.height || covered(x, y) || seen.has(key(x, y))) continue;
    seen.add(key(x, y));
    for (const side of SIDES) queue.push([x + ACROSS[side][0], y + ACROSS[side][1]]);
  }
  return (x, y) => seen.has(key(x, y));
}

/** True when a ground storey has a doorway from outside, not only from a courtyard. */
export function hasWayIn(ground: StoreyPlan): boolean {
  const open = outsideOf(ground.tiles);
  return (ground.doors ?? []).some(([x, y, side]) => open(x + ACROSS[side][0], y + ACROSS[side][1]));
}

/** A storey's name in the checks. */
const storeyName = (i: number) => (i ? `Storey ${i + 1}` : 'The ground storey');

/** What is wrong with one storey's tiles, whatever is above or below it. */
function outlineProblem(plan: StoreyPlan, name: string): string | undefined {
  const { tiles } = plan;
  if (!Array.isArray(tiles) || !tiles.length) return `${name} has no tiles yet.`;
  if (tiles.length > TILE_BUILDING_LIMITS.tiles) return `${name} is too big: ${TILE_BUILDING_LIMITS.tiles} tiles at most.`;
  if (!tiles.every((t) => Array.isArray(t) && t.length === 2 && t.every(Number.isInteger))) return `${name} has a tile the editor did not understand.`;
  const covered = coverOf(tiles);
  if (new Set(tiles.map(([x, y]) => key(x, y))).size !== tiles.length) return `${name} has the same tile twice.`;
  const reached = new Set<string>();
  const queue: PlanTile[] = [tiles[0]!];
  for (let next = queue.pop(); next; next = queue.pop()) {
    const [x, y] = next;
    if (!covered(x, y) || reached.has(key(x, y))) continue;
    reached.add(key(x, y));
    for (const side of SIDES) queue.push([x + ACROSS[side][0], y + ACROSS[side][1]]);
  }
  if (reached.size !== tiles.length) return `${name} must be one piece: every tile joined to the rest along a side.`;
  // Two tiles meeting only at a corner would need four walls meeting at one point.
  const pinched = tiles.some(([x, y]) => ([[1, 1], [-1, 1]] as const).some(([dx, dy]) => covered(x + dx, y + dy) && !covered(x + dx, y) && !covered(x, y + dy)));
  return pinched ? `${name} has two tiles that meet only at a corner. Fill one beside them.` : undefined;
}

/** What is wrong with one storey's doorways and windows. */
function openingProblem(plan: StoreyPlan, i: number, name: string): string | undefined {
  const edges = [...(plan.doors ?? []), ...(plan.windows ?? [])];
  if (!edges.every((e) => Array.isArray(e) && e.length === 3 && Number.isInteger(e[0]) && Number.isInteger(e[1]) && Object.hasOwn(ACROSS, e[2]))) return `${name} has a doorway or window the editor did not understand.`;
  if (i && plan.doors?.length) return 'Doorways go in the ground storey only.';
  const covered = coverOf(plan.tiles);
  const outside = ([x, y, side]: PlanEdge) => covered(x, y) && !covered(x + ACROSS[side][0], y + ACROSS[side][1]);
  const taken = new Set<string>();
  for (const [what, list] of [['doorway', (plan.doors ?? []).flatMap((d) => [d, doorEnd(d)])], ['window', plan.windows ?? []]] as const) {
    for (const e of list) {
      if (!outside(e)) return what === 'doorway' ? 'A doorway needs two tiles of straight outside wall.' : `${name} has a window that is not in an outside wall.`;
      if (taken.has(edgeKey(...e))) return `Two openings share one wall at (${e[0]}, ${e[1]}).`;
      taken.add(edgeKey(...e));
    }
  }
  return undefined;
}

/** What is wrong with what holds one storey up: the pillars and towers beside the storey below it, and how far it hangs over. */
function supportProblem(storeys: readonly StoreyPlan[], i: number, name: string): string | undefined {
  const [below, plan] = [storeys[i - 1]!, storeys[i]!];
  const pillars = below.pillars ?? [];
  const under = coverOf(below.tiles);
  const held = coverOf([...below.tiles, ...pillars, ...towersOn(storeys, i - 1)]);
  const reach = Array.from({ length: OVERHANG_REACH * 2 + 1 }, (_, n) => n - OVERHANG_REACH);
  if (!plan.tiles.every(([x, y]) => reach.some((dx) => reach.some((dy) => held(x + dx, y + dy))))) return `${name} hangs over too far. Put pillars under it, ${OVERHANG_REACH} tiles from any part at most.`;
  return i === 1 || pillars.every(([x, y]) => under(x, y)) ? undefined : `A pillar under ${name.toLowerCase()} stands on nothing. It needs a tile of the storey below.`;
}

/** What is wrong with a storey's roof; whether each chimney finds a slope to stand on is asked of layout.ts (chimneyFits). */
function roofProblem(plan: StoreyPlan, name: string): string | undefined {
  if (plan.roof !== undefined && plan.roof !== 'hip') return `${name} has a roof the editor did not understand.`;
  const chimneys = plan.chimneys ?? [];
  return Array.isArray(chimneys) && chimneys.every((t) => Array.isArray(t) && t.length === 2 && t.every(Number.isInteger)) ? undefined : `${name} has a chimney the editor did not understand.`;
}

/** What is wrong with a storey's pillars: each needs a tile of the storey above on it, and none stands in a doorway. */
function pillarProblem(storeys: readonly StoreyPlan[], i: number): string | undefined {
  const pillars = storeys[i]!.pillars ?? [];
  if (!Array.isArray(pillars) || !pillars.every((t) => Array.isArray(t) && t.length === 2 && t.every(Number.isInteger))) return 'There is a pillar the editor did not understand.';
  const above = coverOf(storeys[i + 1]?.tiles ?? []);
  if (!pillars.every(([x, y]) => above(x, y))) return 'A pillar has nothing above it to hold up.';
  const doorway = coverOf((storeys[i]!.doors ?? []).flatMap((d) => [d, doorEnd(d)]).flatMap(([x, y, side]): PlanTile[] => [[x, y], [x + ACROSS[side][0], y + ACROSS[side][1]]]));
  return pillars.some(([x, y]) => doorway(x, y)) ? 'A pillar stands in the way of the doorway.' : undefined;
}

/**
 * What is wrong with a tile building's shape, in plain words, whatever land
 * it stands on; empty when it holds together.
 */
export function planProblems(storeys: StoreyPlan[]): string[] {
  if (!Array.isArray(storeys) || !storeys.length || storeys.length > TILE_BUILDING_LIMITS.storeys) return [`A building has 1 to ${TILE_BUILDING_LIMITS.storeys} storeys.`];
  if (!storeys.every((s) => !s || crownsKnown(s))) return ['It has a tower or a dome the editor did not understand.'];
  const problems: string[] = [];
  for (const [i, plan] of storeys.entries()) {
    const name = storeyName(i);
    // On pillars alone, the ground storey has no rooms of its own.
    const lifted = !i && storeys.length > 1 && Array.isArray(plan?.tiles) && !plan.tiles.length && Boolean(plan.pillars?.length);
    const shape = lifted ? undefined : outlineProblem(plan, name);
    const why = shape ?? openingProblem(plan, i, name) ?? roofProblem(plan, name);
    if (why) problems.push(why);
    // The checks below read this storey and the one under it, so both must be sound.
    if (shape) return problems;
    if (i) {
      const held = pillarProblem(storeys, i - 1) ?? supportProblem(storeys, i, name);
      if (held) problems.push(held);
    }
  }
  if (storeys.at(-1)!.pillars?.length) problems.push('A pillar has nothing above it to hold up.');
  if (problems.length) return problems;
  // What towers and domes stand on is sound by now.
  const crowned = [towerProblem(storeys), ...storeys.map((_, i) => domeProblem(storeys, i))].find((p) => p);
  if (crowned) return [crowned];
  const ground = storeys[0]!;
  // Lifted on pillars, its way in is the stairs that stand under it.
  if (!ground.tiles.length) return [];
  return hasWayIn(ground) ? [] : [ground.doors?.length ? 'Its only doorway opens on a courtyard. Give it one from outside.' : 'It has no doorway yet.'];
}

/** A doorway for an outline that has none chosen: in the middle of its longest outside wall facing south, else east, else any. */
export function firstDoor(tiles: readonly PlanTile[]): PlanEdge | undefined {
  const open = outsideOf(tiles);
  const runs = wallRuns(tiles).filter((r) => r.tiles.length >= 2 && r.tiles.every(([x, y]) => open(x + ACROSS[r.side][0], y + ACROSS[r.side][1])));
  for (const side of ['south', 'east', 'north', 'west'] as const) {
    const best = runs.filter((r) => r.side === side).sort((a, b) => b.tiles.length - a.tiles.length)[0];
    if (best) return [...best.tiles[Math.floor((best.tiles.length - 2) / 2)]!, side];
  }
  return undefined;
}

/** Windows along each outside wall, two tiles of wall between them, in the middle of every stretch between its corners and doorways. */
export function spacedWindows(tiles: readonly PlanTile[], doors: readonly PlanEdge[] = []): PlanEdge[] {
  const doorway = new Set(doors.flatMap((d) => [edgeKey(...d), edgeKey(...doorEnd(d))]));
  return wallRuns(tiles).flatMap(({ side, tiles: run }) => {
    const out: PlanEdge[] = [];
    for (let from = 0; from < run.length; ) {
      let to = from;
      while (to < run.length && !doorway.has(edgeKey(...run[to]!, side))) to++;
      const count = Math.floor((to - from) / 3);
      const first = from + Math.floor((to - from - (3 * count - 2)) / 2);
      for (let n = 0; n < count; n++) out.push([...run[first + 3 * n]!, side]);
      from = to + 1;
    }
    return out;
  });
}

/** Storeys moved so many tiles east and south. */
export function shiftPlans(storeys: readonly StoreyPlan[], dx: number, dy: number): StoreyPlan[] {
  const edge = ([x, y, side]: PlanEdge): PlanEdge => [x + dx, y + dy, side];
  return storeys.map((s) => ({
    tiles: s.tiles.map(([x, y]): PlanTile => [x + dx, y + dy]),
    ...(s.doors?.length ? { doors: s.doors.map(edge) } : {}),
    ...(s.windows?.length ? { windows: s.windows.map(edge) } : {}),
    ...(s.pillars?.length ? { pillars: s.pillars.map(([x, y]): PlanTile => [x + dx, y + dy]) } : {}),
    ...(s.roof === 'hip' ? { roof: s.roof } : {}),
    ...(s.chimneys?.length ? { chimneys: s.chimneys.map(([x, y]): PlanTile => [x + dx, y + dy]) } : {}),
    ...(s.domes?.length ? { domes: s.domes.map(([x, y, size]): PlanDome => [x + dx, y + dy, size]) } : {}),
    ...(s.towers?.length ? { towers: s.towers.map(({ at, size, tall, top, square }): PlanTower => ({ at: [at[0] + dx, at[1] + dy], size, tall, top, ...(square ? { square } : {}) })) } : {}),
  }));
}
