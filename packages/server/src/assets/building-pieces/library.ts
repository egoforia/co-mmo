import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { TILE_PIECE_FILES, buildingKit, buildingPieces, type TilePieceSheet } from '@co-mmo/shared';
import { json, serveFile } from '../../http.ts';
import { decodeSheet, type Sheet } from './compose.ts';
import { EXTRA_FILES, type LookExtras } from './extras.ts';
import { paintOrder, type HouseToPaint } from './paint-look.ts';

type LookPieces = buildingPieces.LookPieces;
type KitHouse = buildingKit.KitHouse;

// The baked pieces of every look, as they ship in assets/building-pieces/
// (one folder per look: pieces.json and its three sheets). Read once and kept.

/** One look's pieces as the Art Studio lists them. */
export interface LookPiecesView {
  look: string;
  name: string;
  /** The colour sheet's URL, when it has pieces. */
  sheet?: string;
  pieces: number;
  places: number;
  houses: string[];
  /** Houses of this look standing in the world with no pieces yet. */
  missing: number;
  /** Whether these are the Owner's own bake rather than the shipped pieces. */
  own: boolean;
  /** The houses to paint the look on, in order, until every piece is painted. */
  paint: HouseToPaint[];
  /** The pieces of buildings drawn tile by tile in this look: their sheet's URL, and how many there are. */
  tiles?: { sheet: string; pieces: number };
}

export interface PieceLibraryOptions {
  /** The shipped folder, `<dir>/<look>/pieces.json`. */
  shippedDir: string;
  /** The URL that folder is served at. */
  url: string;
  /** Where the Owner's own bakes go (Art Studio, Building pieces page); a look baked here wins over the shipped one. */
  bakedDir?: string;
}

/** A look's pieces and the folder they were read from. */
export interface Found {
  dir: string;
  pieces: LookPieces;
  /** When the colour sheet was last written: a painted look changes colours, not pieces. */
  painted: number;
}

/** Every look's baked pieces. */
export class PieceLibrary {
  private readonly found = new Map<string, Promise<Found | undefined>>();
  private readonly tileSets = new Map<string, Promise<{ dir: string; index?: TilePieceSheet }>>();
  private readonly sheets = new Map<string, Promise<Sheet | undefined>>();
  private readonly extraSets = new Map<string, Promise<{ index: LookExtras; sheet: Sheet } | undefined>>();

  constructor(private readonly options: PieceLibraryOptions) {}

  /** A look's pieces, or undefined when it has none baked (or they were baked by an older baker). */
  async look(look: string): Promise<LookPieces | undefined> {
    return (await this.find(look))?.pieces;
  }

  /** Forgets what was read of a look, after it is baked again. */
  forget(look: string): void {
    this.found.delete(look);
    this.tileSets.delete(look);
    for (const map of ['colour', 'normal', 'glow']) this.sheets.delete(`${look}/${map}`);
    this.extraSets.delete(look);
  }

  /** A painted look's rooftop extras and their sheet, read once and kept; undefined when it has none. */
  extras(look: string): Promise<{ index: LookExtras; sheet: Sheet } | undefined> {
    let known = this.extraSets.get(look);
    if (!known) {
      known = this.find(look).then(async (f) => {
        if (!f) return undefined;
        const index = await readFile(join(f.dir, EXTRA_FILES.index), 'utf8').then((t) => JSON.parse(t) as LookExtras, () => undefined);
        const sheet = index && (await decodeSheet(join(f.dir, EXTRA_FILES.colour)));
        return index && sheet ? { index, sheet } : undefined;
      });
      this.extraSets.set(look, known);
    }
    return known;
  }

  /** One of a look's three sheets decoded to straight RGBA, read once and kept. */
  sheet(look: string, map: 'colour' | 'normal' | 'glow'): Promise<Sheet | undefined> {
    const key = `${look}/${map}`;
    let known = this.sheets.get(key);
    if (!known) this.sheets.set(key, (known = this.find(look).then((f) => (f ? decodeSheet(join(f.dir, buildingPieces.PIECE_FILES[map])) : undefined))));
    return known;
  }

  /** Names what a look's houses are made from now (its pieces and their colours): composed houses are made again when it changes. */
  async made(look: string): Promise<string | undefined> {
    const found = await this.find(look);
    return found && `${found.dir}:${found.painted}`;
  }

  /** A look's pieces and the folder they are read from, or undefined when it has none. */
  source(look: string): Promise<Found | undefined> {
    return this.find(look);
  }

  /** The folder a look's pieces are read from: the Owner's own bake first, then the shipped one. */
  private find(look: string): Promise<Found | undefined> {
    let known = this.found.get(look);
    if (!known) {
      const dirs = [this.options.bakedDir, this.options.shippedDir].filter((d): d is string => Boolean(d)).map((d) => join(d, look));
      known = (async () => {
        for (const dir of dirs) {
          const pieces = await readFile(join(dir, buildingPieces.PIECE_FILES.index), 'utf8').then((t) => JSON.parse(t) as LookPieces, () => undefined);
          if (pieces?.version !== buildingPieces.PIECES_VERSION) continue;
          const painted = await stat(join(dir, buildingPieces.PIECE_FILES.colour)).then((s) => s.mtimeMs, () => 0);
          return { dir, pieces, painted };
        }
        return undefined;
      })();
      this.found.set(look, known);
    }
    return known;
  }

  /**
   * A look's tile pieces and their folder: the Owner's repainted ones, as long
   * as they are the same pieces in the same places as the shipped ones. A game
   * update that changes the pieces brings the shipped ones back.
   */
  private tiles(look: string): Promise<{ dir: string; index?: TilePieceSheet }> {
    let known = this.tileSets.get(look);
    if (!known) {
      const read = (dir: string) => readFile(join(dir, TILE_PIECE_FILES.index), 'utf8').then((t) => JSON.parse(t) as TilePieceSheet, () => undefined);
      known = (async () => {
        const dir = join(this.options.shippedDir, look);
        const shipped = await read(dir);
        const own = this.options.bakedDir && join(this.options.bakedDir, look);
        const repainted = own ? await read(own) : undefined;
        if (own && repainted && (!shipped || JSON.stringify(repainted.pieces) === JSON.stringify(shipped.pieces))) return { dir: own, index: repainted };
        return { dir, ...(shipped ? { index: shipped } : {}) };
      })();
      this.tileSets.set(look, known);
    }
    return known;
  }

  /** Serves `<url>/<look>/<file>`, one of a look's files; false when the path is not one. */
  async serve(path: string, res: ServerResponse, req?: IncomingMessage): Promise<boolean> {
    if (!path.startsWith(`${this.options.url}/`)) return false;
    const [look, name] = path.slice(this.options.url.length + 1).split('/');
    if (look && Object.hasOwn(buildingKit.KIT_LOOKS, look) && Object.values(TILE_PIECE_FILES).includes(name as never)) {
      await serveFile(join((await this.tiles(look)).dir, name!), res, req);
      return true;
    }
    const known = look && name && Object.hasOwn(buildingKit.KIT_LOOKS, look) && Object.values(buildingPieces.PIECE_FILES).includes(name as never);
    const found = known ? await this.find(look) : undefined;
    await (found ? serveFile(join(found.dir, name!), res, req) : json(res, 404, { error: 'not_found' }));
    return true;
  }

  /** Every look with pieces baked or houses standing, for the Art Studio's Building pieces page. */
  async overview(standing: Map<string, KitHouse[]>): Promise<LookPiecesView[]> {
    const out: LookPiecesView[] = [];
    for (const [id, look] of Object.entries(buildingKit.KIT_LOOKS)) {
      const found = await this.find(id);
      const houses = standing.get(id) ?? [];
      if (!found && !houses.length) continue;
      const missing = houses.filter((h) => !found?.pieces.houses[h.key]).length;
      if (!found) {
        out.push({ look: id, name: look.name, pieces: 0, places: 0, houses: [], missing, own: false, paint: [] });
        continue;
      }
      const reuse = buildingPieces.pieceReuse(found.pieces);
      const sheet = `${this.options.url}/${id}/${buildingPieces.PIECE_FILES.colour}?v=${reuse.pieces}-${reuse.places}-${Math.round(found.painted)}`;
      const { index } = await this.tiles(id);
      const tiles = index && { sheet: `${this.options.url}/${id}/${TILE_PIECE_FILES.colour}?v=${index.made}`, pieces: Object.keys(index.pieces).length };
      out.push({ look: id, name: look.name, ...(tiles ? { tiles } : {}), sheet, pieces: reuse.pieces, places: reuse.places, houses: Object.keys(found.pieces.houses), missing, own: found.dir !== join(this.options.shippedDir, id), paint: paintOrder(found.pieces) });
    }
    return out;
  }
}
