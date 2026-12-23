import sharp from 'sharp';
import { buildingPieces } from '@co-mmo/shared';

type LookPieces = buildingPieces.LookPieces;
type HouseLayout = buildingPieces.HouseLayout;

// A house's view made from its look's pieces: each piece copied from the
// sheet to its place in the frame. Pieces come from cells that split the
// picture between them, so a pixel on the edge of two cells is part covered
// by each; adding their covered colours (not laying one over the other) puts
// back the whole pixel, with no seam. Plain 2D: no 3D code is needed here.

/** One sheet's pixels: straight RGBA, rows from the top. */
export interface Sheet {
  width: number;
  height: number;
  data: Uint8Array;
}

/** One view of a house as straight RGBA in its frame, put together from a sheet (colour, normal or glow) and the view's placements. */
export function composeView(look: LookPieces, house: HouseLayout, view: string, sheet: Sheet): Uint8Array {
  const { width: W, height: H } = house.frame;
  // Covered colour (colour times coverage) and coverage, added up per pixel.
  const sum = new Float32Array(W * H * 4);
  for (const [index, px, py] of house.views[view] ?? []) {
    const p = look.pieces[index];
    if (!p) continue;
    for (let y = 0; y < p.h; y++) {
      const fy = py + y;
      if (fy < 0 || fy >= H) continue;
      for (let x = 0; x < p.w; x++) {
        const fx = px + x;
        if (fx < 0 || fx >= W) continue;
        const s = ((p.y + y) * sheet.width + p.x + x) * 4;
        const a = sheet.data[s + 3]!;
        if (!a) continue;
        const d = (fy * W + fx) * 4;
        for (let c = 0; c < 3; c++) sum[d + c]! += sheet.data[s + c]! * a;
        sum[d + 3]! += a;
      }
    }
  }
  const out = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    const a = sum[i * 4 + 3]!;
    if (!a) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(sum[i * 4 + c]! / a);
    out[i * 4 + 3] = Math.min(255, Math.round(a));
  }
  return out;
}

/** A sheet decoded to straight RGBA. */
export async function decodeSheet(file: string): Promise<Sheet | undefined> {
  try {
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { width: info.width, height: info.height, data: new Uint8Array(data.buffer, data.byteOffset, data.length) };
  } catch {
    return undefined;
  }
}
