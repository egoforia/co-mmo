import type Phaser from 'phaser';
import { TILE_PIECE_FILES, type SheetPiece, type TilePieceSheet } from '@co-mmo/shared';

// The pictures buildings drawn tile by tile are put together from: one sheet
// of pieces per look, shipped with the game (assets/building-pieces/<look>/).
// Each piece is a frame of its look's one texture, so a whole building draws
// from a single picture and no outline ever needs a picture of its own.

/** A look's pieces, loaded: their texture, whose frames are named by piece, and each one's size and pin. */
export interface LoadedPieces {
  texture: string;
  pieces: Record<string, SheetPiece>;
}

/** Loads each look's pieces once and remembers them, so a land drawn again stands its buildings in the same frame. */
export class TilePieceArt {
  private readonly loading = new Map<string, Promise<LoadedPieces | undefined>>();
  private readonly known = new Map<string, LoadedPieces>();

  constructor(private readonly scene: Phaser.Scene) {}

  /** A look's pieces when they have loaded before. */
  recall(look: string): LoadedPieces | undefined {
    return this.known.get(look);
  }

  /** A look's pieces, or undefined when they would not load; they may be asked for again then. */
  load(look: string): Promise<LoadedPieces | undefined> {
    let found = this.loading.get(look);
    if (!found) {
      found = this.fetch(look).catch(() => undefined);
      this.loading.set(look, found);
      void found.then((pieces) => {
        if (pieces) this.known.set(look, pieces);
        else this.loading.delete(look);
      });
    }
    return found;
  }

  private async fetch(look: string): Promise<LoadedPieces | undefined> {
    const from = `/building-pieces/${look}`;
    const res = await fetch(`${from}/${TILE_PIECE_FILES.index}`);
    if (!res.ok) return undefined;
    const { made, pieces } = (await res.json()) as TilePieceSheet;
    const texture = `tile-pieces-${look}-${made}`;
    const { textures } = this.scene;
    if (!textures.exists(texture)) {
      const [normal, colour] = await Promise.all([picture(`${from}/${TILE_PIECE_FILES.normal}?v=${made}`), picture(`${from}/${TILE_PIECE_FILES.colour}?v=${made}`)]);
      // The normal map goes first, so the light never works one out for the picture itself.
      if (!textures.exists(`${texture}-normal`)) textures.addImage(`${texture}-normal`, normal);
      const sheet = textures.addImage(texture, colour);
      for (const [name, [x, y, w, h]] of Object.entries(pieces)) sheet?.add(name, 0, x, y, w, h);
    }
    return { texture, pieces };
  }
}

/** A picture, once it can be drawn. */
async function picture(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
