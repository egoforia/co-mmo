import { readFile } from 'node:fs/promises';
import type { ServerResponse } from 'node:http';
import { join } from 'node:path';
import { buildingKit, buildingPieces } from '@co-mmo/shared';
import { json, serveFile } from '../../http.ts';
import { decodeSheet, type Sheet } from './compose.ts';

type LookPieces = buildingPieces.LookPieces;

// The baked pieces of every look, as they ship in assets/building-pieces/
// (one folder per look: pieces.json and its three sheets). Read once and kept.

/** One look's pieces as the Art Studio lists them. */
export interface LookPiecesView {
  look: string;
  name: string;
  /** The colour sheet's URL. */
  sheet: string;
  pieces: number;
  places: number;
  houses: string[];
}

export interface PieceLibraryOptions {
  /** The shipped folder, `<dir>/<look>/pieces.json`. */
  shippedDir: string;
  /** The URL that folder is served at. */
  url: string;
}

/** Every look's baked pieces. */
export class PieceLibrary {
  private readonly looks = new Map<string, Promise<LookPieces | undefined>>();
  private readonly sheets = new Map<string, Promise<Sheet | undefined>>();

  constructor(private readonly options: PieceLibraryOptions) {}

  /** A look's pieces, or undefined when it has none baked (or they were baked by an older baker). */
  look(look: string): Promise<LookPieces | undefined> {
    let known = this.looks.get(look);
    if (!known) {
      known = readFile(join(this.options.shippedDir, look, buildingPieces.PIECE_FILES.index), 'utf8')
        .then((t) => JSON.parse(t) as LookPieces)
        .then((p) => (p.version === buildingPieces.PIECES_VERSION ? p : undefined), () => undefined);
      this.looks.set(look, known);
    }
    return known;
  }

  /** One of a look's three sheets decoded to straight RGBA, read once and kept. */
  sheet(look: string, map: 'colour' | 'normal' | 'glow'): Promise<Sheet | undefined> {
    const key = `${look}/${map}`;
    let known = this.sheets.get(key);
    if (!known) this.sheets.set(key, (known = decodeSheet(join(this.options.shippedDir, look, buildingPieces.PIECE_FILES[map]))));
    return known;
  }

  /** Serves `<url>/<look>/<file>`, one of a look's files; false when the path is not one. */
  async serve(path: string, res: ServerResponse): Promise<boolean> {
    if (!path.startsWith(`${this.options.url}/`)) return false;
    const [look, name] = path.slice(this.options.url.length + 1).split('/');
    const known = look && name && Object.hasOwn(buildingKit.KIT_LOOKS, look) && Object.values(buildingPieces.PIECE_FILES).includes(name as never);
    await (known ? serveFile(join(this.options.shippedDir, look, name), res) : json(res, 404, { error: 'not_found' }));
    return true;
  }

  /** Every look with pieces baked, for the Art Studio's Building pieces page. */
  async overview(): Promise<LookPiecesView[]> {
    const out: LookPiecesView[] = [];
    for (const [id, look] of Object.entries(buildingKit.KIT_LOOKS)) {
      const pieces = await this.look(id);
      if (!pieces) continue;
      const reuse = buildingPieces.pieceReuse(pieces);
      out.push({ look: id, name: look.name, sheet: `${this.options.url}/${id}/${buildingPieces.PIECE_FILES.colour}?v=${reuse.pieces}`, pieces: reuse.pieces, places: reuse.places, houses: Object.keys(pieces.houses) });
    }
    return out;
  }
}
