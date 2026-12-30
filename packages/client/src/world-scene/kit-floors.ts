// A kit house's upper storeys, opened up: each floor off the ground stands in
// the house's own cutaway of that storey, as its ground floor does, in place
// of the plain room its tiles are drawn as. These pictures are big and most
// players never go up, so they load only once someone comes near the house.

import type Phaser from 'phaser';
import { Tile, type Storey } from '@co-mmo/shared';
import { type HouseArt, type KnownHouse, standHouse } from '../kit-house-view.ts';
import { markScenery } from './park.ts';
import type { BuildingView, DrawnRegion, FloorView } from './types.ts';

/** True when a storey is one open room over the whole of a building, as the house's cutaway shows it: no walls or holes of its own inside, in the house's style. */
export function fillsHouse(s: Storey, b: { x: number; y: number; width: number; height: number; style: string }): boolean {
  if (s.open || s.building || s.art || s.style !== b.style) return false;
  if (s.x !== b.x || s.y !== b.y || s.width !== b.width || s.height !== b.height) return false;
  return s.tiles.every((t, i) => {
    const [x, y] = [i % s.width, Math.floor(i / s.width)];
    const rim = x === 0 || y === 0 || x === s.width - 1 || y === s.height - 1;
    return rim ? t === Tile.Wall : t === Tile.Floor || t === Tile.Blocked;
  });
}

/** Stands one storey's cutaway in place of its plain room; the furniture, stairs and walls laid by hand stay. */
function standFloor(scene: Phaser.Scene, region: DrawnRegion, v: BuildingView, f: FloorView, texture: string): void {
  if (!v.kitOutside) return;
  const { frame, floor } = v.kitOutside;
  const room = new Set(f.objects.filter((o) => o.getData('room')));
  for (const o of room) o.destroy();
  const strips = standHouse(scene, texture, frame, floor, false, f.storey.floor);
  // Hidden until the floor view next looks: the new list of objects tells it to (floorViewKey).
  for (const strip of strips) strip.setData('room', true).setVisible(false);
  f.objects = [...strips, ...f.objects.filter((o) => !room.has(o))];
  region.objects = [...region.objects.filter((o) => !room.has(o)), ...strips];
  markScenery(strips);
}

/**
 * Stands the upper storeys of a house just stood whose cutaways are already
 * loaded, and leaves the rest to load when someone comes near
 * (`v.loadFloors`, called as buildings open).
 */
export function standKitFloors(scene: Phaser.Scene, region: DrawnRegion, v: BuildingView, known: KnownHouse, houseArt: HouseArt): void {
  const floors = region.floors.filter((f) => f.storey.floor > 0 && known.info.views?.[`storey-${f.storey.floor + 1}`] && fillsHouse(f.storey, v.building));
  const missing: FloorView[] = [];
  for (const f of floors) {
    const texture = known.upper.get(f.storey.floor);
    if (texture && scene.textures.exists(texture)) standFloor(scene, region, v, f, texture);
    else missing.push(f);
  }
  v.loadFloors = undefined;
  if (!missing.length) return;
  v.loadFloors = () => {
    v.loadFloors = undefined;
    for (const f of missing) {
      const { floor } = f.storey;
      void houseArt.view(known.info, `storey-${floor + 1}`, floor).then((texture) => {
        if (!texture) return;
        known.upper.set(floor, texture);
        // Not if the land was drawn again, or the house stood in newer pictures, while it loaded: that drawing stands its own.
        if (v.kitOutside?.texture === known.outside && v.outside.some((o) => o.active)) standFloor(scene, region, v, f, texture);
      });
    }
  };
}
