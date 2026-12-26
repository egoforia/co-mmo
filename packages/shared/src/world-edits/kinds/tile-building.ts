import { BUILDING_STYLES } from '../../buildings.ts';
import { layTileBuilding, takeTileBuilding } from '../../tile-buildings/lay.ts';
import { TILE_BUILDING_LIMITS, boundsOf, coverOf, everyOtherWindow, firstDoor, footprintOf, planProblems, shiftPlans, type PlanTile, type StoreyPlan } from '../../tile-buildings/plan.ts';
import type { TileBuilding } from '../../tile-buildings/standing.ts';
import { Tile, blockedTiles, pieceBox, tileAt, type Landmark, type RegionMap } from '../../world/map.ts';
import type { EditKind, FieldValue } from '../kind.ts';
import { thingById } from '../names.ts';
import { OFF_EDGE, inside, overlaps } from '../tiles.ts';
import type { DraftOf, EditOf } from '../types.ts';

// The Building tool: a building of any shape, drawn tile by tile, a storey at
// a time. Its walls, doorway, windows, floors and stairs follow from the
// tiles. Laid with a `target`, it takes that building's place and keeps its
// name and whatever furniture still stands inside.

type Draft = DraftOf<'tile-building'>;

/** Said when a building of several storeys has nowhere for its stairs. */
const NO_STAIRS = 'There is no room for stairs between its storeys. They need two tiles side by side with a row of floor before and behind, on both storeys.';

/** Looks the building kit builds, which tile buildings can be drawn in. */
const looks = () => Object.values(BUILDING_STYLES).filter((s) => s.kit).map((s) => ({ id: s.id, name: s.name }));

/** The storeys of a stroke of tiles: all the same outline, a doorway in the ground one and windows as chosen. */
export function plansFrom(tiles: PlanTile[], v: Record<string, FieldValue>): StoreyPlan[] {
  const door = tiles.length ? firstDoor(tiles) : undefined;
  return Array.from({ length: Math.max(1, Number(v.storeys) || 1) }, (_, i) => {
    const doors = i || !door ? [] : [door];
    const windows = v.windows === false ? [] : everyOtherWindow(tiles, doors);
    return { tiles: tiles.map(([x, y]): PlanTile => [x, y]), ...(doors.length ? { doors } : {}), ...(windows.length ? { windows } : {}) };
  });
}

/** The building an edit takes the place of, if it names one. */
function replaced(map: RegionMap, edit: Draft): TileBuilding | undefined {
  const named = thingById(map, edit.target);
  return named?.kind === 'tile-building' ? named.thing : undefined;
}

/** Why it cannot stand on this land where it was drawn, whatever its shape, or undefined when it can. */
function groundProblem(map: RegionMap, edit: Draft): string | undefined {
  const tiles = footprintOf(edit.storeys);
  // A tile of room round it, inside the land.
  if (!tiles.every(([x, y]) => inside(map, [x - 1, y - 1]) && inside(map, [x + 1, y + 1]))) return OFF_EDGE;
  const old = replaced(map, edit);
  const others = (map.tileBuildings ?? []).filter((b) => b !== old).map((b) => coverOf(footprintOf(b.storeys)));
  const close = tiles.some(([x, y]) => {
    const room = { x: x - 1, y: y - 1, width: 3, height: 3 };
    if (map.buildings.some((b) => overlaps(room, b))) return true;
    return others.some((covers) => [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => covers(x + dx, y + dy))));
  });
  return close ? 'Another building stands there. Leave a tile of room around it.' : undefined;
}

/** The tiles a piece blocks now, on its floor. */
function blockedBy(map: RegionMap, l: Landmark): { x: number; y: number; floor: number }[] {
  const floor = l.floor ?? 0;
  return blockedTiles(pieceBox(l), l.asset).filter(([x, y]) => tileAt(map, x, y, floor) === Tile.Blocked).map(([x, y]) => ({ x, y, floor }));
}

/** Lays it over a land; false when it does not fit there any more. The land may be part changed then, when its stairs find no room. */
function lay(map: RegionMap, edit: EditOf<'tile-building'>): boolean {
  if (!BUILDING_STYLES[edit.style]?.kit || planProblems(edit.storeys).length || groundProblem(map, edit)) return false;
  const old = replaced(map, edit);
  if (edit.target && !old) return false;
  const covers = edit.storeys.map((s) => coverOf(s.tiles));
  const furniture = map.landmarks.flatMap((l) => blockedBy(map, l)).filter((t) => covers[t.floor]?.(t.x, t.y));
  if (old) takeTileBuilding(map, old, (tiles, floor) => tiles.every(([x, y]) => covers[floor]?.(x, y)));
  const footprint = footprintOf(edit.storeys);
  const near = coverOf(footprint.flatMap(([x, y]) => [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dy): PlanTile => [x + dx, y + dy]))));
  // Set pieces under the new walls and the clearing round them make way; furniture that was inside (or under it) and still is stays.
  const was = old ? coverOf(footprintOf(old.storeys)) : () => false;
  const under = coverOf(footprint);
  const pillar = coverOf(edit.storeys[0]!.pillars ?? []);
  map.landmarks = map.landmarks.filter((l) => {
    if (l.floor) return true;
    const f = pieceBox(l);
    const tiles: PlanTile[] = [];
    for (let y = f.top; y < f.top + f.height; y++) for (let x = f.left; x < f.left + f.width; x++) tiles.push([x, y]);
    return !tiles.some(([x, y]) => near(x, y)) || (tiles.every(([x, y]) => was(x, y) && under(x, y) && !pillar(x, y)) && new Set(tiles.map(([x, y]) => covers[0]!(x, y))).size === 1);
  });
  const kept = new Set(map.landmarks.flatMap((l) => blockedTiles(pieceBox(l), l.asset).map(([x, y]) => `${x},${y},${l.floor ?? 0}`)));
  return layTileBuilding(map, { id: old?.id ?? `${edit.id}:tile-building:0`, style: edit.style, storeys: structuredClone(edit.storeys) }, furniture.filter((t) => kept.has(`${t.x},${t.y},${t.floor}`)));
}

/** The same land, free to change. */
function copyOf(map: RegionMap): RegionMap {
  const { def, ...rest } = map;
  return { ...structuredClone(rest), def };
}

/** A building of any shape, drawn tile by tile. */
export const TILE_BUILDING: EditKind<'tile-building'> = {
  kind: 'tile-building',
  name: 'Building',
  hint: 'Drag over tiles to draw a building of any shape: its walls, doorway and windows follow the outline. Every tile must touch the rest along a side.',
  pointer: 'drag',
  targets: 'thing',
  fields: [
    { key: 'style', label: 'Look', type: 'choice', choices: looks },
    { key: 'shape', label: 'Shape', type: 'choice', choices: () => [{ id: 'rect', name: 'Rectangle' }, { id: 'free', name: 'Where I drag' }] },
    { key: 'storeys', label: 'Storeys', type: 'number', min: 1, max: TILE_BUILDING_LIMITS.storeys, default: 1 },
    { key: 'windows', label: 'Windows', type: 'flag', default: true },
  ],
  shape: '{"kind":"tile-building","style":"<style with a kit look>","storeys":[{"tiles":[[x,y],...],"doors":[[x,y,"south"]],"windows":[[x,y,"east"],...],"pillars":[[x,y],...]}]}',
  make: (use, v) => ({ kind: 'tile-building', style: String(v.style), storeys: plansFrom(use.tiles ?? [use.at], v), ...(use.target ? { target: use.target } : {}) }),
  check(map, edit) {
    if (!BUILDING_STYLES[edit.style]?.kit) return 'Pick a look the building kit can build.';
    const [problem] = planProblems(edit.storeys);
    if (problem) return problem;
    if (edit.target && !replaced(map, edit)) return 'That building is not there any more.';
    const why = groundProblem(map, edit);
    if (why) return why;
    // Tried on a copy: the stairs have to fit between the storeys, clear of what stands there.
    return edit.storeys.length === 1 || lay(copyOf(map), { ...edit, id: 'try', by: '', made: 0 }) ? undefined : NO_STAIRS;
  },
  apply(map, edit) {
    if (edit.storeys.length === 1) return lay(map, edit);
    // Several storeys may find no room for stairs: tried on a copy, so the land is left as it was.
    const tried = copyOf(map);
    return lay(tried, edit) && Boolean(Object.assign(map, tried));
  },
  keep: (d) => ({ kind: 'tile-building', style: d.style, storeys: shiftPlans(d.storeys, 0, 0) }),
  words(e) {
    const tiles = footprintOf(e.storeys);
    const { x, y } = boundsOf(tiles);
    return `${BUILDING_STYLES[e.style]?.name ?? 'A building'} drawn tile by tile, ${tiles.length} tiles, ${e.storeys.length} storey${e.storeys.length === 1 ? '' : 's'}, at ${x}, ${y}`;
  },
};
