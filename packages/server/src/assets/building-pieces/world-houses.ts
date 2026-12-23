import { WORLD_REGIONS, buildingKit, generateRegion } from '@co-mmo/shared';

type KitHouse = buildingKit.KitHouse;

/** Every kit house standing in the shipped world, each shape once, by its look. */
export function worldHouses(): Map<string, KitHouse[]> {
  const byLook = new Map<string, KitHouse[]>();
  const seen = new Set<string>();
  for (const region of WORLD_REGIONS) {
    for (const b of generateRegion(region).buildings) {
      const house = buildingKit.kitHouse(b);
      if (!house || seen.has(house.key)) continue;
      seen.add(house.key);
      byLook.set(house.look, [...(byLook.get(house.look) ?? []), house]);
    }
  }
  return byLook;
}
