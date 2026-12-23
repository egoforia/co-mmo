import type { BiomeId } from './biomes.ts';
import { modsOff } from './mods.ts';
import { layPlaces } from './places.ts';
import { layCamps } from './world/camps.ts';
import { homeLandLayout } from './home-lands.ts';
import { applyEdits, nameThings, type WorldEdit } from './world-edits.ts';
import ARCH_TESTBED_EDITS from './testbed/arch-testbed.edits.json';
import { layOutSpots } from './gathering.ts';
import { REGION_SIZE, SIDES, SIDE_STEP, Tile, block, road, set, type RegionMap, type Side } from './world/map.ts';
import { openUp, settle } from './world/glades.ts';
import { desertLayout, shoreLayout, wildLayout, woodsLayout, type Layout, type WildLand } from './world/layouts.ts';
import { sanctumLayout } from './world/sanctum.ts';

export * from './world/map.ts';
export type { WildLand } from './world/layouts.ts';
export * from './world/layout-kit.ts';

export interface RegionDef {
  id: string;
  name: string;
  biome: BiomeId;
  seed: number;
  /** Which region lies beyond each edge; edges without one are closed. */
  exits: Partial<Record<Side, string>>;
  /** Its square on the world grid: the Sanctum is (0, 0), east is +x, south is +y. */
  at: { x: number; y: number };
  /** A region wished into being: how wild it is and what lives there. */
  wild?: WildLand;
  /** Changes the Owner and Stewards made in the world editor, laid over the land in order (world-edits.ts). */
  edits?: WorldEdit[];
  /** 'blank': flat open ground and nothing else, for a land built in the editor (workshop lands); the biome's own layout when missing. */
  layout?: 'blank';
  /** Where players arrive on a blank land; its middle when missing. */
  spawn?: { x: number; y: number };
  /** The edits a land ships with, laid before the world editor's (the Architectural Testbed's are a JSON file). */
  base?: WorldEdit[];
  /** A workshop land: built in the editor, off the world grid (no roads join it), reached by teleport. */
  workshop?: boolean;
}


/**
 * The world the game ships with: the Sanctum in the middle, a launch biome on
 * three sides, Frostpeak to the north and Mushroom Hollow beyond the Woods
 * (home-lands.ts).
 */
export const WORLD_REGIONS: RegionDef[] = [
  { id: 'sanctum', name: 'the Sanctum', biome: 'sanctum', seed: 1337, at: { x: 0, y: 0 }, exits: { north: 'frostpeak', west: 'woods', east: 'shore', south: 'desert' } },
  { id: 'woods', name: 'Whispering Woods', biome: 'whispering-woods', seed: 2001, at: { x: -1, y: 0 }, exits: { east: 'sanctum', west: 'mushroom-hollow' } },
  { id: 'shore', name: 'Sunlit Shore', biome: 'sunlit-shore', seed: 3001, at: { x: 1, y: 0 }, exits: { west: 'sanctum' } },
  { id: 'desert', name: 'Mirage Desert', biome: 'mirage-desert', seed: 4001, at: { x: 0, y: 1 }, exits: { north: 'sanctum' } },
  { id: 'frostpeak', name: 'Frostpeak', biome: 'frostpeak', seed: 5001, at: { x: 0, y: -1 }, exits: { south: 'sanctum' } },
  { id: 'mushroom-hollow', name: 'Mushroom Hollow', biome: 'mushroom-hollow', seed: 6001, at: { x: -2, y: 0 }, exits: { east: 'woods' } },
];

/**
 * The Architectural Testbed: a workshop land the game ships with, a blank
 * land with every kind of building, terrace, cellar and stairs laid by world
 * edits (testbed/arch-testbed.edits.json), for checking the camera and the
 * building kit (testbed/arch-testbed.ts has its waypoints).
 */
export const ARCH_TESTBED_REGION: RegionDef = {
  id: 'arch-testbed',
  name: 'Architectural Testbed',
  biome: 'sanctum',
  seed: 7777,
  at: { x: 10, y: 10 },
  exits: {},
  layout: 'blank',
  spawn: { x: 30, y: 30 },
  workshop: true,
  base: ARCH_TESTBED_EDITS as WorldEdit[],
};

/** Regions players wished into being, by id (filled in by applyContent). */
export const WISHED_REGIONS = new Map<string, RegionDef>();

/** A launch region, testbed region, or a wished one, by id. */
export function regionDef(id: string): RegionDef | undefined {
  if (id === ARCH_TESTBED_REGION.id) return ARCH_TESTBED_REGION;
  return WORLD_REGIONS.find((r) => r.id === id) ?? WISHED_REGIONS.get(id);
}


/** The grid square beyond a region's edge. */
export function cellBeyond(def: RegionDef, side: Side): { x: number; y: number } {
  return { x: def.at.x + SIDE_STEP[side].x, y: def.at.y + SIDE_STEP[side].y };
}

/**
 * Exits for every region from where it sits: neighbours on the grid are
 * joined by a road, so a region wished beside two others reaches both.
 */
export function linkRegions(defs: RegionDef[]): Map<string, Partial<Record<Side, string>>> {
  // Workshop lands stand off the grid: no road leads to or from one.
  const byCell = new Map(defs.filter((d) => !d.workshop).map((d) => [`${d.at.x},${d.at.y}`, d.id]));
  const links = new Map<string, Partial<Record<Side, string>>>();
  for (const def of defs) {
    const exits: Partial<Record<Side, string>> = {};
    for (const side of def.workshop ? [] : SIDES) {
      const cell = cellBeyond(def, side);
      const other = byCell.get(`${cell.x},${cell.y}`);
      if (other) exits[side] = other;
    }
    links.set(def.id, exits);
  }
  return links;
}

/** The edges of a region with no region beyond them yet: where the world can grow. */
export function openSides(defs: RegionDef[], def: RegionDef): Side[] {
  const taken = new Set(defs.map((d) => `${d.at.x},${d.at.y}`));
  return SIDES.filter((side) => {
    const cell = cellBeyond(def, side);
    return !taken.has(`${cell.x},${cell.y}`);
  });
}

/** The open edge nearest a spot in the region, or undefined when every edge has a neighbour. */
export function nearestOpenSide(defs: RegionDef[], def: RegionDef, x: number, y: number, size = REGION_SIZE): Side | undefined {
  const distance: Record<Side, number> = { north: y, south: size - y, west: x, east: size - x };
  return openSides(defs, def).sort((a, b) => distance[a] - distance[b])[0];
}


/** Lands laid out lately, by definition: a big land takes a while to lay out, and the world, its cells and every browser ask for the same few again. */
const laidOut = new Map<string, RegionMap>();
const LAID_OUT_KEPT = 24;

/**
 * Builds a region from its definition. Deterministic, so server and client
 * agree. Each call gets its own copy, free to change.
 */
export function generateRegion(def: RegionDef, size = REGION_SIZE): RegionMap {
  // Edits from a wish (a sea cave piece) are laid only while it is on.
  const key = `${size}:${modsOff()}:${JSON.stringify(def)}`;
  let map = laidOut.get(key);
  if (!map) {
    map = layOut(structuredClone(def), size);
    laidOut.set(key, map);
    if (laidOut.size > LAID_OUT_KEPT) laidOut.delete(laidOut.keys().next().value!);
  }
  const { def: _, ...rest } = map;
  return { ...structuredClone(rest), def };
}


function layOut(def: RegionDef, size: number): RegionMap {
  const map: RegionMap = {
    def,
    width: size,
    height: size,
    seed: def.seed,
    tiles: new Uint8Array(size * size),
    spawn: { x: size / 2, y: size / 2 },
    entries: {},
    landmarks: [],
    buildings: [],
    storeys: [],
    stairways: [],
    npcs: [],
    creatures: [],
    spots: [],
  };
  const c = Math.floor(size / 2);
  if (def.layout === 'blank') {
    // Flat open ground: everything on it is laid by edits, those it ships with first.
    map.tiles.fill(Tile.Ground);
    map.spawn = def.spawn ? { ...def.spawn } : { x: c, y: c };
    if (def.base?.length) applyEdits(map, def.base);
    if (def.edits?.length) applyEdits(map, def.edits);
    settle(map);
    return map;
  }
  const layout = def.wild ? wildLayout(def.wild) : BIOME_LAYOUTS[def.biome] ?? homeLandLayout(def.biome) ?? sanctumLayout;
  layout(map, c);
  // The launch lands' caves, palaces, castles and the rest, each joined to the middle by a road.
  if (!def.wild) layPlaces(map, c);
  // Camps in the wilds between them, after everything older so its monsters keep their numbers.
  if (!def.wild) layCamps(map, c);

  // Roads from every open edge to the middle, then entry points just inside.
  for (const side of Object.keys(def.exits) as Side[]) {
    const edge = edgePoint(side, size, map.gates?.[side] ?? c);
    // Straight in from the edge, then along the middle row to the middle.
    if ((side === 'north' || side === 'south') && edge.x !== c) {
      road(map, edge.x, edge.y, edge.x, c);
      road(map, edge.x, c, c, c);
    } else road(map, edge.x, edge.y, c, c);
    const inward = { north: [0, 1], south: [0, -1], east: [-1, 0], west: [1, 0] }[side];
    map.entries[side] = { x: edge.x + 1 + inward[0]! * 1.5, y: edge.y + 1 + inward[1]! * 1.5 };
  }
  // NPCs stroll around their spot, so only landmarks block tiles. Those on other floors blocked theirs when placed.
  for (const l of map.landmarks) if (!l.floor) block(map, l.x, l.y, l.footprint.width, l.footprint.height, l.asset);
  openUp(map);
  // The biome's gathering spots, on open ground the trails leave alone.
  map.spots = layOutSpots({ width: size, height: size, seed: map.seed, biome: def.biome, open: (x, y) => map.tiles[y * size + x] === Tile.Ground });
  for (const s of map.spots) set(map, s.x, s.y, Tile.Blocked);
  nameThings(map, 'gen');
  // After the trails are cut, so a tree an editor planted stays where it was put.
  if (def.edits?.length) applyEdits(map, def.edits);
  settle(map);
  return map;
}


const BIOME_LAYOUTS: Partial<Record<BiomeId, Layout>> = {
  sanctum: sanctumLayout,
  'whispering-woods': woodsLayout,
  'sunlit-shore': shoreLayout,
  'mirage-desert': desertLayout,
};


/** Where a road meets an edge, `along` tiles from its west or north end. */
function edgePoint(side: Side, size: number, along: number): { x: number; y: number } {
  switch (side) {
    case 'west': return { x: 0, y: along };
    case 'east': return { x: size - 1, y: along };
    case 'north': return { x: along, y: 0 };
    case 'south': return { x: along, y: size - 1 };
  }
}
