import type { WallSide } from '../edge-walls.ts';
import { chimneyFits } from './layout.ts';
import { ACROSS, OVERHANG_REACH, coverOf, doorEnd, firstDoor, footprintOf, hasWayIn, outsideEdges, spacedWindows, wallRuns, type PlanEdge, type PlanTile, type StoreyPlan } from './plan.ts';

// Changing a tile building's shape a stroke at a time: tiles more or fewer on
// a storey, a pillar, a doorway, windows. Each returns the building's new
// storeys, or why not in the editor's words. What a stroke does not say
// follows: doorways and windows whose wall is gone go too, new walls get
// windows, and a part that would hang over too far gets pillars. Whether the
// result holds together is asked of planProblems (plan.ts) as for any other.

const sameEdge = (a: PlanEdge) => (b: PlanEdge) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
const sameTile = (a: PlanTile) => (b: PlanTile) => a[0] === b[0] && a[1] === b[1];
const sameEdges = (a: PlanEdge[], b: PlanEdge[]) => a.length === b.length && a.every((e) => b.some(sameEdge(e)));

/** A storey with some of it changed, without the lists it leaves empty. */
function changed(s: StoreyPlan, by: Partial<StoreyPlan>): StoreyPlan {
  const { tiles, ...rest } = { ...s, ...by };
  return { tiles, ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v?.length)) };
}

/** The windows of a redrawn storey: spaced afresh when they were never touched, else those left, with windows in walls that are new. */
function windowsFor(was: StoreyPlan | undefined, tiles: PlanTile[], doors: PlanEdge[], more: boolean): PlanEdge[] {
  const spaced = more ? spacedWindows(tiles, doors) : [];
  if (!was || (more && sameEdges(was.windows ?? [], spacedWindows(was.tiles, was.doors)))) return spaced;
  const plain = outsideEdges({ tiles, doors }).filter((e) => e.fill === 'wall').map((e): PlanEdge => [e.x, e.y, e.side]);
  const kept = (was.windows ?? []).filter((w) => plain.some(sameEdge(w)));
  const before = outsideEdges(was).map((e): PlanEdge => [e.x, e.y, e.side]);
  const inNewWall = wallRuns(tiles).flatMap(({ side, tiles: run }) => {
    const edges = run.map(([x, y]): PlanEdge => [x, y, side]);
    return edges.some((e) => kept.some(sameEdge(e))) || edges.every((e) => before.some(sameEdge(e))) ? [] : spaced.filter((w) => edges.some(sameEdge(w)));
  });
  return [...kept, ...inNewWall];
}

/** The tiles a doorway needs clear of pillars: both of its own, and the two outside them. */
function doorwayTiles(doors: readonly PlanEdge[] = []): PlanTile[] {
  return doors.flatMap((d) => [d, doorEnd(d)]).flatMap(([x, y, side]): PlanTile[] => [[x, y], [x + ACROSS[side][0], y + ACROSS[side][1]]]);
}

/** The spot that would hold up most loose tiles, the one nearest their middle when several would; undefined when none holds any. Only loose tiles count as spots, which keeps pillars off the walls. */
function steadiest(spots: PlanTile[], loose: PlanTile[], near: (a: PlanTile) => (b: PlanTile) => boolean): PlanTile | undefined {
  let best: { t: PlanTile; holds: number; far: number } | undefined;
  for (const t of spots.filter((s) => loose.some(sameTile(s)))) {
    const held = loose.filter(near(t));
    const far = held.reduce((n, l) => n + Math.abs(l[0] - t[0]) + Math.abs(l[1] - t[1]), 0);
    if (!best || held.length > best.holds || (held.length === best.holds && far < best.far)) best = { t, holds: held.length, far };
  }
  return best?.t;
}

/** Pillars that hold the storey above clear of the ground where it reaches too far: at its corners first, then wherever one holds up most. */
function morePillars(ground: StoreyPlan, above: StoreyPlan): PlanTile[] {
  const pillars = [...(ground.pillars ?? [])];
  const taken = coverOf([...ground.tiles, ...doorwayTiles(ground.doors)]);
  const spots = above.tiles.filter(([x, y]) => !taken(x, y));
  const near = (a: PlanTile) => (b: PlanTile) => Math.abs(a[0] - b[0]) <= OVERHANG_REACH && Math.abs(a[1] - b[1]) <= OVERHANG_REACH;
  let loose = above.tiles.filter((t) => ![...ground.tiles, ...pillars].some(near(t)));
  const covered = coverOf(above.tiles);
  const corner = ([x, y]: PlanTile) => covered(x - 1, y) !== covered(x + 1, y) && covered(x, y - 1) !== covered(x, y + 1);
  const stand = (t: PlanTile) => {
    pillars.push(t);
    loose = loose.filter((l) => !near(t)(l));
  };
  for (const t of spots) if (corner(t) && loose.some(sameTile(t))) stand(t);
  // Then along the outline, in a row with those, and inside it only for what is still loose.
  const edge = ([x, y]: PlanTile) => Object.values(ACROSS).some(([dx, dy]) => !covered(x + dx, y + dy));
  for (const row of [spots.filter(edge), spots]) {
    for (let best = steadiest(row, loose, near); best; best = steadiest(row, loose, near)) stand(best);
  }
  return pillars;
}

/** The storeys with pillars that hold nothing up taken away, and new ones where the first floor hangs over the ground too far. */
function propped(storeys: StoreyPlan[]): StoreyPlan[] {
  return storeys.map((s, i) => {
    const above = storeys[i + 1];
    const holds = coverOf(above?.tiles ?? []);
    const doorway = coverOf(doorwayTiles(s.doors));
    const standsOn = i ? coverOf(s.tiles) : () => true;
    const left = (s.pillars ?? []).filter(([x, y]) => holds(x, y) && standsOn(x, y) && !doorway(x, y));
    const plan = changed(s, { pillars: left });
    return above && !i ? changed(plan, { pillars: morePillars(plan, above) }) : plan;
  });
}

/** The storeys without the chimneys a change left with no roof to stand on. */
const withoutLooseChimneys = (storeys: StoreyPlan[]) => storeys.map((s, i) => (s.chimneys ? changed(s, { chimneys: s.chimneys.filter((t) => chimneyFits(storeys, i, t)) }) : s));

/** The storeys with the roof of some of them (all when `floor` is left out) hipped, or flat with a parapet. */
export function withRoof(storeys: StoreyPlan[], roof: StoreyPlan['roof'], floor?: number): StoreyPlan[] {
  return withoutLooseChimneys(storeys.map((s, i) => (floor === undefined || i === floor ? changed(s, { roof }) : s)));
}

/** The roof over a floor changed from flat to hipped, or back. */
export function toggleRoof(storeys: StoreyPlan[], floor: number, at: PlanTile): StoreyPlan[] | string {
  const s = storeys[floor];
  if (!s || !coverOf(s.tiles)(...at)) return 'There is no storey of a building there on this floor.';
  if (s.tiles.every((t) => coverOf(storeys[floor + 1]?.tiles ?? [])(...t))) return 'Another storey covers all of this one. Go up to the floor whose roof you want to change.';
  return withRoof(storeys, s.roof === 'hip' ? undefined : 'hip', floor);
}

/** A chimney on the roof over a floor; taken away when one stands there. */
export function toggleChimney(storeys: StoreyPlan[], floor: number, at: PlanTile): StoreyPlan[] | string {
  const chimneys = storeys[floor]?.chimneys ?? [];
  const there = chimneys.some(sameTile(at));
  if (!there && !chimneyFits(storeys, floor, at)) return 'A chimney stands on a flat roof, on one slope or on a straight ridge, with no storey above it. Try a tile beside this one.';
  const next = there ? chimneys.filter((c) => !sameTile(at)(c)) : [...chimneys, at];
  return storeys.map((s, i) => (i === floor ? changed(s, { chimneys: next }) : s));
}

/** A building with one storey's outline drawn again; `windows` puts windows in its new walls. A storey left with no tiles goes, when it is the top one. */
function redrawn(storeys: StoreyPlan[], floor: number, tiles: PlanTile[], windows: boolean): StoreyPlan[] {
  const was = storeys[floor];
  const covered = coverOf(tiles);
  const solid = outsideEdges({ tiles });
  const outside = (e: PlanEdge) => solid.some((o) => sameEdge(e)([o.x, o.y, o.side]));
  const doors = floor ? [] : (was?.doors ?? []).filter((d) => outside(d) && outside(doorEnd(d)));
  if (!floor && tiles.length && !hasWayIn({ tiles, doors })) {
    const door = firstDoor(tiles);
    if (door) doors.push(door);
  }
  const wasCovered = coverOf(was?.tiles ?? []);
  // A pillar that stood outside goes when a room takes its place.
  const pillars = (was?.pillars ?? []).filter(([x, y]) => !covered(x, y) || wasCovered(x, y));
  const next = [...storeys];
  if (tiles.length || floor < storeys.length - 1) next[floor] = changed(was ?? { tiles, roof: storeys.at(-1)!.roof }, { tiles, doors, windows: tiles.length ? windowsFor(was?.tiles.length ? was : undefined, tiles, doors, windows) : [], pillars });
  else next.length = floor;
  return withoutLooseChimneys(propped(next));
}

/** More tiles on a storey, or a new storey on top when `floor` is the one above the last. */
export function addTiles(storeys: StoreyPlan[], floor: number, tiles: PlanTile[], windows = true): StoreyPlan[] | string {
  if (floor < 0) return 'Buildings drawn tile by tile go up from the ground, not below it.';
  if (floor > storeys.length) return `This building has ${storeys.length} storey${storeys.length === 1 ? '' : 's'} so far. Go down to the floor just above it to draw the next one.`;
  const now = storeys[floor]?.tiles ?? [];
  const covered = coverOf(now);
  const more = tiles.filter(([x, y]) => !covered(x, y));
  return more.length ? redrawn(storeys, floor, [...now, ...more], windows) : 'Those tiles are part of it already.';
}

/** Fewer tiles on a storey; its last tile takes the storey with it. */
export function cutTiles(storeys: StoreyPlan[], floor: number, tiles: PlanTile[], windows = true): StoreyPlan[] | string {
  const now = storeys[floor]?.tiles ?? [];
  const gone = coverOf(tiles);
  const left = now.filter(([x, y]) => !gone(x, y));
  if (left.length === now.length) return 'There is nothing of a building there on this floor.';
  if (!left.length && storeys.length === 1) return 'That would leave nothing of it. Use Select to take the whole building away.';
  return redrawn(storeys, floor, left, windows);
}

/** A pillar on a tile of a floor, holding up the storey above it; taken away when one stands there. */
export function togglePillar(storeys: StoreyPlan[], floor: number, at: PlanTile): StoreyPlan[] | string {
  const s = storeys[floor];
  if (!s || !coverOf(storeys[floor + 1]?.tiles ?? [])(...at)) return 'A pillar holds up the storey above it. Click under a part of the building.';
  const pillars = s.pillars ?? [];
  const next = pillars.some(sameTile(at)) ? pillars.filter((p) => !sameTile(at)(p)) : [...pillars, at];
  return storeys.map((t, i) => (i === floor ? changed(t, { pillars: next }) : t));
}

/** The outside edge of a tile an opening goes in: on the side asked for when that is an outside one, else the one that faces the camera most. */
export function openingEdge(plan: StoreyPlan | undefined, [x, y]: PlanTile, side: WallSide): PlanEdge | undefined {
  const sides = plan ? outsideEdges({ tiles: plan.tiles }).filter((e) => e.x === x && e.y === y).map((e) => e.side) : [];
  const chosen = [side, 'south', 'east', 'north', 'west'].find((s) => sides.includes(s as WallSide));
  return chosen ? [x, y, chosen as WallSide] : undefined;
}

/** The doorway a click on an outside edge makes: from this tile, or the one before it at the end of a wall. */
export function doorwayAt(plan: StoreyPlan, [x, y, side]: PlanEdge): PlanEdge | undefined {
  const edges = outsideEdges(plan);
  const free = (e: PlanEdge) => edges.some((o) => sameEdge(e)([o.x, o.y, o.side]) && (o.fill === 'wall' || o.fill === 'window'));
  const before: PlanEdge = side === 'north' || side === 'south' ? [x - 1, y, side] : [x, y - 1, side];
  return ([[x, y, side], before] as PlanEdge[]).find((d) => free(d) && free(doorEnd(d)));
}

/** A doorway in the ground storey's outside wall; taken away when the click is on one. */
export function toggleDoor(storeys: StoreyPlan[], floor: number, at: PlanTile, side: WallSide): StoreyPlan[] | string {
  if (floor) return 'Doorways go in the ground storey only.';
  const s = storeys[0]!;
  const edge = openingEdge(s, at, side);
  if (!edge) return 'A doorway goes in an outside wall. Click a tile along one.';
  const doors = s.doors ?? [];
  const there = doors.find((d) => sameEdge(edge)(d) || sameEdge(edge)(doorEnd(d)));
  const having = (next: PlanEdge[], windows = s.windows ?? []) => storeys.map((t, i) => (i ? t : changed(t, { doors: next, windows })));
  if (there) {
    const left = doors.filter((d) => d !== there);
    return hasWayIn({ tiles: s.tiles, doors: left }) ? having(left) : 'That is its only way in. Make another doorway first.';
  }
  const door = doorwayAt(s, edge);
  if (!door) return 'A doorway needs two tiles of straight outside wall.';
  return having([...doors, door], (s.windows ?? []).filter((w) => !sameEdge(w)(door) && !sameEdge(w)(doorEnd(door))));
}

/** Windows in the outside walls of the tiles of a stroke; taken away when it starts on one. */
export function toggleWindows(storeys: StoreyPlan[], floor: number, tiles: PlanTile[], side: WallSide): StoreyPlan[] | string {
  const s = storeys[floor];
  const edges = tiles.map((t) => openingEdge(s, t, side)).filter((e) => !!e);
  if (!s || !edges.length) return 'A window goes in an outside wall. Click a tile along one.';
  const windows = s.windows ?? [];
  const off = windows.some(sameEdge(edges[0]!));
  const plain = outsideEdges(s).filter((e) => e.fill === 'wall');
  const next = off
    ? windows.filter((w) => !edges.some(sameEdge(w)))
    : [...windows, ...edges.filter((e) => plain.some((o) => sameEdge(e)([o.x, o.y, o.side])))];
  if (next.length === windows.length) return 'There is a doorway there already.';
  return storeys.map((t, i) => (i === floor ? changed(t, { windows: next }) : t));
}

/** A building with so many storeys: more of its top one, or its top ones taken off. One on pillars keeps at least the storey they hold up. */
export function withStoreys(storeys: StoreyPlan[], count: number): StoreyPlan[] {
  const n = Math.max(storeys[0]!.tiles.length ? 1 : 2, count);
  const top = storeys.at(-1)!;
  // The new ones are the top one again, with its doorways' walls closed.
  const above = changed(top, { doors: [], pillars: [], windows: spacedWindows(top.tiles) });
  return withoutLooseChimneys(propped(Array.from({ length: n }, (_, i) => storeys[i] ?? above)));
}

/** A building lifted on pillars: open ground under the storeys given. */
export function liftedPlans(storeys: StoreyPlan[]): StoreyPlan[] {
  return propped([{ tiles: [] }, ...storeys.map((s) => changed(s, { doors: [], windows: s.windows?.length ? spacedWindows(s.tiles) : [] }))]);
}

/** How many of a stroke's tiles are on a building, and how many only beside it, to tell which building a stroke is for. */
export function strokeOn(storeys: readonly StoreyPlan[], tiles: readonly PlanTile[]): number {
  const on = coverOf(footprintOf(storeys));
  const beside = ([x, y]: PlanTile) => Object.values(ACROSS).some(([dx, dy]) => on(x + dx, y + dy));
  return tiles.reduce((n, t) => n + (on(...t) ? 5 : beside(t) ? 1 : 0), 0);
}
