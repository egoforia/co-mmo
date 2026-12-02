// How the launch lands and wished lands are laid out: trees, roads, homes and their creatures (world.ts).
import { rand2, valueNoise } from '../random.ts';
import { COTTAGE_SIZE, WOODS_WEST_GATE, creatures, placer } from './layout-kit.ts';
import { Tile, building, disc, road, scatter, type RegionMap } from './map.ts';

/**
 * How a wished region is laid out (design doc, World structure): its danger,
 * how thick its trees, rocks and water are, its creatures and its one
 * person, and who wished it.
 */
export interface WildLand {
  /** 1 (gentle) to 6 (deadly): the level of the creatures wished for it. */
  danger: number;
  /** 0 (none) to 3 (thick). */
  trees: number;
  rocks: number;
  water: number;
  creatures: { kind: string; name: string; asset: string; count: number }[];
  npc?: { id: string; name: string; asset: string };
  /** The credit line: who wished it. */
  wisher: string;
}

/** Lays out one land on its map; `c` is the middle tile. */
export type Layout = (map: RegionMap, c: number) => void;

/** Creatures roam the whole land, so each kind comes this many times over to keep the first lands' liveliness. */
export const SPREAD = 8;

/** Whispering Woods: the hollow-tree cottage west of the middle and the road to Mushroom Hollow. */
export const woodsLayout: Layout = (map, c) => {
  scatter(map, (x, y) => (valueNoise(x, y, map.seed, 5) > 0.42 && rand2(x, y, map.seed + 1) < 0.75 ? Tile.Tree : Tile.Ground));
  // The cottage stands west of the middle. From outside it is her great
  // hollow tree, and the doorway sits in the south wall right where the
  // tree's door is painted, so the door you see is the door you walk through.
  const left = c - 30;
  const top = c - 10;
  const home = building(map, left, top, COTTAGE_SIZE, COTTAGE_SIZE, 'bramble-cottage');
  map.buildings.push(home);
  disc(map, c, c, 4, Tile.Ground);
  // The road leaves the doorstep southward, turns east, then runs up to the middle.
  const lane = home.y + home.height + 1;
  road(map, c, lane, home.door.x, home.door.y + 1);
  road(map, c, c, c, lane);
  // The road west to Mushroom Hollow runs in along the cottage lane, south of the cottage.
  map.gates = { ...map.gates, west: WOODS_WEST_GATE(c) };
  furnish(map, left + 1, top + 1);
  map.npcs.push({ id: 'old-bramble', name: 'Old Bramble', asset: 'woods-herbalist', x: left + 9.5, y: top + 12.5 });
  creatures(map, 'walking-mushroom', 'Walking Mushroom', 'woods-mushroom', 5 * SPREAD);
  map.spawn = { x: c, y: c + 1 };
};

/** Old Bramble's furniture, placed as landmarks from the floor's top-left tile. */
function furnish(map: RegionMap, fx: number, fy: number): void {
  const put = placer(map, 'bramble-cottage', fx, fy);
  put('bed', 1, 3, 2, 2);
  put('bookshelf', 4, 1, 2, 1);
  put('hearth', 8.5, 1, 3, 1);
  put('herb-rack', 13, 1, 2, 1);
  put('cauldron', 14.5, 4, 1, 1);
  put('table', 8, 8, 2, 1);
  put('barrel', 14.5, 15, 1, 1);
  put('barrel', 15.5, 15, 1, 1);
}

/** Sunlit Shore. */
export const shoreLayout: Layout = (map, c) => {
  scatter(map, (x, y) => {
    const coast = map.width * 0.66 + (valueNoise(0, y, map.seed, 6) - 0.5) * 10;
    if (x > coast) return Tile.Water;
    if (rand2(x, y, map.seed + 1) < 0.015) return Tile.Rock;
    // Palms line the beach and thin out inland.
    if (rand2(x, y, map.seed + 2) < (x > coast - 6 ? 0.12 : 0.015)) return Tile.Tree;
    return Tile.Ground;
  });
  const lx = Math.floor(map.width * 0.58);
  disc(map, lx, c, 4, Tile.Ground);
  road(map, c, c, lx - 2, c);
  map.landmarks.push({ asset: 'shore-lighthouse', x: lx + 0.5, y: c - 1, footprint: { width: 2, height: 2 } });
  map.npcs.push({ id: 'marina', name: 'Marina the Trader', asset: 'shore-trader', x: lx - 3.5, y: c + 2.5 });
  creatures(map, 'crab-knight', 'Crab Knight', 'shore-crab-knight', 5 * SPREAD);
  map.spawn = { x: c, y: c + 1 };
};

/** Mirage Desert. */
export const desertLayout: Layout = (map, c) => {
  scatter(map, (x, y) => {
    const water = valueNoise(x, y, map.seed, 8);
    if (water < 0.12) return Tile.Water;
    if (rand2(x, y, map.seed + 1) < 0.025) return Tile.Rock;
    // Cacti, a little thicker around the oases.
    if (rand2(x, y, map.seed + 2) < (water < 0.2 ? 0.08 : 0.02)) return Tile.Tree;
    return Tile.Ground;
  });
  const ry = c + 12;
  disc(map, c, ry, 5, Tile.Ground);
  road(map, c, c, c, ry - 3);
  map.landmarks.push({ asset: 'desert-ruin', x: c + 0.5, y: ry, footprint: { width: 3, height: 2 } });
  map.npcs.push({ id: 'cactus-elder', name: 'Cactus Elder', asset: 'desert-cactus-folk', x: c + 3.5, y: ry - 3.5 });
  creatures(map, 'sun-scarab', 'Sun Scarab', 'desert-scarab', 5 * SPREAD);
  map.spawn = { x: c, y: c + 1 };
};

/** How likely each tile is to hold a tree, rock or water, from 0 (none) to 3 (thick). */
const TREE_CHANCE = [0, 0.03, 0.08, 0.16];
const ROCK_CHANCE = [0, 0.008, 0.02, 0.04];
const WATER_LEVEL = [0, 0.12, 0.2, 0.28];

/**
 * A wished region: the biome's ground with trees, rocks and water as thick
 * as the wish asked, a clearing in the middle where its person stands, and
 * its creatures roaming the rest.
 */
export function wildLayout(wild: WildLand): Layout {
  const level = (n: number) => Math.max(0, Math.min(3, Math.round(n)));
  return (map, c) => {
    scatter(map, (x, y) => {
      if (valueNoise(x, y, map.seed, 9) < WATER_LEVEL[level(wild.water)]!) return Tile.Water;
      if (rand2(x, y, map.seed + 1) < ROCK_CHANCE[level(wild.rocks)]!) return Tile.Rock;
      // Trees grow in groves, thinning out between them.
      const grove = valueNoise(x, y, map.seed + 2, 6);
      if (rand2(x, y, map.seed + 3) < TREE_CHANCE[level(wild.trees)]! * (0.4 + grove * 1.2)) return Tile.Tree;
      return Tile.Ground;
    });
    disc(map, c, c, 5, Tile.Ground);
    if (wild.npc) map.npcs.push({ ...wild.npc, x: c - 2.5, y: c + 3.5 });
    // A wished land has just the creatures its wisher asked for.
    for (const kind of wild.creatures) creatures(map, kind.kind, kind.name, kind.asset, kind.count);
    map.spawn = { x: c, y: c + 1 };
  };
}
