// Monster camps (docs/world.md, Monster camps): small groups of a land's
// monsters, often of mixed kinds, standing together out in its wilds, laid
// after its great places so the land is busier between them. A camp fights
// as one: when one of it is set on, the others come too (creature-brain.ts).
// A far camp has a leader (champions.ts).
// Camps are data, laid out the same on server and client.

import type { BiomeId } from '../biomes.ts';
import { rand2 } from '../random.ts';
import { CREATURES } from '../rpg.ts';
import { Tile, type RegionMap } from './map.ts';

/** One kind in a camp: its kind, the name and picture its spawn carries, and how many. */
export interface CampMember {
  kind: string;
  name: string;
  asset: string;
  count: number;
}

/** A kind of camp: who stands in it, and whether it keeps to the far wilds. */
export interface CampRecipe {
  members: CampMember[];
  /** Only this far from the middle or more, in tiles: the harder camps stand far out. */
  far?: number;
}

/** A land's camps: how many, and the kinds to pick from in turn. */
export interface LandCamps {
  count: number;
  recipes: CampRecipe[];
}

/** No camp stands this close to the middle, where travellers arrive, in tiles. */
export const CAMP_CLEAR = 20;
/** Camps stand at least this far apart, in tiles. */
export const CAMP_SPACING = 12;
/** How far from its middle a camp's members stand, in tiles. */
export const CAMP_RADIUS = 3;

const m = (kind: string, name: string, asset: string, count: number): CampMember => ({ kind, name, asset, count });

const MUSHROOM = (n: number) => m('walking-mushroom', 'Walking Mushroom', 'woods-mushroom', n);
const WOLF = (n: number) => m('thorn-wolf', 'Thorn Wolf', 'woods-thorn-wolf', n);
const GOLEM = (n: number) => m('bark-golem', 'Bark Golem', 'woods-bark-golem', n);
const CRAB = (n: number) => m('crab-knight', 'Crab Knight', 'shore-crab-knight', n);
const GULL = (n: number) => m('gull-raider', 'Gull Raider', 'shore-gull-raider', n);
const HERMIT = (n: number) => m('hermit-crab', 'Hermit Crab', 'shore-hermit-crab', n);
const CORSAIR = (n: number) => m('drowned-deckhand', 'Brine-Corsair', 'shore-drowned-deckhand', n);
const SCARAB = (n: number) => m('sun-scarab', 'Sun Scarab', 'desert-scarab', n);
const JACKAL = (n: number) => m('dune-jackal', 'Dune Jackal', 'desert-dune-jackal', n);
const SENTINEL = (n: number) => m('mummy-guard', 'Jackal Sentinel', 'desert-mummy-guard', n);
const BOAR = (n: number) => m('thornback-boar', 'Thornback Boar', 'woods-thornback-boar', n);
const SHAMAN = (n: number) => m('moss-shaman', 'Moss Shaman', 'woods-moss-shaman', n);
const WEAVER = (n: number) => m('bramble-weaver', 'Bramble Weaver', 'woods-bramble-weaver', n);
const SPITTER = (n: number) => m('reef-spitter', 'Reef Spitter', 'shore-reef-spitter', n);
const BRUTE = (n: number) => m('barnacle-brute', 'Barnacle Brute', 'shore-barnacle-brute', n);
const SIREN = (n: number) => m('tide-siren', 'Tide Siren', 'shore-tide-siren', n);
const STINGER = (n: number) => m('tomb-stinger', 'Tomb Stinger', 'desert-tomb-stinger', n);
const VULTURE = (n: number) => m('ash-vulture', 'Ash Vulture', 'desert-ash-vulture', n);
const DJINN = (n: number) => m('mirage-djinn', 'Mirage Djinn', 'desert-mirage-djinn', n);
const HARE = (n: number) => m('snow-hare', 'Snow Hare', 'frostpeak-snow-hare', n);
const RAM = (n: number) => m('crag-ram', 'Crag Ram', 'frostpeak-crag-ram', n);
const WISP = (n: number) => m('ice-wisp', 'Ice Wisp', 'frostpeak-ice-wisp', n);
const STALKER = (n: number) => m('rime-stalker', 'Rime Stalker', 'frostpeak-rime-stalker', n);
const PUFF = (n: number) => m('spore-puff', 'Spore Puff', 'hollow-spore-puff', n);
const BEETLE = (n: number) => m('glowcap-beetle', 'Glowcap Beetle', 'hollow-glowcap-beetle', n);
const MYCELID = (n: number) => m('mycelid', 'Mycelid Stalker', 'hollow-mycelid', n);
const MOTH = (n: number) => m('lantern-moth', 'Lantern Moth', 'sanctum-lantern-moth', n);

/**
 * Each wild land's camps, about one and a half times its other monsters
 * again, so the land holds about 2.5 times what it did. The Sanctum is a safe land and has none.
 */
export const BIOME_CAMPS: Partial<Record<BiomeId, LandCamps>> = {
  'whispering-woods': {
    count: 24,
    recipes: [
      { members: [MUSHROOM(5)] },
      { members: [WOLF(4)] },
      { members: [MUSHROOM(3), WOLF(1)] },
      { members: [GOLEM(1), WOLF(3)], far: 50 },
      { members: [WOLF(5)], far: 40 },
      { members: [BOAR(3)] },
      { members: [SHAMAN(1), MUSHROOM(4)] },
      { members: [WEAVER(3)], far: 30 },
      { members: [SHAMAN(1), BOAR(2), GOLEM(1)], far: 50 },
    ],
  },
  'sunlit-shore': {
    count: 34,
    recipes: [
      { members: [CRAB(3), HERMIT(2)] },
      { members: [GULL(5)] },
      { members: [CRAB(4)] },
      { members: [HERMIT(3), GULL(2)] },
      { members: [CORSAIR(2), CRAB(2)], far: 50 },
      { members: [SPITTER(3), CRAB(2)] },
      { members: [SPITTER(4)] },
      { members: [BRUTE(1), SPITTER(3)], far: 40 },
      { members: [SIREN(2), CORSAIR(2)], far: 50 },
    ],
  },
  'mirage-desert': {
    count: 26,
    recipes: [
      { members: [SCARAB(5)] },
      { members: [JACKAL(4)] },
      { members: [SCARAB(3), JACKAL(2)] },
      { members: [SENTINEL(1), JACKAL(3)], far: 50 },
      { members: [SENTINEL(2), SCARAB(2)], far: 60 },
      { members: [VULTURE(6)] },
      { members: [STINGER(3)], far: 30 },
      { members: [DJINN(1), VULTURE(4)], far: 40 },
      { members: [DJINN(1), STINGER(1), SENTINEL(1)], far: 60 },
    ],
  },
  frostpeak: {
    count: 33,
    recipes: [
      { members: [HARE(4)] },
      { members: [RAM(3)] },
      { members: [WISP(3), HARE(2)] },
      { members: [RAM(2), WISP(2)] },
      { members: [STALKER(2), WISP(2)], far: 50 },
    ],
  },
  'mushroom-hollow': {
    count: 38,
    recipes: [
      { members: [PUFF(4), MUSHROOM(1)] },
      { members: [BEETLE(4)] },
      { members: [MYCELID(2), PUFF(2)] },
      { members: [BEETLE(2), MOTH(2)] },
      { members: [MYCELID(3), BEETLE(1)], far: 50 },
    ],
  },
};

/** Open ground a camp member may stand on. */
function open(map: RegionMap, x: number, y: number): boolean {
  return x >= 2 && y >= 2 && x < map.width - 2 && y < map.height - 2 && map.tiles[y * map.width + x] === Tile.Ground;
}

/** True when nothing else (a building, a landmark, another camp) stands near this middle. */
function roomAt(map: RegionMap, x: number, y: number, middles: { x: number; y: number }[]): boolean {
  if (middles.some((p) => Math.hypot(p.x - x, p.y - y) < CAMP_SPACING)) return false;
  if (map.landmarks.some((l) => !l.floor && Math.hypot(l.x - x, l.y - y) < 6)) return false;
  return !map.buildings.some((b) => x > b.x - 4 && x < b.x + b.width + 4 && y > b.y - 4 && y < b.y + b.height + 4);
}

/**
 * Lays a land's camps out on open ground, away from its middle, its great
 * places and each other; each member's spawn names its camp, `camp:<n>`.
 * A camp that finds too little open ground is left out.
 */
export function layCamps(map: RegionMap, c: number, land = BIOME_CAMPS[map.def.biome]): void {
  if (!land) return;
  const middles: { x: number; y: number }[] = [];
  for (let i = 0, n = 0; n < land.count && i < land.count * 60; i++) {
    const recipe = land.recipes[n % land.recipes.length]!;
    const x = 4 + Math.floor(rand2(i, 31, map.seed) * (map.width - 8));
    const y = 4 + Math.floor(rand2(i, 37, map.seed) * (map.height - 8));
    const away = Math.hypot(x - c, y - c);
    if (away < Math.max(CAMP_CLEAR, recipe.far ?? 0) || !open(map, x, y) || !roomAt(map, x, y, middles)) continue;
    const spots = campSpots(map, x, y, recipe.members.reduce((s, k) => s + k.count, 0));
    if (!spots) continue;
    const camp = `camp:${n}`;
    // A far camp is led by its first member of the highest level (champions.ts).
    const lead = recipe.far ? leaderOf(recipe.members) : undefined;
    let s = 0;
    for (const k of recipe.members) {
      for (let j = 0; j < k.count; j++, s++) map.creatures.push({ kind: k.kind, name: k.name, asset: k.asset, x: spots[s]!.x + 0.5, y: spots[s]!.y + 0.5, camp, ...(k === lead && j === 0 ? { leads: true } : {}) });
    }
    middles.push({ x, y });
    n++;
  }
}

/** The member kind that leads a camp: the one of the highest level, the first of those. */
function leaderOf(members: CampMember[]): CampMember | undefined {
  let best: CampMember | undefined;
  for (const k of members) if (!best || (CREATURES[k.kind]?.level ?? 0) > (CREATURES[best.kind]?.level ?? 0)) best = k;
  return best;
}

/** Free open tiles about a camp's middle for this many members, one tile apart; none when there are too few. */
function campSpots(map: RegionMap, cx: number, cy: number, count: number): { x: number; y: number }[] | undefined {
  const spots: { x: number; y: number }[] = [];
  for (let r = 0; r <= CAMP_RADIUS && spots.length < count; r++) {
    for (let dy = -r; dy <= r && spots.length < count; dy++) {
      for (let dx = -r; dx <= r && spots.length < count; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || (dx + dy) % 2 !== 0) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (open(map, x, y) && !spots.some((p) => p.x === x && p.y === y)) spots.push({ x, y });
      }
    }
  }
  return spots.length === count ? spots : undefined;
}
