import { buildingPieces, type buildingKit } from '@co-mmo/shared';
import { offThread } from '../building-kit/off-thread.ts';
import type { Texture } from '../building-kit/raster.ts';
import { bakeLook } from './bake.ts';
import { writeLook } from './sheet.ts';

// The Owner's "Bake" button: one look's houses, as they stand in the world
// now (new kit buildings from the world editor included), cut into pieces
// with the look's sheets, and written where they win over the shipped ones.

/** One look to bake: its houses and textures, and the folder to write to. */
export interface BakeJob {
  look: string;
  houses: buildingKit.KitHouse[];
  textures: Record<string, Texture>;
  tiles: buildingKit.TileSizes;
  dir: string;
}

/** What a bake made, and which houses it left out, with why. */
export interface BakeResult {
  houses: number;
  pieces: number;
  places: number;
  failed: Record<string, string[]>;
}

/** Bakes and writes a look in this thread. */
export async function bakeAndWrite(job: BakeJob): Promise<BakeResult> {
  const baked = bakeLook(job.houses, { textures: job.textures, tiles: job.tiles });
  const index = await writeLook(job.dir, job.look, baked);
  const { pieces, places } = buildingPieces.pieceReuse(index);
  return { houses: Object.keys(baked.houses).length, pieces, places, failed: baked.failed };
}

/** Bakes and writes a look in a worker thread. */
export function bakeOffThread(job: BakeJob): Promise<BakeResult> {
  return offThread(new URL('./bake-worker.ts', import.meta.url), job, () => bakeAndWrite(job));
}
