// A land drawn again (a world editor change, a draft shown or taken back)
// keeps the chunks of ground and scenery the change did not touch. Drawing
// every chunk near us again took one long frame per change and showed as a
// blink; most changes touch a few tiles of one chunk. Its houses stand
// again at once in the pictures already loaded (kit-houses.ts).

import type Phaser from 'phaser';
import type { HouseArt } from '../kit-house-view.ts';
import { standKnownHouses } from './kit-houses.ts';
import { dressKnownTileBuildings } from './tile-buildings.ts';
import { undrawRegion } from './regions.ts';
import { keepChunks } from './keep-chunks.ts';
import type { DrawnRegion } from './types.ts';

/**
 * Puts a land's new drawing in place of its old one, if it had one: the
 * new goes up first, takes the old one's unchanged chunks and stands the
 * houses whose pictures are loaded, and only then the old one goes, so no
 * frame shows the land half drawn.
 */
export function putInPlace(scene: Phaser.Scene, drawn: Map<string, DrawnRegion>, fresh: DrawnRegion, houseArt: HouseArt): void {
  const id = fresh.map.def.id;
  const old = drawn.get(id);
  if (old) {
    keepChunks(old, fresh);
    undrawRegion(scene, id, old, drawn);
  }
  drawn.set(id, fresh);
  standKnownHouses(scene, fresh, houseArt);
  dressKnownTileBuildings(fresh, houseArt.tiles);
}
