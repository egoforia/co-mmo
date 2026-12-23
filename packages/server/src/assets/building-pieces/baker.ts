import { buildingKit } from '@co-mmo/shared';
import type { World } from '../../world.ts';
import type { KitSheets } from '../building-kit/kit-sheets.ts';
import { bakeOffThread, type BakeResult } from './bake-job.ts';
import type { PieceLibrary } from './library.ts';

type KitHouse = buildingKit.KitHouse;

// Bakes a look's houses on the Owner's word (Art Studio, Building pieces
// page), one look at a time, into the art folder, where they win over the
// shipped pieces. The houses standing in the game are put together again.

export interface PieceBakerOptions {
  pieces: PieceLibrary;
  sheets: KitSheets;
  world: World;
  /** Where bakes are written: `<dir>/<look>/`. */
  dir: string;
}

/** The Owner's bakes. */
export class PieceBaker {
  /** The look being baked, if one is. */
  baking: string | undefined;

  constructor(private readonly options: PieceBakerOptions) {}

  /** Every kit house standing in the world now, each shape once, by its look. */
  standing(): Map<string, KitHouse[]> {
    const byLook = new Map<string, KitHouse[]>();
    const seen = new Set<string>();
    for (const region of this.options.world.regions.values()) {
      for (const b of region.map.buildings) {
        const house = buildingKit.kitHouse(b);
        if (!house || seen.has(house.key)) continue;
        seen.add(house.key);
        byLook.set(house.look, [...(byLook.get(house.look) ?? []), house]);
      }
    }
    return byLook;
  }

  /** Bakes one look; a sentence instead when it cannot be baked now. */
  async bake(look: string): Promise<BakeResult | string> {
    if (this.baking) return `${this.baking} is being baked. Try again when it is done.`;
    const houses = this.standing().get(look);
    if (!houses?.length) return 'No house of that look stands in the world.';
    const { textures, tiles, missing } = await this.options.sheets.textures(look);
    if (missing.length) return `Its sheet has no ${missing.join(', ')} painted yet.`;
    this.baking = look;
    try {
      const result = await bakeOffThread({ look, houses, textures, tiles, dir: `${this.options.dir}/${look}` });
      this.options.pieces.forget(look);
      return result;
    } finally {
      this.baking = undefined;
    }
  }
}
