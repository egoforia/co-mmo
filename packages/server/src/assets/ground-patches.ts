import sharp from 'sharp';
import { patchIds } from '@co-mmo/shared';
import { removeKeyBackground } from './postprocess.ts';
import type { KitAsset } from './kit.ts';

// Flat ground patches (docs/ground-and-water.md, Breaking up the repeat):
// painted together on one key-colour sheet in a grid, then cut apart, each
// keyed out, trimmed and fitted to one tile, seen from above as the ground
// is. The game lays them flat on the diamond grid and scatters them by seed.

/** The size each patch is shipped at: one tile, seen from above. */
export const PATCH_SIZE = 128;

/** Cuts a painted patch sheet (`cols` by `rows`) into its patches, each see-through around it and fitted, centred, into one tile. */
export async function cutPatches(sheet: Buffer, grid: { cols: number; rows: number }): Promise<Buffer[]> {
  const { png } = await removeKeyBackground(sheet, undefined, { holes: true });
  const { width = 0, height = 0 } = await sharp(png).metadata();
  const [cw, ch] = [Math.floor(width / grid.cols), Math.floor(height / grid.rows)];
  const out: Buffer[] = [];
  for (let r = 0; r < grid.rows; r++) {
    for (let c = 0; c < grid.cols; c++) {
      const cell = await sharp(png).extract({ left: c * cw, top: r * ch, width: cw, height: ch }).png().toBuffer();
      // A cell the model left empty is skipped, so the patch numbers follow what was painted.
      const { channels } = await sharp(cell).stats();
      if ((channels[3]?.max ?? 0) === 0) continue;
      const trimmed = await sharp(cell).trim({ threshold: 1 }).png().toBuffer();
      out.push(await sharp(trimmed)
        .resize(PATCH_SIZE, PATCH_SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
        .png()
        .toBuffer());
    }
  }
  return out;
}

/** The ids a kit piece is shipped under: a patch sheet (`<ground>-patches`) as its patches, anything else as itself. */
export function shippedIds(asset: Pick<KitAsset, 'id' | 'patches'>, painted = asset.patches ? asset.patches.cols * asset.patches.rows : 1): string[] {
  return asset.patches ? patchIds(asset.id.replace(/-patches$/, ''), painted) : [asset.id];
}
