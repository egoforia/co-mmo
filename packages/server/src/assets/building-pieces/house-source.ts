import { resolve } from 'node:path';
import type { KitSheets } from '../building-kit/kit-sheets.ts';
import { buildingKit } from '@co-mmo/shared';
import type { World } from '../../world.ts';
import { PieceBaker } from './baker.ts';
import { PieceLibrary } from './library.ts';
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

/** What the game's houses are made from, and the switch for the 3D kit. */
export interface StandingOptions {
  artDir: string;
  /** The shipped pieces (assets/building-pieces); an Owner's own bake in `<artDir>/building-pieces` wins over them. */
  shippedDir?: string;
  sheets: KitSheets;
  world: World;
  /** The Owner's "3D kit houses" switch: a shape with no pieces is drawn by the 3D kit only while it is on. */
  kit3d: () => boolean;
}

/** A house with no pieces while the 3D kit is off, in words. */
export const NO_PIECES = 'Its shape has no 2D pieces yet. Bake its look on the Art Studio\'s Building pieces page.';

/**
 * The houses the game stands, kept in `<artDir>/piece-houses`: from their
 * 2D pieces, and the 3D kit only for shapes with none baked, while the
 * Owner's switch is on. The 3D kit's drawing code is loaded only then.
 * Every house standing in the world now is put together at once, before
 * anyone asks. Gives the pieces too, which the game serves, and their baker.
 */
export function standingHouses(o: StandingOptions): { pieces: PieceLibrary; baker: PieceBaker; houses: HouseSource; close(): Promise<void> } {
  const baked = resolve(o.artDir, 'building-pieces');
  const pieces = new PieceLibrary({ shippedDir: o.shippedDir ?? baked, bakedDir: baked, url: '/building-pieces' });
  const composed = new PieceHouses({ dir: resolve(o.artDir, 'piece-houses'), url: '/wished-art/piece-houses', pieces });
  void composed.warm([...o.world.regions.values()].flatMap((r) => r.map.buildings.map((b) => buildingKit.kitHouse(b)).filter((h) => h !== undefined)));
  let kit: Promise<{ info: HouseSource['info']; close(): Promise<void> }> | undefined;
  const drawn: HouseSource = {
    info: async (house, building) => {
      if (!o.kit3d()) return { building, key: house.key, status: 'failed', failed: [NO_PIECES] };
      kit ??= import('../building-kit/kit-houses.ts').then((m) => new m.KitHouses({ dir: resolve(o.artDir, 'kit-houses'), url: '/wished-art/kit-houses', sheets: o.sheets }));
      return (await kit).info(house, building);
    },
  };
  const baker = new PieceBaker({ pieces, sheets: o.sheets, world: o.world, dir: baked });
  return { pieces, baker, houses: piecesFirst(composed, drawn), close: async () => (kit ? (await kit).close() : undefined) };
}
