// A kit house's upper storeys, opened up: each floor off the ground stands in
// the house's own cutaway of that storey, as its ground floor does, in place
// of the plain room its tiles are drawn as. These pictures are big and most
// players never go up, so they load only once someone comes near the house.

import type Phaser from 'phaser';
import { type HouseArt, type KnownHouse, standHouse } from '../kit-house-view.ts';
import { fillsHouse, floorRise, liftAt } from './floor-height.ts';
import { markScenery } from './park.ts';
import { type BuildingView, type DrawnRegion, type FloorView, HOUSE_RETRY_MS, HOUSE_TRIES } from './types.ts';

/** Stands one storey's cutaway in place of its plain room; the furniture, stairs and walls laid by hand stay. */
function standFloor(scene: Phaser.Scene, region: DrawnRegion, v: BuildingView, f: FloorView, texture: string): void {
  if (!v.kitOutside) return;
  const { frame, floor, spec } = v.kitOutside;
  const room = new Set(f.objects.filter((o) => o.getData('room')));
  for (const o of room) o.destroy();
  const strips = standHouse(scene, texture, frame, floor, false, { floor: f.storey.floor, rise: floorRise(spec, f.storey.floor), lift: liftAt(region.map, f.storey.x, f.storey.y, f.storey.floor) });
  // Hidden until the floor view next looks: the new list of objects tells it to (floorViewKey).
  for (const strip of strips) strip.setData('room', true).setVisible(false);
  // The room's own floor lay under every shadow; the cutaway's strips do not, so each shadow goes just under what casts it.
  for (const o of f.objects) {
    const caster = o.getData('caster') as Phaser.GameObjects.Image | undefined;
    if (caster && !room.has(o)) (o as Phaser.GameObjects.Image).setDepth(caster.depth - 0.5);
  }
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
  const spec = v.kitOutside?.spec;
  if (!spec) return;
  const missing: FloorView[] = [];
  for (const f of floors) {
    const texture = known.upper.get(f.storey.floor);
    if (texture && scene.textures.exists(texture)) standFloor(scene, region, v, f, texture);
    else missing.push(f);
  }
  /** Loads these floors when next asked to; one that would not load may be asked for again a little later, a few times. */
  const loader = (wanted: FloorView[], tries: number) => () => {
    v.loadFloors = undefined;
    void Promise.all(wanted.map(async (f) => {
      const { floor } = f.storey;
      const texture = await houseArt.view(known.info, `storey-${floor + 1}`, floorRise(spec, floor));
      if (!texture) return [f];
      known.upper.set(floor, texture);
      if (standing()) standFloor(scene, region, v, f, texture);
      return [];
    })).then((left) => {
      const failed = left.flat();
      if (failed.length && tries < HOUSE_TRIES) setTimeout(() => void (standing() && (v.loadFloors = loader(failed, tries + 1))), HOUSE_RETRY_MS);
    });
  };
  // Not once the land is drawn again, or the house stands in newer pictures: that drawing stands its own.
  const standing = () => v.kitOutside?.texture === known.outside && v.outside.some((o) => o.active);
  v.loadFloors = missing.length ? loader(missing, 0) : undefined;
}
