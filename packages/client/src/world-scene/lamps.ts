// The lamps of a drawn land: its fires, lanterns and shrines, the lights the
// world editor stood on their own, and its buildings' lit windows.

import type Phaser from 'phaser';
import { GLOW_LIFT, WINDOW_LIGHT, fitOf, glowFor, piecePicture, type ArtManifest, type Light, type PlanEdge, type RegionMap, type TileBuilding } from '@co-mmo/shared';
import { makeLight, placeLight } from '../lights.ts';
import { PROJECTION } from '../projection.ts';
import { followFit, standing } from '../tile-stand.ts';
import type { TileBuildingView } from './tile-buildings.ts';
import { liftAt } from './floor-height.ts';
import { T, landmarkFeet, type BuildingView, type DrawnRegion, type Lamp } from './types.ts';

/** A point on a landmark's picture, moved as its fit moves the picture (standOnTiles). */
function followPicture(scene: Phaser.Scene, l: RegionMap['landmarks'][number], ox: number, oy: number, point: { x: number; y: number }, art: ArtManifest): { x: number; y: number } {
  const fit = fitOf(l.asset);
  if (!fit) return point;
  const pic = piecePicture(l);
  const frame = scene.textures.getFrame(l.asset);
  const tiles = { left: ox + pic.left, top: oy + pic.top, right: ox + pic.left + pic.width, bottom: oy + pic.top + pic.height };
  return followFit(point, standing(tiles, { width: frame.width, height: frame.height }, art[l.asset]?.view === 'isometric'), fit);
}

/** Lights for a region's fires, lanterns and shrines, the lights the editor stood on their own, and its buildings' windows. */
export function placeLamps(scene: Phaser.Scene, map: RegionMap, ox: number, oy: number, views: BuildingView[], tiles: TileBuildingView[], art: ArtManifest = {}): Lamp[] {
  const lamps: Lamp[] = [];
  const add = (light: Light, x: number, y: number, window: boolean, floor: number, tile: { x: number; y: number }) => {
    const lit = makeLight(scene, light);
    if (lit) lamps.push({ lit, x, y, window, floor, tile });
  };
  for (const l of map.landmarks) {
    const glow = glowFor(l.asset);
    if (!glow) continue;
    // The flame sits a little above where the piece stands, or where the Art
    // Studio set it; it moves with the picture when the picture is fitted.
    const feet = landmarkFeet(l, ox, oy);
    const at = PROJECTION.toScreen(feet.x, feet.y);
    const floor = l.floor ?? 0;
    const home = { x: at.x + glow.at[0], y: at.y - GLOW_LIFT + glow.at[1] };
    const placed = scene.textures.exists(l.asset) ? followPicture(scene, l, ox, oy, home, art) : home;
    add(glow.light, placed.x, placed.y - liftAt(map, l.x, l.y - 0.01, floor), false, floor, { x: Math.floor(l.x), y: Math.floor(l.y - 0.01) });
  }
  // Lights the world editor stood on their own.
  for (const l of map.lights ?? []) {
    const at = PROJECTION.toScreen(ox + l.x, oy + l.y);
    add(l.light, at.x, at.y - liftAt(map, l.x, l.y, l.floor) - T * 0.6, false, l.floor, { x: Math.floor(l.x), y: Math.floor(l.y) });
  }
  for (const v of views) {
    if (!v.outside.length) continue;
    const b = v.building;
    const at = PROJECTION.toScreen(ox + b.x + b.width / 2, oy + b.y + b.height);
    add(WINDOW_LIGHT, at.x, at.y - T * 0.8, true, 0, { x: b.door.x, y: b.door.y });
  }
  for (const v of tiles) {
    const lit = frontOpening(v.building);
    if (!lit) continue;
    const [x, y, side] = lit;
    const at = side === 'south' ? PROJECTION.toScreen(ox + x + 0.5, oy + y + 1) : PROJECTION.toScreen(ox + x + 1, oy + y + 0.5);
    add(WINDOW_LIGHT, at.x, at.y - T * 0.8, true, 0, { x, y });
  }
  return lamps;
}

/** The door or window its light falls out of: the first on a wall facing the camera, a door before a window. */
function frontOpening(b: TileBuilding): PlanEdge | undefined {
  const { doors = [], windows = [] } = b.storeys[0]!;
  return [...doors, ...windows].find(([, , side]) => side === 'south' || side === 'east');
}

/** Burns the world's lamps for this frame: brighter after dark, windows only then. */
export function lightLamps(scene: Phaser.Scene, drawn: Map<string, DrawnRegion>, dark: number): void {
  for (const region of drawn.values()) {
    for (const lamp of region.lamps) {
      placeLight(lamp.lit, lamp.x, lamp.y, scene.time.now, !lamp.hidden && (!lamp.window || dark > 0), dark);
      if (lamp.window) lamp.lit.point.intensity *= dark;
    }
  }
}
