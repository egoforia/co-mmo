// A player's upkeep each tick: health and energy coming back, leaving by an edge or into the next cell, and being freed when wedged (region.ts).
import { TICK_SECONDS, anchorNear, collides, energyPerSecond, maxEnergy, maxHp, openTile, outsideSide, regenPerSecond, stairwayAt, type RegionMap } from '@co-mmo/shared';
import type { PlayerState } from './state.ts';
import type { Cell, Departure } from './types.ts';

/** Health starts coming back this long after the last hit taken. */
const REGEN_DELAY_MS = 5000;
/** How far past its border a player walks before the next cell takes them, so nobody flickers between two. */
const CELL_MARGIN = 1;

/** One tick of health (after a quiet spell) and energy coming back, for the living. */
export function regenerate(p: PlayerState, now: number): void {
  const max = maxHp(p.character);
  if (p.character.hp > 0 && p.character.hp < max && now - p.lastHurt >= REGEN_DELAY_MS) {
    p.character.hp = Math.min(max, p.character.hp + regenPerSecond(p.character) * TICK_SECONDS);
  }
  const maxE = maxEnergy(p.character);
  if (p.character.hp > 0 && p.character.energy < maxE) {
    p.character.energy = Math.min(maxE, p.character.energy + energyPerSecond(p.character) * TICK_SECONDS);
  }
}

/** Where a player standing off an open edge, or past a cell border, goes next; undefined while they stay. */
export function leavingBy(map: RegionMap, cell: Cell | undefined, p: PlayerState): Departure | undefined {
  const side = outsideSide(map, p.x, p.y);
  if (side) return { id: p.info.id, side };
  if (cell && cell.index > 0 && p.x < cell.x0 - CELL_MARGIN) return { id: p.info.id, cell: cell.index - 1 };
  if (cell && cell.index < cell.count - 1 && p.x >= cell.x1 + CELL_MARGIN) return { id: p.info.id, cell: cell.index + 1 };
  return undefined;
}

/**
 * True while a player steps from open floor onto a ramp's head: there is no
 * floor under it (floors/ramps.ts), so they touch thin air on the way, but the
 * step ends on the ramp.
 */
function ontoRamp(map: RegionMap, p: PlayerState): boolean {
  if (!p.to || Math.hypot(p.to.tx + 0.5 - p.x, p.to.ty + 0.5 - p.y) > 1.5) return false;
  const way = stairwayAt(map, p.to.tx + 0.5, p.to.ty + 0.5, p.floor);
  const on = anchorNear(p.x, p.y);
  return way?.kind === 'ramp' && openTile(map, on.tx, on.ty, p.floor);
}

/** Moves a player standing inside something solid to the nearest open spot; true when they were moved. */
export function freeWedged(map: RegionMap, p: PlayerState): boolean {
  if (!collides(map, p.x, p.y, p.floor) || ontoRamp(map, p)) return false;
  const free = nearestOpen(map, p.x, p.y, p.floor) ?? (p.floor === 0 ? { ...map.spawn } : undefined);
  if (!free) return false;
  p.x = free.x;
  p.y = free.y;
  p.to = undefined;
  return true;
}

/** The open spot nearest (x, y), within a few tiles, at the middle of a tile. */
export function nearestOpen(map: RegionMap, x: number, y: number, floor = 0): { x: number; y: number } | undefined {
  for (let r = 1; r <= 4; r++) {
    let best: { x: number; y: number; d: number } | undefined;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const spot = { x: Math.floor(x) + dx + 0.5, y: Math.floor(y) + dy + 0.5 };
        const d = Math.hypot(spot.x - x, spot.y - y);
        if (d > r || outsideSide(map, spot.x, spot.y) || collides(map, spot.x, spot.y, floor)) continue;
        if (!best || d < best.d) best = { ...spot, d };
      }
    }
    if (best) return { x: best.x, y: best.y };
  }
  return undefined;
}
