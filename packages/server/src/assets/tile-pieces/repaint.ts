import { join } from 'node:path';
import type { buildingKit } from '@co-mmo/shared';
import type { KitSheets } from '../building-kit/kit-sheets.ts';
import { offThread } from '../building-kit/off-thread.ts';
import type { PieceLibrary } from '../building-pieces/library.ts';
import { worldHouses } from '../building-pieces/world-houses.ts';
import { writeTilePieces, type TileLook } from './write.ts';

// When the Owner paints a look on the Building pieces page, buildings drawn
// tile by tile follow: their pieces are made again from the paint now on the
// look's houses, for free, beside the Owner's own copy of those.

export interface TileRepainterOptions {
  pieces: Pick<PieceLibrary, 'look' | 'forget'>;
  sheets: Pick<KitSheets, 'textures'>;
  /** The Owner's own looks: `<dir>/<look>/`. */
  dir: string;
  /** Every kit house standing in the world now, by its look. */
  standing(): Map<string, buildingKit.KitHouse[]>;
}

/** Makes a look's tile pieces again in its houses' paint, one look at a time. */
export class TileRepainter {
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly o: TileRepainterOptions) {}

  /** True once the look's tile pieces wear its houses' paint; false when its sheet is not painted yet. */
  repaint(look: string): Promise<boolean> {
    const next = this.last.then(() => this.make(look));
    this.last = next.catch(() => undefined);
    return next;
  }

  private async make(look: string): Promise<boolean> {
    const { textures, tiles, missing } = await this.o.sheets.textures(look);
    const pieces = await this.o.pieces.look(look);
    if (missing.length || !pieces) return false;
    // The paint is read off the houses the look was baked for, whether or not they all still stand.
    const known = [...(this.o.standing().get(look) ?? []), ...(worldHouses().get(look) ?? [])];
    const houses = known.filter((h, i) => pieces.houses[h.key] && known.findIndex((k) => k.key === h.key) === i);
    const job: TileLook = { look, dir: join(this.o.dir, look), textures, tiles, houses };
    await offThread(new URL('./repaint-worker.ts', import.meta.url), job, () => writeTilePieces(job));
    this.o.pieces.forget(look);
    return true;
  }
}
