import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { TILE_PIECE_FILES, buildingKit, buildingPieces, type TilePieceSheet } from '@co-mmo/shared';
import { KitSheets } from '../src/assets/building-kit/kit-sheets.ts';
import type { Texture } from '../src/assets/building-kit/raster.ts';
import { bakeLook } from '../src/assets/building-pieces/bake.ts';
import { decodeSheet } from '../src/assets/building-pieces/compose.ts';
import { PieceLibrary } from '../src/assets/building-pieces/library.ts';
import { KIT_COLOUR, writeLook } from '../src/assets/building-pieces/sheet.ts';
import { worldHouses } from '../src/assets/building-pieces/world-houses.ts';
import { paintedTextures } from '../src/assets/tile-pieces/painted.ts';
import { TileRepainter } from '../src/assets/tile-pieces/repaint.ts';
import { STYLE } from '../src/assets/style-profile.ts';
import { start } from './helpers.ts';

// Tile pieces wear the paint a look's houses already have: read back from the
// painted sheet onto the kit's textures.

const look = 'timber-cottage';
const flat = (r: number, g: number, b: number): Texture => ({ w: 2, h: 2, rgb: Float32Array.from([r, g, b, r, g, b, r, g, b, r, g, b]) });

describe('the paint of a look', () => {
  it('is read back onto the textures it was painted over', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'tile-paint-'));
    try {
      // Every texture a grey of its own; then a painter turns all of them the other way round.
      const names = buildingKit.KIT_TEXTURES;
      const textures = Object.fromEntries(names.map((t, i) => [t, flat(0.2 + i * 0.07, 0.3, 0.5)]));
      const houses = worldHouses().get(look)!.filter((h) => h.key.startsWith('timber-cottage-4x5'));
      const tiles = buildingKit.TILE;
      const pieces = await writeLook(dir, look, bakeLook(houses, { textures, tiles, ss: 1 }));
      const kit = (await decodeSheet(join(dir, buildingPieces.PIECE_FILES.colour)))!;
      const painted = { ...kit, data: kit.data.map((v, i) => (i % 4 === 3 ? v : 255 - v)) };
      const read = paintedTextures({ pieces, painted, kit, houses, textures, tiles });
      for (const [i, tex] of names.entries()) {
        const got = read[`${tex}@south`];
        if (!got) continue;
        // Near its painted colour; edges blend with what stood beside them, and each wall keeps its own light.
        const mid = (Math.floor(got.h / 2) * got.w + Math.floor(got.w / 2)) * 3;
        expect(Math.abs(got.rgb[mid]! - (0.8 - i * 0.07)), tex).toBeLessThan(0.08);
        expect(Math.abs(got.rgb[mid + 1]! - 0.7), tex).toBeLessThan(0.08);
      }
      expect(Object.keys(read)).toEqual(expect.arrayContaining(['panel@south', 'plaster@east', 'roof@up']));
      // Paint that is only the kit's own colours is no paint.
      expect(paintedTextures({ pieces, painted: kit, kit, houses, textures, tiles })).toEqual({});
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('follows the Owner\'s own paint, until the pieces themselves change', async () => {
    const shippedDir = resolve(import.meta.dirname, '../../../assets/building-pieces');
    const bakedDir = await mkdtemp(join(tmpdir(), 'tile-follow-'));
    try {
      // The Owner's copy of the look with nothing painted: its colours are the kit's.
      const F = buildingPieces.PIECE_FILES;
      const own = join(bakedDir, look);
      await mkdir(own);
      for (const file of [F.index, F.normal, F.glow, KIT_COLOUR]) await copyFile(join(shippedDir, look, file), join(own, file));
      await copyFile(join(own, KIT_COLOUR), join(own, F.colour));
      const pieces = new PieceLibrary({ shippedDir, bakedDir, url: '/building-pieces' });
      const shown = async () => (await pieces.overview(new Map())).find((l) => l.look === look)!.tiles!;
      const before = await shown();
      const sheets = new KitSheets({ shippedDir: resolve(import.meta.dirname, '../../../assets/kit-sheets'), dir: join(bakedDir, 'none'), style: STYLE.kitTextures });
      expect(await new TileRepainter({ pieces, sheets, dir: bakedDir, standing: () => new Map() }).repaint(look)).toBe(true);
      const after = await shown();
      expect(after.pieces).toBe(before.pieces);
      expect(after.sheet).not.toBe(before.sheet);
      // Pieces of another make no longer fit the game: the shipped ones are back.
      const index = JSON.parse(await readFile(join(own, TILE_PIECE_FILES.index), 'utf8')) as TilePieceSheet;
      await writeFile(join(own, TILE_PIECE_FILES.index), JSON.stringify({ ...index, pieces: { pillar: index.pieces.pillar } }));
      pieces.forget(look);
      expect(await shown()).toEqual(before);
    } finally {
      await rm(bakedDir, { recursive: true, force: true });
    }
  }, 120_000);

  it('is served with its pieces to the browser', async () => {
    const shipped = resolve(import.meta.dirname, '../../../assets/building-pieces');
    const { base } = await start({ buildingPieces: shipped });
    const index = (await (await fetch(`${base}/building-pieces/${look}/${TILE_PIECE_FILES.index}`)).json()) as TilePieceSheet;
    expect(index.look).toBe(look);
    const picture = await fetch(`${base}/building-pieces/${look}/${TILE_PIECE_FILES.colour}?v=${index.made}`);
    expect(picture.headers.get('cache-control')).toContain('immutable');
    const { width, height } = await sharp(Buffer.from(await picture.arrayBuffer())).metadata();
    expect({ width, height }).toEqual(index.sheet);
  });
});
