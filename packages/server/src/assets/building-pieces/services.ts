import { resolve } from 'node:path';
import type { AiServices } from '../../ai/services.ts';
import type { Budget } from '../../budget.ts';
import type { World } from '../../world.ts';
import type { KitSheets } from '../building-kit/kit-sheets.ts';
import { TileRepainter } from '../tile-pieces/repaint.ts';
import { standingHouses } from './house-source.ts';
import { LookPainter } from './look-painter.ts';

// Everything the game and the Studio do with building pieces, made once by
// the app: the library of baked looks, the houses the game stands, the
// Owner's Bake button and the look painter.

export interface PieceServicesOptions {
  artDir: string;
  /** The shipped looks (assets/building-pieces); the art folder's own when missing. */
  shippedDir?: string;
  sheets: KitSheets;
  world: World;
  ai: AiServices;
  budget: Budget;
  kit3d: () => boolean;
}

/** The building-piece services, and how to close them. */
export function pieceServices(o: PieceServicesOptions) {
  const { pieces, baker, houses, close } = standingHouses({ artDir: o.artDir, shippedDir: o.shippedDir, sheets: o.sheets, world: o.world, kit3d: o.kit3d });
  const baked = resolve(o.artDir, 'building-pieces');
  const tiles = new TileRepainter({ pieces, sheets: o.sheets, dir: baked, standing: () => baker.standing() });
  const painter = new LookPainter({ pieces, ai: o.ai, budget: o.budget, paintings: resolve(o.artDir, 'piece-paintings'), url: '/wished-art/piece-paintings', baked, follow: (look) => tiles.repaint(look) });
  return { pieces, baker, painter, houses, close };
}
