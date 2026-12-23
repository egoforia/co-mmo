// Which chunks of ground and scenery a land drawn again can keep (redraw.ts):
// those whose tiles the change did not touch.

import { CHUNK, type DrawnRegion } from './types.ts';

/** Whether a chunk's tiles are the same in both drawings: then it would be drawn the same. */
function sameChunk(old: DrawnRegion, fresh: DrawnRegion, x0: number, y0: number): boolean {
  const { width, height } = fresh.map;
  for (let y = y0; y < Math.min(y0 + CHUNK, height); y++) {
    const [was, now] = [old.ground[y], fresh.ground[y]];
    for (let x = x0; x < Math.min(x0 + CHUNK, width); x++) {
      const i = y * width + x;
      if (old.map.tiles[i] !== fresh.map.tiles[i] || was?.[x] !== now?.[x]) return false;
    }
  }
  return true;
}

/**
 * Moves the chunks a new drawing of the same land would draw the same from
 * `old` to `fresh`, so letting go of `old` leaves them standing. A chunk
 * draws only its own tiles in the land's biome, so it is kept when those
 * are unchanged. Gives how many were kept.
 */
export function keepChunks(old: DrawnRegion, fresh: DrawnRegion): number {
  const [a, b] = [old.map, fresh.map];
  if (a.def.id !== b.def.id || a.def.biome !== b.def.biome || a.width !== b.width || a.height !== b.height) return 0;
  const across = Math.ceil(b.width / CHUNK);
  let kept = 0;
  for (const [index, chunk] of old.chunks) {
    if (!sameChunk(old, fresh, (index % across) * CHUNK, Math.floor(index / across) * CHUNK)) continue;
    fresh.chunks.set(index, chunk);
    old.chunks.delete(index);
    kept++;
  }
  return kept;
}
