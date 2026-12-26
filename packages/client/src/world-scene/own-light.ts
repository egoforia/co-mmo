import type Phaser from 'phaser';
import { SELF_GLOW, inTileBuilding, nearBuilding } from '@co-mmo/shared';
import { dropLight, makeLight, placeLight, type LitPoint } from '../lights.ts';
import type { Avatar, DrawnRegion } from './types.ts';

// The light that follows you: a faint glow at your feet after dark, so the
// ground around you stays readable away from lamps, and whether you stand
// inside a building, where the room's own steady light replaces the sky's
// (sky.ts, setIndoors).

/** True when (worldX, worldY) stands inside a building of one of the drawn `regions`, or on any floor above or below the ground. */
export function indoorsAt(regions: Iterable<Pick<DrawnRegion, 'buildings' | 'tileBuildings'>>, worldX: number, worldY: number, floor: number): boolean {
  if (floor !== 0) return true;
  for (const r of regions) {
    if (r.buildings.some((v) => nearBuilding(v.building, worldX - v.ox, worldY - v.oy, 0))) return true;
    if (r.tileBuildings.some((v) => inTileBuilding(v.building, worldX - v.ox, worldY - v.oy))) return true;
  }
  return false;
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
