import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { buildingPieces } from '@co-mmo/shared';
import type { BakedLook } from './bake.ts';
import { EXTRA_FILES } from './extras.ts';

type LookPieces = buildingPieces.LookPieces;

// A look's pieces packed into three sheets (colour, the way each pixel faces,
// and what shines by itself) with one index, as they ship in
// assets/building-pieces/<look>/.

/** Widest a sheet grows before pieces start a new row. */
const SHEET_W = 2048;
/** Empty pixels round each piece, so a picture sampled at its edge never takes a neighbour's colour. */
const GAP = 2;

/** Packs pieces into rows, tallest first; returns each piece's place and the sheet size. */
export function packPieces(sizes: { w: number; h: number }[]): { at: { x: number; y: number }[]; width: number; height: number } {
  const order = sizes.map((_, i) => i).sort((a, b) => sizes[b]!.h - sizes[a]!.h || sizes[b]!.w - sizes[a]!.w);
  const at: { x: number; y: number }[] = new Array<{ x: number; y: number }>(sizes.length);
  let [x, y, row, width] = [GAP, GAP, 0, 0];
  for (const i of order) {
    const { w, h } = sizes[i]!;
    if (x + w + GAP > SHEET_W && x > GAP) [x, y, row] = [GAP, y + row + GAP, 0];
    at[i] = { x, y };
    x += w + GAP;
    row = Math.max(row, h);
    width = Math.max(width, x);
  }
  return { at, width: Math.max(width, 1), height: Math.max(y + row + GAP, 1) };
}

/** The kit's own colour sheet, kept beside a look whose colours were painted (look-painter.ts). */
export const KIT_COLOUR = 'pieces-kit.png';

/**
 * Writes a baked look as its index and three sheets into `dir`. When the bake
 * gives the same pieces in the same places as the painted look already there,
 * the painted colours still fit: they and the rooftop extras stay, and only
 * the kit's own colours beside them are renewed.
 */
export async function writeLook(dir: string, look: string, baked: BakedLook): Promise<LookPieces> {
  const { at, width, height } = packPieces(baked.pieces);
  const sheets = { colour: new Uint8Array(width * height * 4), normal: new Uint8Array(width * height * 4), glow: new Uint8Array(width * height * 4) };
  baked.pieces.forEach((p, i) => {
    const { x, y } = at[i]!;
    for (const map of ['colour', 'normal', 'glow'] as const) {
      for (let row = 0; row < p.h; row++) sheets[map].set(p[map].subarray(row * p.w * 4, (row + 1) * p.w * 4), ((y + row) * width + x) * 4);
    }
  });
  const index: LookPieces = {
    version: buildingPieces.PIECES_VERSION,
    look,
    u: Object.values(baked.houses)[0]?.frame.u ?? buildingPieces.PIECE_U,
    sheet: { width, height },
    pieces: baked.pieces.map((p, i) => ({ ...at[i]!, w: p.w, h: p.h, uses: p.uses })),
    houses: baked.houses,
  };
  await mkdir(dir, { recursive: true });
  const { PIECE_FILES: F } = buildingPieces;
  const text = `${JSON.stringify(index)}\n`;
  const painted = (await readFile(join(dir, F.index), 'utf8').catch(() => '')) === text && (await stat(join(dir, KIT_COLOUR)).then(() => true, () => false));
  for (const [map, file] of [['colour', painted ? KIT_COLOUR : F.colour], ['normal', F.normal], ['glow', F.glow]] as const) {
    await sharp(Buffer.from(sheets[map]), { raw: { width, height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(join(dir, file));
  }
  await writeFile(join(dir, F.index), text);
  // New pieces are the kit's colours again: any painted look was made for the old ones.
  if (!painted) for (const file of [KIT_COLOUR, ...Object.values(EXTRA_FILES)]) await rm(join(dir, file), { force: true });
  return index;
}
