import { DOME_SIZES, TOWER_TALL, behindTower, domeFits, domeTiles, onOutline, towerLeast, towerTiles, towersOn, type PlanDome, type PlanTower } from './crowns.ts';
import { chimneyFits } from './layout.ts';
import { coverOf, doorEnd, type PlanTile, type StoreyPlan } from './plan.ts';

// Putting towers and domes on a building and taking them off, and keeping
// what stands on it in step when its shape changes under them.

/** A storey with some of it changed, without the lists it leaves empty. */
export function changed(s: StoreyPlan, by: Partial<StoreyPlan>): StoreyPlan {
  const { tiles, ...rest } = { ...s, ...by };
  return { tiles, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v?.length)) };
}

/** The storeys with each tower as tall as its building needs, without those left beside no wall or in a doorway, and with no window behind one. */
export function withTowers(storeys: StoreyPlan[]): StoreyPlan[] {
  const towers = storeys[0]?.towers;
  if (!towers) return storeys;
  const stands = (t: PlanTower) => onOutline(storeys, t.at) && !(storeys[0]!.doors ?? []).flatMap((d) => [d, doorEnd(d)]).some(behindTower([{ tiles: [], towers: [t] }], 0));
  const left = towers.filter(stands).map((t) => ({ ...t, tall: Math.max(t.tall, towerLeast(storeys, t)) }));
  const next = storeys.map((s, i) => (i ? s : changed(s, { towers: left })));
  return next.map((s, i) => {
    const behind = behindTower(next, i);
    const inside = coverOf(towersOn(next, i));
    return changed(s, { windows: (s.windows ?? []).filter((w) => !behind(w)), pillars: (s.pillars ?? []).filter((p) => !inside(...p)) });
  });
}

/** The storeys without the chimneys and domes a change left with no roof to stand on. */
export const withoutLoose = (storeys: StoreyPlan[]): StoreyPlan[] => storeys.map((s, i) => (s.chimneys || s.domes
  ? changed(s, { chimneys: (s.chimneys ?? []).filter((t) => chimneyFits(storeys, i, t)), domes: (s.domes ?? []).filter((d) => domeFits(storeys, i, d)) })
  : s));

/** How a new tower is made: all of it but where it stands, with how many storeys it rises over the building beside it. */
export type TowerMake = Pick<PlanTower, 'size' | 'top' | 'square'> & { over: number };

/** The corner of the grid a click on a tile puts a tower on: where the building's outline turns, else where it runs straight. */
export function towerSpot(storeys: readonly StoreyPlan[], [x, y]: PlanTile): PlanTile | undefined {
  const corners: PlanTile[] = [[x + 1, y + 1], [x, y + 1], [x + 1, y], [x, y]];
  const turns = ([cx, cy]: PlanTile) => storeys.some(({ tiles }) => tiles.filter(([a, b]) => (a === cx || a === cx - 1) && (b === cy || b === cy - 1)).length % 2 === 1);
  return corners.find(turns) ?? corners.find((c) => onOutline(storeys, c));
}

/** The tower a click on a tile would put up, or undefined away from any wall. */
export function towerAt(storeys: readonly StoreyPlan[], at: PlanTile, { over, size, top, square }: TowerMake): PlanTower | undefined {
  const spot = towerSpot(storeys, at);
  if (!spot) return undefined;
  const tower: PlanTower = { at: spot, size, tall: 1, top, ...(square ? { square } : {}) };
  // What it needs already rises a storey over the building.
  return { ...tower, tall: Math.min(TOWER_TALL, towerLeast(storeys, tower) + over - 1) };
}

/** A tower on the corner or wall nearest a tile; taken away when the click is on one. */
export function toggleTower(storeys: StoreyPlan[], at: PlanTile, make: TowerMake): StoreyPlan[] | string {
  const towers = storeys[0]!.towers ?? [];
  const having = (next: PlanTower[]) => withoutLoose(withTowers(storeys.map((s, i) => (i ? s : changed(s, { towers: next })))));
  const there = towers.find((t) => coverOf(towerTiles(t))(...at));
  if (there) return having(towers.filter((t) => t !== there));
  const tower = towerAt(storeys, at, make);
  if (!tower) return 'A tower stands on a corner or a wall. Click a tile along one.';
  const taken = coverOf(towers.flatMap(towerTiles));
  if (towerTiles(tower).some((t) => taken(...t))) return 'Another tower is in the way. Click farther from it, or make this one slimmer.';
  const next = having([...towers, tower]);
  return (next[0]!.towers ?? []).length > towers.length ? next : 'A tower cannot stand in front of a doorway. Move the doorway first.';
}

/** A dome of a size with its middle on a tile. */
export const domeAt = ([x, y]: PlanTile, size: number): PlanDome => [x - Math.floor((size - 1) / 2), y - Math.floor((size - 1) / 2), size];

/** A dome on the flat roof over a floor; taken away when the click is on one. */
export function toggleDome(storeys: StoreyPlan[], floor: number, at: PlanTile, size: number): StoreyPlan[] | string {
  const s = storeys[floor];
  if (!s || !coverOf(s.tiles)(...at)) return 'There is no storey of a building there on this floor.';
  const domes = s.domes ?? [];
  const there = domes.find((d) => coverOf(domeTiles(d))(...at));
  const having = (next: PlanDome[]) => storeys.map((t, i) => (i === floor ? changed(t, { domes: next }) : t));
  if (there) return having(domes.filter((d) => d !== there));
  if (s.roof === 'hip') return 'A dome stands on a flat roof. Change this one with Roof first.';
  const dome = domeAt(at, Math.min(DOME_SIZES.max, Math.max(DOME_SIZES.min, size)));
  if (!domeFits(storeys, floor, dome)) return `A dome this wide needs ${dome[2]} by ${dome[2]} tiles of open roof, clear of storeys, towers and chimneys.`;
  return having([...domes, dome]);
}
