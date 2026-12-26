import type { PlanEdge, PlanTile, StoreyPlan } from './plan.ts';

// What a tile building wears besides its storeys and roofs: towers standing
// from the ground on its corners and walls, and domes on its flat roofs. This
// file knows which tiles they take; plan.ts checks them, layout.ts draws them.

/** A tower, solid all the way up, centred on a corner of the grid. */
export interface PlanTower {
  at: PlanTile;
  /** How many tiles across. */
  size: (typeof TOWER_SIZES)[number];
  /** How many storeys tall, whatever the building beside it is. */
  tall: number;
  top: TowerTop;
  /** Square rather than round. */
  square?: boolean;
}

export const TOWER_SIZES = [2, 4] as const;
export const TOWER_TOPS = ['cone', 'dome', 'flat'] as const;
export type TowerTop = (typeof TOWER_TOPS)[number];
/** Most storeys a tower may rise. */
export const TOWER_TALL = 6;

/** A dome by its north-west tile and how many tiles across it is. */
export type PlanDome = [x: number, y: number, size: number];

/** How many tiles across a dome may be. */
export const DOME_SIZES = { min: 3, max: 6 };

const square = (x: number, y: number, size: number): PlanTile[] => Array.from({ length: size * size }, (_, i): PlanTile => [x + (i % size), y + Math.floor(i / size)]);

/** The tiles a tower stands on. */
export const towerTiles = ({ at, size }: PlanTower): PlanTile[] => square(at[0] - size / 2, at[1] - size / 2, size);

/** The tiles under a dome. */
export const domeTiles = ([x, y, size]: PlanDome): PlanTile[] => square(x, y, size);

/** Whether a corner of the grid lies in a tower or on its wall: a round one is an octagon, short of its square's corners. */
export function inTower({ at, size, square }: PlanTower, x: number, y: number): boolean {
  const [dx, dy] = [Math.abs(x - at[0]), Math.abs(y - at[1])];
  return Math.max(dx, dy) <= size / 2 && (Boolean(square) || dx + dy <= (size / 2) * Math.SQRT2);
}

/** A building's towers that rise through a floor. */
export const towersThrough = (storeys: readonly StoreyPlan[], floor: number): PlanTower[] => (storeys[0]?.towers ?? []).filter((t) => t.tall > floor);

/** Every tile of a floor its towers fill. */
export const towersOn = (storeys: readonly StoreyPlan[], floor: number): PlanTile[] => towersThrough(storeys, floor).flatMap(towerTiles);

const STEP = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] } as const;

/** Whether a tower stands in front of or behind an outside edge on a floor, where no opening can be. */
export function behindTower(storeys: readonly StoreyPlan[], floor: number): (edge: PlanEdge) => boolean {
  const under = new Set(towersOn(storeys, floor).map(String));
  return ([x, y, side]) => under.has(`${x},${y}`) || under.has(`${x + STEP[side][0]},${y + STEP[side][1]}`);
}

/** The fewest storeys a tower can have: one more than the highest that reaches it, so it stands clear of every wall and roof beside it. */
export function towerLeast(storeys: readonly StoreyPlan[], tower: PlanTower): number {
  const under = new Set(towerTiles(tower).map(String));
  return storeys.reduce((n, s, i) => (s.tiles.some((t) => under.has(String(t))) ? i + 2 : n), 1);
}

/** Whether a corner of the grid is on the outline of any storey: some of the tiles round it covered, and some not. */
export const onOutline = (storeys: readonly StoreyPlan[], [x, y]: PlanTile): boolean => storeys.some(({ tiles }) => {
  const count = tiles.filter(([a, b]) => (a === x || a === x - 1) && (b === y || b === y - 1)).length;
  return count > 0 && count < 4;
});

const whole = (t: unknown, length: number): t is number[] => Array.isArray(t) && t.length === length && t.every(Number.isInteger);

/** Whether a storey's towers and domes are ones we know how to build, wherever they stand. */
export function crownsKnown({ towers = [], domes = [] }: StoreyPlan): boolean {
  const tower = (t: PlanTower) => whole(t?.at, 2) && TOWER_SIZES.includes(t.size) && TOWER_TOPS.includes(t.top) && Number.isInteger(t.tall) && t.tall >= 1 && t.tall <= TOWER_TALL && (t.square === undefined || typeof t.square === 'boolean');
  const dome = (d: PlanDome) => whole(d, 3) && d[2] >= DOME_SIZES.min && d[2] <= DOME_SIZES.max;
  return Array.isArray(towers) && towers.every(tower) && Array.isArray(domes) && domes.every(dome);
}

/** What is wrong with where a building's towers stand. */
export function towerProblem(storeys: readonly StoreyPlan[]): string | undefined {
  if (storeys.slice(1).some((s) => s.towers?.length)) return 'A tower stands on the ground.';
  const towers = storeys[0]!.towers ?? [];
  if (!towers.every((t) => onOutline(storeys, t.at))) return 'A tower stands on a corner or a wall of the building.';
  const tiles = towers.flatMap(towerTiles).map(String);
  if (new Set(tiles).size !== tiles.length) return 'Two towers stand in each other\u2019s way.';
  if (towers.some((t) => t.tall < towerLeast(storeys, t))) return 'A tower rises at least a storey above the building beside it.';
  const taken = new Set(tiles);
  if (storeys[0]!.pillars?.some((p) => taken.has(String(p)))) return 'A pillar stands inside a tower.';
  if ((storeys[0]!.doors ?? []).flatMap(([x, y, side]): PlanEdge[] => [[x, y, side], side === 'north' || side === 'south' ? [x + 1, y, side] : [x, y + 1, side]]).some(behindTower(storeys, 0))) return 'A tower stands in the way of the doorway.';
  return storeys.some((s, i) => (s.windows ?? []).some(behindTower(storeys, i))) ? 'A window is behind a tower.' : undefined;
}

/** Whether a dome can stand over a storey: on its flat roof, open to the sky, clear of towers, chimneys and other domes. */
export function domeFits(storeys: readonly StoreyPlan[], i: number, dome: PlanDome): boolean {
  const s = storeys[i];
  if (!s || s.roof === 'hip') return false;
  const [on, above] = [s, storeys[i + 1]].map((p) => new Set((p?.tiles ?? []).map(String))) as [Set<string>, Set<string>];
  const taken = new Set([...(s.chimneys ?? []), ...towersOn(storeys, i), ...(s.domes ?? []).filter((d) => d !== dome).flatMap(domeTiles)].map(String));
  return domeTiles(dome).map(String).every((t) => on.has(t) && !above.has(t) && !taken.has(t));
}

/** What is wrong with where a storey's domes stand. */
export function domeProblem(storeys: readonly StoreyPlan[], i: number): string | undefined {
  return (storeys[i]!.domes ?? []).every((d) => domeFits(storeys, i, d)) ? undefined : 'A dome stands on a flat roof with nothing else on its tiles.';
}
