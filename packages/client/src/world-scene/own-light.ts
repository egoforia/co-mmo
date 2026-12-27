import type Phaser from 'phaser';
import { SELF_GLOW, inTileBuilding, nearBuilding, storeyAt, type RegionMap } from '@co-mmo/shared';
import { dropLight, makeLight, placeLight, type LitPoint } from '../lights.ts';
import { viewSpot } from './slopes.ts';
import type { Avatar, DrawnRegion } from './types.ts';

// The light that follows you: a faint glow at your feet after dark, so the
// ground around you stays readable away from lamps, and whether you stand
// inside a building, where the room's own steady light replaces the sky's
// (sky.ts, setIndoors).

/** True when (worldX, worldY) stands inside a building of one of the drawn `regions`, or on any floor above or below the ground but a mountain's, which stands under the sky. */
export function indoorsAt(regions: Iterable<Pick<DrawnRegion, 'buildings' | 'tileBuildings' | 'map'>>, worldX: number, worldY: number, floor: number): boolean {
  if (floor !== 0) return ![...regions].some((r) => onMountain(r.map, worldX, worldY, floor));
  for (const r of regions) {
    if (r.buildings.some((v) => nearBuilding(v.building, worldX - v.ox, worldY - v.oy, 0))) return true;
    if (r.tileBuildings.some((v) => inTileBuilding(v.building, worldX - v.ox, worldY - v.oy))) return true;
  }
  return false;
}

/** True when a world spot of a floor is on a mountain of this land (floors/mountains.ts), or on a ramp up to it. */
function onMountain(map: RegionMap, worldX: number, worldY: number, floor: number): boolean {
  const at = viewSpot(map, { x: worldX - map.def.at.x * map.width, y: worldY - map.def.at.y * map.height }, floor);
  return storeyAt(map, Math.floor(at.x), Math.floor(at.y), floor)?.mountain !== undefined;
}

/** The faint glow around your own character after dark; nothing by day or without WebGL. */
export class OwnGlow {
  private lit?: LitPoint;

  constructor(private readonly scene: Phaser.Scene) {
    this.lit = makeLight(scene, SELF_GLOW);
    scene.events.once('shutdown', () => dropLight(scene, this.lit));
  }

  /** Keeps the glow at `me`'s feet, as bright as it is dark (0 day to 1 night) times the Owner's `share` (0 puts it out). */
  place(me: Avatar | undefined, dark: number, share = 1): void {
    if (!this.lit || !me) return;
    placeLight(this.lit, me.body.x, me.body.y, this.scene.time.now, me.body.visible && dark > 0 && share > 0, dark);
    this.lit.point.intensity *= dark * share;
  }
}
