// When a mountain (floors/mountains.ts in shared) is cut away: its tiers are
// open storeys drawn over everything on the floors under them, so a player
// in one of its tunnels, or behind it, would be hidden. Then every tier of
// that mountain above the player's floor goes, all together, and what shows
// is the rock-walled tunnels and the ground. Measured on the screen, column
// by column, so walking along its sides or in front of its cliffs keeps it.

import type { RegionMap, Storey } from '@co-mmo/shared';
import { PROJECTION } from '../projection.ts';
import { floorLift } from './depth.ts';

/** How tall a standing figure is on the screen, in pixels. */
const FIGURE_TALL = 150;

/**
 * True when a tier of the mountain `s` belongs to, above floor `mine`, covers
 * any of the figure standing at `shown` (in the land's tiles): its lifted top
 * over the figure, or the figure behind its front cliff and below its top.
 */
export function mountainHides(map: RegionMap, s: Storey, shown: { x: number; y: number }, mine: number): boolean {
  if (!s.mountain) return false;
  // Screen rows, in half a tile's height: a tile's top corner is at x + y, its bottom at x + y + 2.
  const unit = PROJECTION.ground.height / 2;
  const p = shown.x + shown.y;
  const column = shown.x - shown.y;
  const tall = FIGURE_TALL / unit;
  for (const tier of map.storeys) {
    if (tier.mountain !== s.mountain || tier.floor <= mine) continue;
    const lift = (floorLift(tier.floor) - floorLift(mine)) / unit;
    // The tier's tiles under the figure's column: a tile's middle stands at column tx - ty, a tile wide either side.
    let near = -Infinity;
    let far = Infinity;
    for (let ty = tier.y; ty < tier.y + tier.height; ty++) {
      const lo = Math.max(tier.x, Math.ceil(column + ty - 1));
      const hi = Math.min(tier.x + tier.width - 1, Math.floor(column + ty + 1));
      if (lo > hi) continue;
      far = Math.min(far, lo + ty);
      near = Math.max(near, hi + ty);
    }
    if (near === -Infinity) continue;
    const top = far - lift;
    const front = near + 2;
    if (p <= top) continue;
    if (p < front || p - tall < front - lift) return true;
  }
  return false;
}
