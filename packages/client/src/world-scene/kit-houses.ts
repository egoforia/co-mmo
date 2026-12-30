// Kit houses standing in a drawn land: each building's painted house in
// place of its plain cutaway walls. The server puts a house's pictures
// together the first time it is asked; once loaded they are remembered, so
// a land drawn again (the world editor draws a land again on every change)
// stands its houses in the same frame instead of showing bare walls until
// the server answers.

import Phaser from 'phaser';
import { buildingKit } from '@co-mmo/shared';
import { type HouseArt, type HouseSource, type KnownHouse, standHouse } from '../kit-house-view.ts';
import { PROJECTION } from '../projection.ts';
import { standKitFloors } from './kit-floors.ts';
import { markScenery } from './park.ts';
import { dressTileBuildings } from './tile-buildings.ts';
import { type BuildingView, type DrawnRegion, HOUSE_RETRY_MS, HOUSE_TRIES } from './types.ts';

/** Stands a kit house on a building's floor: its outside from afar, its cutaway close by, with the furniture inside. */
export function standKitHouse(scene: Phaser.Scene, region: DrawnRegion, v: BuildingView, known: KnownHouse, houseArt: HouseArt, onPlaced: () => void): void {
  const house = buildingKit.kitHouse(v.building);
  if (!house) return;
  const { frame, outside, inside } = known;
  const floor = { left: v.ox + house.floor.left, top: v.oy + house.floor.top, right: v.ox + house.floor.right, bottom: v.oy + house.floor.bottom };
  const dropped = new Set<Phaser.GameObjects.GameObject>(v.outside);
  for (const o of v.outside) {
    scene.tweens.killTweensOf(o);
    o.destroy();
  }
  // The house brings its own floor and cutaway walls; drop the fallback shell (or the house's own, when a new picture stands in its place).
  const furniture = v.inside.filter((o) => {
    const isShell = o instanceof Phaser.Tilemaps.TilemapLayer || Boolean(o.getData('shell'));
    if (isShell) {
      dropped.add(o);
      scene.tweens.killTweensOf(o);
      o.destroy();
    }
    return !isShell;
  });
  region.objects = region.objects.filter((o) => !dropped.has(o));
  const cutaway = standHouse(scene, inside, frame, floor, false);
  for (const strip of cutaway) strip.setData('shell', true);
  v.outside = standHouse(scene, outside, frame, floor, true);
  v.inside = [...cutaway, ...furniture];
  v.kit = true;
  v.kitOutside = { texture: outside, frame, floor, spec: house.spec };
  region.objects.push(...v.outside, ...cutaway);
  markScenery([...v.outside, ...cutaway]);
  standKitFloors(scene, region, v, known, houseArt);
  onPlaced();
}

/** The upper cutaways a house already has loaded, but those painted anew since. */
function upperKept(before: KnownHouse | undefined, info: KnownHouse['info']): KnownHouse['upper'] {
  const picture = (of: KnownHouse['info'], floor: number) => of.views?.[`storey-${floor + 1}`]?.picture;
  return new Map([...(before?.upper ?? [])].filter(([floor]) => picture(before!.info, floor) === picture(info, floor)));
}

/** The key naming a building's kit house pictures, when it is one. */
const houseKey = (v: BuildingView) => buildingKit.kitHouse(v.building)?.key;

/**
 * Stands at once every house of a land just drawn whose pictures are
 * already loaded; true when it stood any. The rest wait for raiseHouses.
 */
export function standKnownHouses(scene: Phaser.Scene, region: DrawnRegion, houseArt: HouseArt): boolean {
  if (PROJECTION.ground.kind !== 'diamond') return false;
  let stood = false;
  for (const v of region.buildings) {
    const key = houseKey(v);
    const known = key ? houseArt.recall(key) : undefined;
    if (!known || v.kit) continue;
    standKitHouse(scene, region, v, known, houseArt, () => undefined);
    stood = true;
  }
  return stood;
}

/**
 * The isometric camera shows a kit house in place of a building's painted
 * picture once the server has drawn it, which it does the first time it is
 * asked; meanwhile the painted picture stays and the server is asked again
 * now and then. Houses are matched by their key, not their place in the
 * server's list: a land shown with the editor's drafts can list its
 * buildings in another order than the land players walk.
 */
export async function raiseHouses(
  scene: Phaser.Scene,
  id: string,
  drawn: Map<string, DrawnRegion>,
  source: HouseSource | undefined,
  houseArt: HouseArt,
  onPlaced: () => void,
  tries = 0,
): Promise<void> {
  const region = drawn.get(id);
  if (region && !tries) void dressTileBuildings(region, houseArt.tiles, () => drawn.get(id) === region, onPlaced);
  if (!source || !region || PROJECTION.ground.kind !== 'diamond') return;
  if (!region.buildings.some((v) => houseKey(v))) return;
  const houses = await source(id).catch(() => []);
  const done = new Set<string>();
  for (const info of houses) {
    if (info.status !== 'ready' || !info.frame || done.has(info.key)) continue;
    done.add(info.key);
    const [outside, inside] = await Promise.all([houseArt.view(info, 'outside'), houseArt.view(info, 'storey-1')]);
    if (!outside || !inside) continue;
    const known: KnownHouse = { frame: info.frame, outside, inside, info, upper: upperKept(houseArt.recall(info.key), info) };
    houseArt.remember(info.key, known);
    // Drawn again or let go while the pictures loaded: that drawing stands its own.
    if (drawn.get(id) !== region) continue;
    // Each building of this house not yet standing in these pictures (standing in older ones, it takes the new).
    for (const v of region.buildings) {
      if (houseKey(v) === info.key && v.kitOutside?.texture !== outside) standKitHouse(scene, region, v, known, houseArt, onPlaced);
    }
  }
  // By the wall clock: the server's drawing does not wait for our frames.
  if (houses.some((h) => h.status === 'building') && tries < HOUSE_TRIES) {
    setTimeout(() => void (scene.sys.isActive() && raiseHouses(scene, id, drawn, source, houseArt, onPlaced, tries + 1)), HOUSE_RETRY_MS);
  }
}
