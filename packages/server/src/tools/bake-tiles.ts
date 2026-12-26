// Bakes the pieces of buildings drawn tile by tile, for free, one set per
// look, beside the look's house pieces (assets/building-pieces/<look>/). They
// wear the paint the look's houses already have. Run it after a change to
// their shapes (shared building-kit/tile-kit/) or to a look's paint.
//
//   npm run bake-tiles                        # every look
//   npm run bake-tiles -- --look timber-cottage
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildingKit } from '@co-mmo/shared';
import { KitSheets } from '../assets/building-kit/kit-sheets.ts';
import { worldHouses } from '../assets/building-pieces/world-houses.ts';
import { writeTilePieces } from '../assets/tile-pieces/write.ts';
import { STYLE } from '../assets/style-profile.ts';

const args = process.argv.slice(2);
const only = args.includes('--look') ? args[args.indexOf('--look') + 1] : undefined;
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const sheets = new KitSheets({ shippedDir: resolve(root, 'assets/kit-sheets'), dir: resolve(root, 'data/none'), style: STYLE.kitTextures });
const standing = worldHouses();

for (const look of Object.keys(buildingKit.KIT_LOOKS)) {
  if (only && look !== only) continue;
  const { textures, tiles, missing } = await sheets.textures(look);
  if (missing.length) {
    process.stdout.write(`${look}: not baked, its sheet has no ${missing.join(', ')} yet.\n`);
    continue;
  }
  const started = Date.now();
  const { pieces, sheet } = await writeTilePieces({ look, dir: resolve(root, 'assets/building-pieces', look), textures, tiles, houses: standing.get(look) ?? [] });
  process.stdout.write(`${look}: ${Object.keys(pieces).length} pieces on ${sheet.width} x ${sheet.height}, ${((Date.now() - started) / 1000).toFixed(0)} s\n`);
}
