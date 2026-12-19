import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { buildingPieces, type buildingKit } from '@co-mmo/shared';
import { composeView } from './compose.ts';
import { drawExtras, rooftopZone, withRoom } from './extras.ts';
import type { PieceLibrary } from './library.ts';

type KitHouse = buildingKit.KitHouse;
type KitHouseInfo = buildingKit.KitHouseInfo;
type LookPieces = buildingPieces.LookPieces;

// Kit houses put together from their look's baked 2D pieces: each view's
// colour, normal and glow pictures composed from the sheets (plain 2D, no 3D
// code) and kept in the art folder, so the game stands them exactly as it
// stands the kit's own drawings. A house is composed again when its look's
// pieces change.

export interface PieceHousesOptions {
  /** Where composed houses are kept: `<dir>/<key>/` holds a house's pictures and its `house.json`. */
  dir: string;
  /** The URL `dir` is served at. */
  url: string;
  pieces: PieceLibrary;
}

/** A composed house as kept in its `house.json`: which pieces it was made from, and its views and frame. */
interface Kept {
  made: string;
  views: string[];
  frame: buildingPieces.PieceFrame;
  at: number;
}

const MAPS = [['', 'colour'], ['-normal', 'normal'], ['-glow', 'glow']] as const;

/** Every kit house the game shows from pieces. */
export class PieceHouses {
  private readonly kept = new Map<string, Promise<Kept | undefined>>();

  constructor(private readonly options: PieceHousesOptions) {}

  /** Whether a house's look has pieces baked for its shape. */
  async baked(house: KitHouse): Promise<boolean> {
    return Boolean((await this.options.pieces.look(house.look))?.houses[house.key]);
  }

  /** A house as the game is offered it, by its building's place in its region; undefined when its shape has no pieces baked. */
  async info(house: KitHouse, building: number): Promise<KitHouseInfo | undefined> {
    const look = await this.options.pieces.look(house.look);
    if (!look?.houses[house.key]) return undefined;
    const made = `${madeFrom(look)}:${(await this.options.pieces.made(house.look)) ?? ''}`;
    let kept = this.kept.get(house.key);
    if (!kept) this.kept.set(house.key, (kept = this.read(house.key)));
    let now = await kept;
    if (now?.made !== made) {
      const making = this.compose(house, look, made);
      this.kept.set(house.key, making);
      now = await making;
    }
    if (!now) return { building, key: house.key, status: 'failed', failed: ['Its pieces could not be put together.'] };
    const file = (name: string) => `${this.options.url}/${house.key}/${name}.png?v=${now.at}`;
    const views = Object.fromEntries(now.views.map((v) => [v, { picture: file(v), normal: file(`${v}-normal`), glow: file(`${v}-glow`) }]));
    return { building, key: house.key, status: 'ready', views, frame: now.frame };
  }

  /**
   * Composes, one after another, every given house not yet kept, so the
   * first player to see a house does not wait for it (and the server is not
   * busy composing just as a player arrives).
   */
  async warm(houses: Iterable<KitHouse>): Promise<void> {
    for (const house of houses) {
      await this.info(house, 0).catch(() => undefined);
      await new Promise((r) => setImmediate(r));
    }
  }

  private async read(key: string): Promise<Kept | undefined> {
    return readFile(join(this.options.dir, key, 'house.json'), 'utf8').then((t) => JSON.parse(t) as Kept, () => undefined);
  }

  /** Composes and saves every view's three pictures of one house. */
  private async compose(house: KitHouse, look: LookPieces, made: string): Promise<Kept | undefined> {
    const extras = await this.options.pieces.extras(house.look);
    // A look with rooftop extras gets room above every house for them.
    const layout = extras ? withRoom(look.houses[house.key]!, extras.index.room) : look.houses[house.key]!;
    const dir = join(this.options.dir, house.key);
    await mkdir(dir, { recursive: true });
    const { width, height } = layout.frame;
    let zone: Int32Array | undefined;
    for (const [suffix, map] of MAPS) {
      const sheet = await this.options.pieces.sheet(house.look, map);
      if (!sheet) return undefined;
      for (const view of Object.keys(layout.views)) {
        await new Promise((r) => setImmediate(r));
        const px = composeView(look, layout, view, sheet);
        if (extras && view === 'outside' && map !== 'glow') {
          if (map === 'colour') zone = rooftopZone(look, layout, view, px, sheet);
          if (zone) drawExtras(px, layout, view, extras.index, extras.sheet, map, zone);
        }
        await sharp(Buffer.from(px), { raw: { width, height, channels: 4 } }).png().toFile(join(dir, `${view}${suffix}.png`));
      }
    }
    const kept: Kept = { made, views: Object.keys(layout.views), frame: layout.frame, at: Date.now() };
    await writeFile(join(dir, 'house.json'), JSON.stringify(kept, null, 1));
    return kept;
  }
}

const MADE = new WeakMap<LookPieces, string>();

/** Names the pieces a look's houses are made from: composed houses are made again when this changes. */
function madeFrom(look: LookPieces): string {
  let made = MADE.get(look);
  if (!made) MADE.set(look, (made = createHash('sha1').update(JSON.stringify(look)).digest('hex').slice(0, 16)));
  return made;
}
