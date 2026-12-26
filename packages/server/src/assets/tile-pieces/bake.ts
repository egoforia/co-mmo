import { buildingKit, tilePieceNames } from '@co-mmo/shared';
import { cutPiece, PieceCanvas, type PieceMaps } from '../building-pieces/cut.ts';
import { render, type Texture } from '../building-kit/raster.ts';

// Baking the pieces of buildings drawn tile by tile: every name's shape drawn
// by itself in one look's textures, once, so that any outline can be laid out
// from flat pictures. Nothing here ships with the game but the pictures.

/** One baked piece: its maps, and the pixel that goes on the corner of the grid it is pinned to. */
export interface BakedTilePiece extends PieceMaps {
  name: string;
  pin: [number, number];
}

/** What baking needs: the look's textures and tile sizes, the pixels per bay, and how much finer the drawing is before it is averaged down. */
export interface TileBakeOptions {
  textures: Record<string, Texture>;
  tiles: buildingKit.TileSizes;
  u?: number;
  ss?: number;
}

/** Bakes one piece by name. */
export function bakeTilePiece(name: string, { textures, tiles, u = 100, ss = 2 }: TileBakeOptions): BakedTilePiece {
  const { faces, pin } = buildingKit.tilePieceShape(name, tiles);
  const cv = new PieceCanvas(faces, u, ss, 4);
  const piece = cutPiece(render(faces, textures, cv));
  const at = cv.px(pin);
  return { ...piece, name, pin: [Math.round(at[0] / ss) - piece.x, Math.round(at[1] / ss) - piece.y] };
}

/** Bakes every piece of one look. */
export function bakeTilePieces(opts: TileBakeOptions): BakedTilePiece[] {
  return tilePieceNames().map((name) => bakeTilePiece(name, opts));
}
