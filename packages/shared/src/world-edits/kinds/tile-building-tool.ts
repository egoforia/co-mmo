import { BUILDING_STYLES } from '../../buildings.ts';
import { WALL_SIDES, type WallSide } from '../../edge-walls.ts';
import { addTiles, cutTiles, doorwayAt, liftedPlans, openingEdge, strokeOn, toggleChimney, toggleDoor, togglePillar, toggleRoof, toggleWindows, withRoof, withStoreys } from '../../tile-buildings/change.ts';
import { domeAt, toggleDome, toggleTower, towerAt, type TowerMake } from '../../tile-buildings/crown-change.ts';
import { DOME_SIZES, TOWER_TOPS, type TowerTop } from '../../tile-buildings/crowns.ts';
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
  tower: { name: 'Tower', how: 'Click a corner or a wall of a building to stand a tower there. It goes up from the ground and is solid. Click a tower to take it away.' },
  dome: { name: 'Dome', how: 'Click where the middle goes on the flat roof over the floor shown. Click a dome to take it away.' },
  chimney: { name: 'Chimney', how: 'Click a tile to stand a chimney on the roof over the floor shown. Click a chimney to take it away.' },
};
type Part = keyof typeof PARTS;

/** The parts a click puts in, however far the pointer slid. */
const CLICKED: Part[] = ['pillar', 'door', 'roof', 'tower', 'dome', 'chimney'];

const partOf = (v: Values): Part => (Object.hasOwn(PARTS, String(v.part)) ? (v.part as Part) : 'building');
const sideOf = (v: Values): WallSide => (WALL_SIDES.includes(v.side as WallSide) ? (v.side as WallSide) : 'south');
const during = (...parts: Part[]) => (v: Values) => parts.includes(partOf(v));

/** Looks the building kit builds, which tile buildings can be drawn in. */
const looks = () => Object.values(BUILDING_STYLES).filter((s) => s.kit).map((s) => ({ id: s.id, name: s.name }));

const LOOK: EditField = { key: 'style', label: 'Look', type: 'choice', choices: looks };
const STOREYS: EditField = { key: 'storeys', label: 'Storeys', type: 'number', min: 1, max: TILE_BUILDING_LIMITS.storeys, default: 1 };

const ROOF: EditField = { key: 'roof', label: 'Roof', type: 'choice', choices: () => [{ id: 'flat', name: 'Flat' }, { id: 'hip', name: 'Sloping' }] };
const roofOf = (v: Values): StoreyPlan['roof'] => (v.roof === 'hip' ? 'hip' : undefined);

const TOP_NAMES: Record<TowerTop, string> = { cone: 'Pointed roof', dome: 'Dome', flat: 'Battlements' };

/** The tower the settings ask for. */
const towerMake = (v: Values): TowerMake => ({
  size: v.wide === 'wide' ? 4 : 2,
  top: TOWER_TOPS.find((t) => t === v.top) ?? 'cone',
  over: Math.max(1, Number(v.over) || 1),
  ...(v.plan === 'square' ? { square: true } : {}),
});
const domeSize = (v: Values) => Number(v.across) || DOME_SIZES.min;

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
  { key: 'plan', label: 'Tower shape', type: 'choice', choices: () => [{ id: 'round', name: 'Round' }, { id: 'square', name: 'Square' }], when: during('tower') },
  { key: 'wide', label: 'Tower width', type: 'choice', choices: () => [{ id: 'slim', name: 'Slim, 2 tiles' }, { id: 'wide', name: 'Wide, 4 tiles' }], when: during('tower') },
  { key: 'top', label: 'Tower top', type: 'choice', choices: () => TOWER_TOPS.map((id) => ({ id, name: TOP_NAMES[id] })), when: during('tower') },
  { key: 'over', label: 'Storeys above the building', type: 'number', min: 1, max: 3, default: 1, when: during('tower') },
  { key: 'across', label: 'Tiles across', type: 'number', ...DOME_SIZES, default: 4, when: during('dome') },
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
    case 'tower': return toggleTower(b.storeys, start, towerMake(v));
    case 'dome': return toggleDome(b.storeys, use.level, start, domeSize(v));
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
  if (part === 'tower' || part === 'dome') {
    const b = buildingFor(map, [start]);
    const tower = b && part === 'tower' ? towerAt(b.storeys, start, towerMake(v)) : undefined;
    const [x, y, size] = part === 'dome' ? domeAt(start, domeSize(v)) : tower ? [tower.at[0] - tower.size / 2, tower.at[1] - tower.size / 2, tower.size] : [...start, 1];
    return [{ x, y, w: size, h: size }];
  }
  if (!use.tiles) return boxes();
  const draft = readTool(map, use, v);
  const drawn = typeof draft === 'string' ? undefined : draft.storeys[part === 'building' && v.lifted ? 1 : use.level];
  const pillars = typeof draft === 'string' ? [] : (draft.storeys[0]!.pillars ?? []).map(([x, y]): Outline => ({ x: x + 0.2, y: y + 0.2, w: 0.6, h: 0.6 }));
  return [...boxes(part === 'cut' ? 'warn' : 'held'), ...pillars, ...(drawn ? wallsOf(drawn) : [])];
}
