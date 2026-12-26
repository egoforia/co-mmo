import { BUILDING_STYLES } from '../../buildings.ts';
import { WALL_SIDES, type WallSide } from '../../edge-walls.ts';
import { addTiles, cutTiles, doorwayAt, liftedPlans, openingEdge, strokeOn, toggleChimney, toggleDoor, togglePillar, toggleRoof, toggleWindows, withRoof, withStoreys } from '../../tile-buildings/change.ts';
import { TILE_BUILDING_LIMITS, doorEnd, firstDoor, outsideEdges, spacedWindows, type PlanTile, type StoreyPlan } from '../../tile-buildings/plan.ts';
import type { TileBuilding } from '../../tile-buildings/standing.ts';
import type { RegionMap } from '../../world/map.ts';
import type { EditField, FieldValue, Outline, ToolUse } from '../kind.ts';
import { thingById } from '../names.ts';
import type { DraftOf } from '../types.ts';
import { SIDE_NAMES, sideOutline } from './wall.ts';

// What the Building tool draws: a new building, or a change to the one the
// stroke is on, a part at a time (tile-buildings/change.ts). Each stroke
// becomes the whole building again (kinds/tile-building.ts), so one undo
// takes back one stroke and the building in the world is always a sound one.

type Draft = DraftOf<'tile-building'>;
type Values = Record<string, FieldValue>;
type Use = ToolUse & { level: number };

/** What a stroke draws, and how, in the editor's words. */
const PARTS = {
  building: { name: 'A new building', how: 'Drag over tiles. Its walls, doorway, windows and stairs follow the outline.' },
  add: { name: 'More of a storey', how: 'Start on or beside a building and drag over the tiles to add, on the floor shown. On the floor just above it, this draws its next storey. A part that reaches out over the ground too far gets pillars.' },
  cut: { name: 'Take tiles away', how: 'Drag over the tiles to take off the floor shown. In the middle of a building, this makes a courtyard.' },
  pillar: { name: 'Pillar', how: 'Click a tile of the floor shown under a part of the building to stand a pillar there. Click a pillar to take it away.' },
  door: { name: 'Doorway', how: 'Click a tile along an outside wall. A doorway takes two tiles. At a corner, R picks the side. Click a doorway to take it away.' },
  window: { name: 'Windows', how: 'Click or drag along an outside wall. At a corner, R picks the side. Start on a window to take windows away.' },
  roof: { name: 'Roof', how: 'Click a building to change the roof over the floor shown: from flat with a parapet to slopes, or back.' },
  chimney: { name: 'Chimney', how: 'Click a tile to stand a chimney on the roof over the floor shown. Click a chimney to take it away.' },
};
type Part = keyof typeof PARTS;

/** The parts a click puts in, however far the pointer slid. */
const CLICKED: Part[] = ['pillar', 'door', 'roof', 'chimney'];

const partOf = (v: Values): Part => (Object.hasOwn(PARTS, String(v.part)) ? (v.part as Part) : 'building');
const sideOf = (v: Values): WallSide => (WALL_SIDES.includes(v.side as WallSide) ? (v.side as WallSide) : 'south');
const during = (...parts: Part[]) => (v: Values) => parts.includes(partOf(v));

/** Looks the building kit builds, which tile buildings can be drawn in. */
const looks = () => Object.values(BUILDING_STYLES).filter((s) => s.kit).map((s) => ({ id: s.id, name: s.name }));

const LOOK: EditField = { key: 'style', label: 'Look', type: 'choice', choices: looks };
const STOREYS: EditField = { key: 'storeys', label: 'Storeys', type: 'number', min: 1, max: TILE_BUILDING_LIMITS.storeys, default: 1 };

const ROOF: EditField = { key: 'roof', label: 'Roof', type: 'choice', choices: () => [{ id: 'flat', name: 'Flat' }, { id: 'hip', name: 'Sloping' }] };
const roofOf = (v: Values): StoreyPlan['roof'] => (v.roof === 'hip' ? 'hip' : undefined);

/** A building's roof as the setting shows it: its top one's. */
export const roofSetting = (storeys: readonly StoreyPlan[]): string => storeys.at(-1)!.roof ?? 'flat';

/** The tool's settings. */
export const TOOL_FIELDS: EditField[] = [
  { key: 'part', label: 'Draw', type: 'choice', choices: () => Object.entries(PARTS).map(([id, { name }]) => ({ id, name })) },
  { ...LOOK, when: during('building') },
  { key: 'shape', label: 'Shape', type: 'choice', choices: () => [{ id: 'rect', name: 'Rectangle' }, { id: 'free', name: 'Where I drag' }], when: during('building', 'add', 'cut') },
  { ...STOREYS, when: during('building') },
  { ...ROOF, when: during('building') },
  { key: 'windows', label: 'Windows', type: 'flag', default: true, when: during('building', 'add', 'cut') },
  { key: 'lifted', label: 'Lift it on pillars', type: 'flag', default: false, when: during('building') },
  { key: 'side', label: 'Side at a corner', type: 'choice', turns: true, choices: () => (['south', 'east', 'north', 'west'] as const).map((id) => ({ id, name: SIDE_NAMES[id] })), when: during('door', 'window') },
];

/** The settings of the whole building, from the Select tool's card. */
export const WHOLE_FIELDS: EditField[] = [LOOK, STOREYS, ROOF];

/** How to draw the part chosen. */
export const toolNotes = (v: Values) => [{ ok: true, text: PARTS[partOf(v)].how }];

/** The storeys of a new building from a stroke of tiles: all the same outline, a doorway in the ground one and windows as chosen, or on pillars. */
export function plansFrom(tiles: PlanTile[], v: Values): StoreyPlan[] {
  const door = tiles.length && !v.lifted ? firstDoor(tiles) : undefined;
  const storeys = Array.from({ length: Math.max(1, Number(v.storeys) || 1) }, (_, i) => {
    const doors = i || !door ? [] : [door];
    const windows = v.windows === false ? [] : spacedWindows(tiles, doors);
    return { tiles: tiles.map(([x, y]): PlanTile => [x, y]), ...(doors.length ? { doors } : {}), ...(windows.length ? { windows } : {}), ...(roofOf(v) ? { roof: roofOf(v) } : {}) };
  });
  return v.lifted && tiles.length ? liftedPlans(storeys) : storeys;
}

/** The building a stroke is for: the one most of it is on, or beside. */
function buildingFor(map: RegionMap, tiles: PlanTile[]): TileBuilding | undefined {
  let best: { b: TileBuilding; on: number } | undefined;
  for (const b of map.tileBuildings ?? []) {
    const on = strokeOn(b.storeys, tiles);
    if (on > (best?.on ?? 0)) best = { b, on };
  }
  return best?.b;
}

/** The tiles a use of the tool is on, and where it started: pillars and doorways go there, however far the pointer slid. */
function strokeOf(use: Use): { tiles: PlanTile[]; start: PlanTile } {
  return { tiles: use.tiles?.length ? use.tiles : [use.at], start: use.from ?? use.at };
}

/** A building's storeys after a stroke of a part, or why not. */
function changed(b: TileBuilding, use: Use, v: Values): StoreyPlan[] | string {
  const { tiles, start } = strokeOf(use);
  switch (partOf(v)) {
    case 'add': return addTiles(b.storeys, use.level, tiles, v.windows !== false);
    case 'cut': return cutTiles(b.storeys, use.level, tiles, v.windows !== false);
    case 'pillar': return togglePillar(b.storeys, use.level, start);
    case 'door': return toggleDoor(b.storeys, use.level, start, sideOf(v));
    case 'window': return toggleWindows(b.storeys, use.level, tiles, sideOf(v));
    case 'roof': return toggleRoof(b.storeys, use.level, start);
    case 'chimney': return toggleChimney(b.storeys, use.level, start);
    case 'building': return b.storeys;
  }
}

/** The edit a use of the tool makes on this land: a new building, or the one there changed; or why not, in words. */
export function readTool(map: RegionMap, use: Use, v: Values): Draft | string {
  if (use.target) {
    const named = thingById(map, use.target);
    if (named?.kind !== 'tile-building') return 'That building is not there any more.';
    const { storeys } = named.thing;
    const tall = Number(v.storeys) === storeys.length ? storeys : withStoreys(storeys, Number(v.storeys));
    return { kind: 'tile-building', target: use.target, style: String(v.style), storeys: v.roof === roofSetting(storeys) ? tall : withRoof(tall, roofOf(v)) };
  }
  const { tiles, start } = strokeOf(use);
  if (partOf(v) === 'building') return use.level ? 'A new building stands on the ground. Go to the ground floor to draw it.' : { kind: 'tile-building', style: String(v.style), storeys: plansFrom(tiles, v) };
  const b = buildingFor(map, CLICKED.includes(partOf(v)) ? [start] : tiles);
  if (!b) return 'Start on or beside a building drawn with this tool.';
  const storeys = changed(b, use, v);
  return typeof storeys === 'string' ? storeys : { kind: 'tile-building', target: b.id, style: b.style, storeys };
}

/** A storey's walls as thin lines along its outline, its doorways left open. */
function wallsOf(plan: StoreyPlan): Outline[] {
  return outsideEdges(plan).filter((e) => e.fill === 'wall' || e.fill === 'window').map((e) => sideOutline([e.x, e.y], e.side, e.fill === 'window' ? 'held' : undefined));
}

/** What to outline: the edge or tile an opening or pillar goes on, or the outline the building would have once the stroke is laid. */
export function toolOutline(map: RegionMap, use: Use, v: Values): Outline[] {
  const { tiles, start } = strokeOf(use);
  const part = partOf(v);
  const boxes = (tone?: Outline['tone']) => tiles.map(([x, y]): Outline => ({ x, y, w: 1, h: 1, ...(tone ? { tone } : {}) }));
  if (part === 'pillar' || part === 'chimney') return [{ x: start[0], y: start[1], w: 1, h: 1 }];
  if (part === 'door' || part === 'window') {
    const plan = buildingFor(map, part === 'door' ? [start] : tiles)?.storeys[use.level];
    const edges = (part === 'door' ? [start] : tiles).map((t) => openingEdge(plan, t, sideOf(v))).filter((e) => !!e);
    const doorway = part === 'door' && plan && edges[0] ? doorwayAt(plan, edges[0]) : undefined;
    const shown = doorway ? [doorway, doorEnd(doorway)] : edges;
    return shown.length ? shown.map(([x, y, side]) => sideOutline([x, y], side)) : boxes();
  }
  if (part === 'roof') {
    const plan = buildingFor(map, [start])?.storeys[use.level];
    return plan?.tiles.length ? wallsOf({ tiles: plan.tiles }) : boxes();
  }
  if (!use.tiles) return boxes();
  const draft = readTool(map, use, v);
  const drawn = typeof draft === 'string' ? undefined : draft.storeys[part === 'building' && v.lifted ? 1 : use.level];
  const pillars = typeof draft === 'string' ? [] : (draft.storeys[0]!.pillars ?? []).map(([x, y]): Outline => ({ x: x + 0.2, y: y + 0.2, w: 0.6, h: 0.6 }));
  return [...boxes(part === 'cut' ? 'warn' : 'held'), ...pillars, ...(drawn ? wallsOf(drawn) : [])];
}
