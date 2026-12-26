import { domeTiles, inTower, towerTiles, towersThrough, type PlanTower } from './crowns.ts';
import type { StandingPiece } from './layout.ts';
import { TILE_PIECE_STOREY, domePiece, towerPiece } from './pieces.ts';
import { coverOf, type PlanEdge, type PlanTile, type StoreyPlan } from './plan.ts';

// Where a building's towers and domes stand among its other pieces. Each
// fills a square of tiles and sorts by that square's middle: what lies beyond
// two of its sides is then always behind it, and what lies past the other two
// always in front. What is inside the square is left out, or sorts with it.

const middle = ({ at }: PlanTower) => at[0] + at[1];

/** True when a storey opened up would be hidden by a tower standing whole: one of its walls there faces the camera, or its room runs all round. */
function hidesRoom(tiles: readonly PlanTile[], [x, y]: PlanTile): boolean {
  const on = coverOf(tiles);
  const [nw, ne, sw, se] = [on(x - 1, y - 1), on(x, y - 1), on(x - 1, y), on(x, y)];
  return !(se || ne || sw || nw) || nw || (ne && !se) || (sw && !se);
}

/** The towers of a storey opened up that stand to their full height, against its far walls. */
export const fullTowers = (storeys: readonly StoreyPlan[], i: number): PlanTower[] => towersThrough(storeys, i).filter((t) => !hidesRoom(storeys[i]!.tiles, t.at));

/** Whether an edge, or a corner of the grid, is inside one of these towers. */
export const cornerInside = (towers: readonly PlanTower[]) => (x: number, y: number): boolean => towers.some((t) => inTower(t, x, y));
export const edgeInside = (towers: readonly PlanTower[]) => ([x, y, side]: PlanEdge): boolean => {
  const [from, to]: [PlanTile, PlanTile] = side === 'north' || side === 'south'
    ? [[x, y + (side === 'south' ? 1 : 0)], [x + 1, y + (side === 'south' ? 1 : 0)]]
    : [[x + (side === 'east' ? 1 : 0), y], [x + (side === 'east' ? 1 : 0), y + 1]];
  return towers.some((t) => inTower(t, ...from) && inTower(t, ...to));
};

/** Where a roof tile under a tower or a dome sorts: with it, to be drawn just before it. */
export function crownNear(storeys: readonly StoreyPlan[], i: number): (x: number, y: number) => number | undefined {
  const near = new Map<string, number>();
  for (const t of towersThrough(storeys, i)) for (const tile of towerTiles(t)) near.set(String(tile), middle(t));
  for (const d of storeys[i]!.domes ?? []) for (const tile of domeTiles(d)) near.set(String(tile), d[0] + d[1] + d[2]);
  return (x, y) => near.get(`${x},${y}`);
}

/** The storey of each tower a floor shows from outside, and its footing on the ground. */
export function towerWalls(storeys: readonly StoreyPlan[], i: number): StandingPiece[] {
  return towersThrough(storeys, i).flatMap((t) => (['tower', ...(i ? [] : ['tower-foot' as const])] as const).map((part) => ({ piece: towerPiece(part, t), x: t.at[0], y: t.at[1], near: middle(t) })));
}

/** What stands over a storey's roof: the ends of towers no taller than it, all that rises above the top storey, and domes. */
export function towerTops(storeys: readonly StoreyPlan[], i: number): StandingPiece[] {
  const last = i === storeys.length - 1;
  const tops = towersThrough(storeys, i).filter((t) => last || t.tall === i + 1).flatMap((t) => {
    const above = t.tall - i - 1;
    const at = (part: 'tower' | 'tower-top', up: number): StandingPiece => ({ piece: towerPiece(part, t), x: t.at[0], y: t.at[1], near: middle(t), ...(up ? { lift: up * TILE_PIECE_STOREY } : {}) });
    return [...Array.from({ length: above }, (_, n) => at('tower', n + 1)), at('tower-top', above)];
  });
  return [...tops, ...(storeys[i]!.domes ?? []).map(([x, y, size]): StandingPiece => ({ piece: domePiece(size), x, y, near: x + y + size }))];
}

/** The towers of a storey opened up: whole against its far walls, else cut low. */
export function towersCut(storeys: readonly StoreyPlan[], i: number): StandingPiece[] {
  const whole = fullTowers(storeys, i);
  return towersThrough(storeys, i).flatMap((t) => (['tower', ...(i ? [] : ['tower-foot' as const])] as const).map((part): StandingPiece => ({
    piece: towerPiece(part === 'tower' && !whole.includes(t) ? 'tower-cut' : part, t), x: t.at[0], y: t.at[1], near: middle(t),
  })));
}
