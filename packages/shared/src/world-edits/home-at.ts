import type { CreatureSpawn, RegionMap } from '../world/map.ts';

/**
 * The monster whose home is on a tile of a floor. A camp's own monsters
 * (world/camps.ts) come last: a saved edit made before the land had camps
 * still finds the monster it was made for.
 */
export function monsterHomeAt(map: Pick<RegionMap, 'creatures'>, x: number, y: number, floor: number): CreatureSpawn | undefined {
  const here = map.creatures.filter((c) => (c.floor ?? 0) === floor && Math.floor(c.x) === x && Math.floor(c.y) === y);
  return here.find((c) => !c.camp) ?? here[0];
}
