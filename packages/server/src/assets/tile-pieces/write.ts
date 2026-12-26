import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { TILE_PIECE_FILES, buildingPieces, type SheetPiece, type TilePieceSheet, type buildingKit } from '@co-mmo/shared';
import type { Texture } from '../building-kit/raster.ts';
import { decodeSheet } from '../building-pieces/compose.ts';
import { KIT_COLOUR, packPieces } from '../building-pieces/sheet.ts';
import { bakeTilePieces, type BakedTilePiece } from './bake.ts';
import { paintedTextures } from './painted.ts';

// A look's tile pieces written beside its houses' pieces, in the paint those
// houses already have.

/** What a look's tile pieces are made from: its folder of house pieces, where they go too, and its kit textures and houses. */
export interface TileLook {
  look: string;
  dir: string;
  textures: Record<string, Texture>;
  tiles: buildingKit.TileSizes;
  houses: buildingKit.KitHouse[];
}

/** The textures a look's houses were painted in; none when they still wear the kit's own colours. */
async function paintOf({ dir, houses, textures, tiles }: TileLook): Promise<Record<string, Texture>> {
  const { PIECE_FILES: F } = buildingPieces;
  const [painted, kit] = [await decodeSheet(join(dir, F.colour)), await decodeSheet(join(dir, KIT_COLOUR))];
  if (!painted || !kit) return {};
  const pieces = JSON.parse(await readFile(join(dir, F.index), 'utf8')) as buildingPieces.LookPieces;
  return paintedTextures({ pieces, painted, kit, houses, textures, tiles });
}

/** Bakes and writes one look's tile pieces. */
export async function writeTilePieces(look: TileLook): Promise<TilePieceSheet> {
  const textures = { ...look.textures, ...(await paintOf(look)) };
  return writeSheets(look.look, look.dir, bakeTilePieces({ textures, tiles: look.tiles }));
}

/** Packs baked pieces into their three sheets and the index. */
async function writeSheets(look: string, dir: string, baked: BakedTilePiece[]): Promise<TilePieceSheet> {
  const { at, width, height } = packPieces(baked);
  const made = createHash('sha1');
  await mkdir(dir, { recursive: true });
  for (const map of ['colour', 'normal', 'glow'] as const) {
    const sheet = new Uint8Array(width * height * 4);
    baked.forEach((p, i) => {
      for (let row = 0; row < p.h; row++) sheet.set(p[map].subarray(row * p.w * 4, (row + 1) * p.w * 4), ((at[i]!.y + row) * width + at[i]!.x) * 4);
    });
    made.update(sheet);
    await sharp(Buffer.from(sheet), { raw: { width, height, channels: 4 } }).webp({ lossless: true }).toFile(join(dir, TILE_PIECE_FILES[map]));
  }
  const pieces = Object.fromEntries(baked.map((p, i): [string, SheetPiece] => [p.name, [at[i]!.x, at[i]!.y, p.w, p.h, ...p.pin]]));
  const index: TilePieceSheet = { look, made: made.digest('hex').slice(0, 10), sheet: { width, height }, pieces };
  await writeFile(join(dir, TILE_PIECE_FILES.index), `${JSON.stringify(index)}\n`);
  return index;
}
