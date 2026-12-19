import { resolve } from 'node:path';
import { buildingKit } from '@co-mmo/shared';
import type { World } from '../../world.ts';
import type { PieceLibrary } from './library.ts';
import { PieceHouses } from './piece-houses.ts';

type KitHouse = buildingKit.KitHouse;
type KitHouseInfo = buildingKit.KitHouseInfo;

/** Where the game gets a kit house's views from: its 2D pieces, or the 3D kit drawing them. */
export interface HouseSource {
  info(house: KitHouse, building: number): Promise<KitHouseInfo>;
}

/** A house put together from its look's 2D pieces when they are baked for its shape; otherwise from `fallback`. */
export function piecesFirst(pieces: PieceHouses, fallback: HouseSource): HouseSource {
  return {
    info: async (house, building) => (await pieces.info(house, building)) ?? fallback.info(house, building),
  };
}

/**
 * The houses the game stands, kept in `<artDir>/piece-houses`: from their
 * 2D pieces, the 3D kit drawing only shapes with none baked. Every house
 * standing in the world now is put together at once, before anyone asks.
 */
export function standingHouses(artDir: string, pieces: PieceLibrary, kit: HouseSource, world: World): HouseSource {
  const composed = new PieceHouses({ dir: resolve(artDir, 'piece-houses'), url: '/wished-art/piece-houses', pieces });
  void composed.warm([...world.regions.values()].flatMap((r) => r.map.buildings.map((b) => buildingKit.kitHouse(b)).filter((h) => h !== undefined)));
  return piecesFirst(composed, kit);
}
