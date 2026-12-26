import { monsterHomeAt } from './home-at.ts';
import { BUILDING_STYLES, furnitureArt } from '../buildings.ts';
import { shopOf } from '../kit.ts';
import { NPC_GREETINGS } from '../rpg.ts';
import { routineOf } from '../routines.ts';
import { SPOTS } from '../gathering.ts';
import { floorName, stairwayAt, type Heading, type Stairway } from '../floors.ts';
import { rampLook, rampWords } from '../floors/ramps.ts';
import { setPiece } from '../sea-cave-kit.ts';
import { WALL_HEIGHTS, wallOn, type EdgeWall, type WallSide } from '../edge-walls.ts';
import { boundsOf, footprintOf, shiftPlans } from '../tile-buildings/plan.ts';
import { tileBuildingAt } from '../tile-buildings/standing.ts';
import { isKitHouse, wallLookAt, wallTileOwner } from '../wall-looks.ts';
import { Tile, storeyAt, type Landmark, type RegionMap } from '../world/map.ts';
import type { Outline } from './kind.ts';
import { sideOutline } from './kinds/wall.ts';
import { buildingAt, footprint, landmarkAt, tileOn } from './tiles.ts';
import type { TilePoint, WorldEditDraft } from './types.ts';

// The editor's Select tool: what stands on a tile of a floor, picked as one
// thing (a building, a storey, a flight of stairs, a piece, a spot, a person,
// a monster's home or a bookmark), and the edits that take it away, copy it
// or move it elsewhere. Edits made from a pick name the thing when it has a
// name, so they find it again whatever the tile.

/** What can be picked. */
export type PickKind = 'building' | 'tile-building' | 'storey' | 'stairway' | 'landmark' | 'spot' | 'monster' | 'person' | 'bookmark' | 'light' | 'wall';

/** How near a side of a tile the pointer must be, in tiles, to pick the wall standing on it. */
export const WALL_PICK_REACH = 0.2;

/** A thing picked on a land: what it is, its name there, and its box on the floor. */
export interface Picked {
  kind: PickKind;
  /** Its name on the land (names.ts), for things that have one. */
  id?: string;
  /** What to call it in the editor. */
  name: string;
  /** Its floor, and the box of tiles it covers there; `box.x, box.y` is where a copy's corner goes. */
  level: number;
  box: Outline;
  /** A few more words about it (size, look, floors joined). */
  details: string[];
  /** A monster's home: the kind of monster living there, whose size and loot God's View sets. */
  creature?: string;
  /** A Wall-tool wall: the wall, kept as the north or west side of the tile at the box's corner. */
  wall?: { side: WallSide; style: string; height: EdgeWall['height']; run: number } | { tile: true; style: string };
}

/**
 * The thing standing on a tile of a floor, the smallest and nearest first;
 * undefined on bare ground. `within` is where in the tile the pointer is (0
 * to 1 each way): near a side with a wall on it, that wall is picked.
 */
export function pickAt(map: RegionMap, at: TilePoint, level: number, within?: [number, number]): Picked | undefined {
  const [x, y] = at;
  const wall = within ? wallPick(map, at, level, within) : undefined;
  if (wall) return wall;
  const tile = (bx: number, by: number, w = 1, h = 1): Outline => ({ x: bx, y: by, w, h });
  const mark = map.bookmarks?.find((b) => b.floor === level && Math.floor(b.x) === x && Math.floor(b.y) === y);
  if (mark) return { kind: 'bookmark', name: `Bookmark “${mark.name}”`, level, box: tile(x, y), details: mark.note ? [mark.note] : [] };
  const light = map.lights?.find((l) => l.floor === level && Math.floor(l.x) === x && Math.floor(l.y) === y);
  if (light) return { kind: 'light', name: 'A light', level, box: tile(x, y), details: [`Reaches ${light.light.radius} tiles`, light.light.flicker ? 'Flickers like a flame' : 'Shines steadily'] };
  const spot = !level ? map.spots.find((s) => s.x === x && s.y === y) : undefined;
  if (spot) return { kind: 'spot', name: SPOTS[spot.kind]?.name ?? 'A gathering spot', level, box: tile(x, y), details: [] };
  const person = map.npcs.find((n) => (n.floor ?? 0) === level && Math.floor(n.x) === x && Math.floor(n.y) === y);
  if (person) return { kind: 'person', id: person.id, name: person.name, level, box: tile(x, y), details: ['Where they start the day.'] };
  const monster = monsterHomeAt(map, x, y, level);
  if (monster) {
    const spawn = monster.spawn ? map.creatures.filter((c) => c.spawn === monster.spawn).length : 1;
    const ways = [monster.level ? `Level ${monster.level}` : '', monster.behavior ? `ways: ${monster.behavior}` : '', monster.active ? `about: ${monster.active}` : '', monster.route ? `a patrol path of ${monster.route.length} corners` : ''].filter(Boolean);
    return { kind: 'monster', creature: monster.kind, name: `${monster.name}’s home`, level, box: tile(x, y), details: ['It comes back here after it falls.', ...(spawn > 1 ? [`One of a spawn of ${spawn}: taking it away takes them all.`] : []), ...(ways.length ? [ways.join(', ')] : [])] };
  }
  const piece = landmarkAt(map, at, level);
  if (piece) {
    const f = footprint(piece);
    return { kind: 'landmark', ...(piece.id ? { id: piece.id } : {}), name: pieceName(piece), level, box: tile(f.left, f.top, f.width, f.height), details: [`${f.width} × ${f.height} tiles`] };
  }
  const way = stairwayOver(map, x, y, level);
  if (way) {
    return { kind: 'stairway', ...(way.id ? { id: way.id } : {}), name: way.kind === 'ramp' ? rampWords(way) : way.kind === 'ladder' ? 'A ladder' : 'Stairs', level, box: tile(way.x, way.y, way.width, way.height), details: [`From ${floorName(way.lower)} up to ${floorName(way.upper)}`, `Climbing ${climbing(way)}`] };
  }
  const walled = wallTileOwner(map, x, y, level);
  if (walled && !isKitHouse(map, walled)) {
    const look = wallLookAt(walled, x, y);
    const own = look !== walled.style;
    return { kind: 'wall', name: `${BUILDING_STYLES[look]?.name ?? look} wall tile`, level, box: tile(x, y), details: [own ? `Its own look; the rest of its walls are ${BUILDING_STYLES[walled.style]?.name ?? walled.style}` : 'The same look as the rest of its walls'], wall: { tile: true, style: look } };
  }
  // Any storey of a tile building is the building: its storeys change with it.
  const drawn = tileBuildingAt(map, x, y, level);
  if (drawn) {
    const under = footprintOf(drawn.storeys);
    const b = boundsOf(under);
    const n = drawn.storeys.length;
    return { kind: 'tile-building', id: drawn.id, name: BUILDING_STYLES[drawn.style]?.name ?? drawn.style, level, box: tile(b.x, b.y, b.width, b.height), details: [`Drawn tile by tile: ${under.length} tiles, ${n} storey${n === 1 ? '' : 's'}`] };
  }
  const storey = level ? storeyAt(map, x, y, level) : undefined;
  if (storey) {
    const look = BUILDING_STYLES[storey.style]?.name ?? storey.style;
    return { kind: 'storey', ...(storey.id ? { id: storey.id } : {}), name: storey.open ? 'A terrace' : 'A storey', level, box: tile(storey.x, storey.y, storey.width, storey.height), details: [`${storey.width} × ${storey.height} tiles on ${floorName(level)}`, look] };
  }
  const building = !level ? buildingAt(map, at) : undefined;
  if (building) {
    const look = BUILDING_STYLES[building.style]?.name ?? building.style;
    const kitWall = walled && isKitHouse(map, walled) ? ['This is a kit house: its walls change together. Change them in Look and size.'] : [];
    return { kind: 'building', ...(building.id ? { id: building.id } : {}), name: look, level, box: tile(building.x, building.y, building.width, building.height), details: [`${building.width} × ${building.height} tiles, walls included`, ...kitWall] };
  }
  return undefined;
}

/** The Wall-tool wall on the side of a tile nearest the pointer, when the pointer is near enough to it. */
function wallPick(map: RegionMap, [x, y]: TilePoint, level: number, [fx, fy]: [number, number]): Picked | undefined {
  if (!map.edgeWalls?.length) return undefined;
  const sides: [WallSide, number][] = [['north', fy], ['south', 1 - fy], ['west', fx], ['east', 1 - fx]];
  sides.sort((a, b) => a[1] - b[1]);
  for (const [side, d] of sides) {
    if (d >= WALL_PICK_REACH) break;
    const w = wallOn(map, x, y, side, level);
    // A tile building's own wall is picked as the building.
    if (w && !w.building) return wallPicked(map, w, level);
  }
  return undefined;
}

/** A wall as picked: kept as the north side (along 'h') or west side (along 'v') of the tile at its edge's corner. */
export function wallPicked(map: RegionMap, w: EdgeWall, level: number): Picked {
  const side: WallSide = w.along === 'h' ? 'north' : 'west';
  const look = BUILDING_STYLES[w.style]?.name ?? w.style;
  const run = (map.edgeWalls ?? []).filter((o) => o.id === w.id).length;
  const facing = w.along === 'h' ? 'running east to west' : 'running north to south';
  return {
    kind: 'wall',
    name: `${look} wall`,
    level,
    box: sideOutline([w.x, w.y], side),
    details: [`${WALL_HEIGHTS[w.height]}, ${facing}`, run > 1 ? `Stood with ${run - 1} more in one go` : 'Stood on its own'],
    wall: { side, style: w.style, height: w.height, run },
  };
}

/** What a set piece or piece of furniture is called. */
function pieceName(l: Landmark): string {
  const piece = setPiece(l.asset);
  if (piece) return piece.name;
  for (const style of Object.values(BUILDING_STYLES)) {
    for (const [key, f] of Object.entries(style.furniture)) if (furnitureArt(style.id, key) === l.asset) return `${style.name}: ${f.name}`;
  }
  return 'A piece';
}

/** The stairs on a tile of a floor, or the ramp whose body stands there (its body is not a way on, so stairwayAt passes it by). */
function stairwayOver(map: RegionMap, x: number, y: number, level: number): Stairway | undefined {
  return stairwayAt(map, x + 0.5, y + 0.5, level) ?? map.stairways.find((s) => s.kind === 'ramp' && s.lower === level && x >= s.x && y >= s.y && x < s.x + s.width && y < s.y + s.height);
}

/** Which way a flight is climbed, from where its top landing lies. */
function climbing(s: Stairway): Heading {
  if (s.top.y < s.y) return 'north';
  if (s.top.y >= s.y + s.height) return 'south';
  return s.top.x < s.x ? 'west' : 'east';
}

/**
 * The home of a live monster, from its id: the server names a land's own
 * monsters `<land>-<kind>-<n>`, n being its home's place in the land's list.
 * Undefined for monsters wished or brought in some other way.
 */
export function monsterHome(map: RegionMap, region: string, id: string): { at: TilePoint; level: number } | undefined {
  const n = Number(id.slice(id.lastIndexOf('-') + 1));
  const home = Number.isInteger(n) ? map.creatures[n] : undefined;
  if (!home || id !== `${region}-${home.kind}-${n}`) return undefined;
  return { at: [Math.floor(home.x), Math.floor(home.y)], level: home.floor ?? 0 };
}

/** The edit that takes a picked thing away. */
export function removeDraft(p: Picked): WorldEditDraft {
  if (p.wall && 'side' in p.wall) return { kind: 'wall', side: p.wall.side, tiles: [[p.box.x, p.box.y]], style: p.wall.style, height: p.wall.height, down: true, ...(p.level ? { level: p.level } : {}) };
  return { kind: 'remove', at: [p.box.x, p.box.y], level: p.level, ...(p.id ? { target: p.id } : {}) };
}

/**
 * The edit that lays a copy of a picked thing with its box's corner at `to`,
 * or undefined when it cannot be copied. Read from the land
 * as it stands, so a copy of a generated house is a house of its size and look.
 */
export function copyDraft(map: RegionMap, p: Picked, to: TilePoint): WorldEditDraft | undefined {
  const [dx, dy] = [to[0] - p.box.x, to[1] - p.box.y];
  const [x, y] = [p.box.x, p.box.y];
  switch (p.kind) {
    case 'building': {
      const b = buildingAt(map, [x, y]);
      return b && { kind: 'house', at: [b.x + dx, b.y + dy], floor: [b.width - 2, b.height - 2], style: b.style };
    }
    case 'tile-building': {
      const b = map.tileBuildings?.find((t) => t.id === p.id);
      return b && { kind: 'tile-building', style: b.style, storeys: shiftPlans(b.storeys, dx, dy) };
    }
    case 'storey': {
      const s = storeyAt(map, x, y, p.level);
      return s && { kind: 'storey', at: [s.x + dx, s.y + dy], size: [s.width, s.height], storey: s.floor, style: s.style, ...(s.open ? { open: true } : {}) };
    }
    case 'stairway': {
      const s = stairwayOver(map, x, y, p.level);
      return s && { kind: 'stairs', at: [s.x + dx, s.y + dy], size: [s.width, s.height], from: s.lower, climbs: climbing(s), ...(s.kind !== 'stairs' ? { way: s.kind } : {}), ...(s.kind === 'ramp' && rampLook(s) ? { look: rampLook(s) } : {}) };
    }
    case 'landmark': {
      const l = landmarkAt(map, [x, y], p.level);
      if (!l) return undefined;
      const level = p.level ? { level: p.level } : {};
      if (setPiece(l.asset)) return { kind: 'piece', piece: l.asset, at: [x + dx, y + dy + l.footprint.height - 1], ...(l.angle ? { angle: l.angle } : {}), ...level };
      // It was walked through when the tiles under it are not blocked.
      const walkable = tileOn(map, [x, y], p.level) !== Tile.Blocked;
      return { kind: 'furniture', asset: l.asset, at: [l.x + dx, l.y + dy], footprint: [l.footprint.width, l.footprint.height], ...(walkable ? { walkable: true } : {}), ...level };
    }
    case 'spot': {
      const s = map.spots.find((g) => g.x === x && g.y === y);
      return s && { kind: 'spot', spot: s.kind, at: to };
    }
    case 'monster': {
      const c = monsterHomeAt(map, x, y, p.level);
      // Its level, ways and hours come too; a patrol path stays where it was drawn.
      return c && { kind: 'spawn', creature: c.kind, at: to, count: 1, ...(p.level ? { level: p.level } : {}), ...(c.level ? { monsterLevel: c.level } : {}), ...(c.behavior && c.behavior !== 'patrol' ? { behavior: c.behavior } : {}), ...(c.active ? { active: c.active } : {}), ...(c.loot?.[0] ? { loot: c.loot[0].item, lootChance: Math.round(c.loot[0].chance * 100) } : {}) };
    }
    case 'person': {
      // Someone new, the same in every way but their name on the land.
      const n = map.npcs.find((m) => m.id === p.id);
      return n && { kind: 'person', at: to, name: n.name, look: n.asset, ...(n.greeting ?? NPC_GREETINGS[n.id] ? { greeting: n.greeting ?? NPC_GREETINGS[n.id] } : {}), ...(shopOf(n) ? { shop: structuredClone(shopOf(n)!) } : {}), routine: routineOf(n.id, n.routine), ...(p.level ? { level: p.level } : {}) };
    }
    case 'light': {
      const l = map.lights?.find((m) => m.floor === p.level && Math.floor(m.x) === x && Math.floor(m.y) === y);
      return l && { kind: 'light', at: to, color: l.light.color, radius: l.light.radius, ...(l.light.flicker ? { flicker: true } : {}), ...(p.level ? { level: p.level } : {}) };
    }
    case 'wall':
      // The same wall on the same side of the tile clicked.
      return p.wall && 'side' in p.wall ? { kind: 'wall', side: p.wall.side, tiles: [to], style: p.wall.style, height: p.wall.height, ...(p.level ? { level: p.level } : {}) } : undefined;
    case 'bookmark': {
      const b = map.bookmarks?.find((m) => m.floor === p.level && Math.floor(m.x) === x && Math.floor(m.y) === y);
      // Names are one to a land: a copy takes the next free number.
      const taken = new Set(map.bookmarks?.map((m) => m.name));
      let n = 2;
      while (taken.has(`${b?.name} ${n}`)) n++;
      return b && { kind: 'bookmark', at: [b.x + dx, b.y + dy], name: `${b.name} ${n}`.slice(-40), ...(b.note ? { note: b.note } : {}), level: p.level };
    }
    default:
      return undefined;
  }
}

/**
 * The edits that move a picked thing so its box's corner lands on `to`: a set
 * piece or piece of furniture moves itself, and so does a person (keeping who
 * they are, on the floor shown); anything else is taken away and laid again
 * there, both in one step.
 */
export function moveDrafts(map: RegionMap, p: Picked, to: TilePoint, level = p.level): WorldEditDraft[] | undefined {
  if (p.kind === 'landmark') return [{ kind: 'move', from: [p.box.x, p.box.y], to, level: p.level, ...(p.id ? { target: p.id } : {}) }];
  if (p.kind === 'person') return p.id ? [{ kind: 'person', at: to, target: p.id, ...(level ? { level } : {}) }] : undefined;
  const copy = copyDraft(map, p, to);
  return copy && [removeDraft(p), copy];
}
