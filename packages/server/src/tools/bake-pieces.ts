// Bakes every kit house of the shipped world into reusable 2D pieces, for
// free: each look's houses are drawn from its shipped texture sheets, cut into
// cells, and each different piece kept once in assets/building-pieces/<look>/.
// The game only ever puts those flat pieces side by side. A painted look
// keeps its colours while its pieces stay the same; new pieces bring back the
// kit's colours, to be painted again.
//
//   npm run bake-pieces                        # every look
//   npm run bake-pieces -- --look timber-cottage
import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildingPieces } from '@co-mmo/shared';
import { KitSheets } from '../assets/building-kit/kit-sheets.ts';
import { bakeLook } from '../assets/building-pieces/bake.ts';
import { KIT_COLOUR, writeLook } from '../assets/building-pieces/sheet.ts';
import { worldHouses } from '../assets/building-pieces/world-houses.ts';
import { STYLE } from '../assets/style-profile.ts';

const args = process.argv.slice(2);
const only = args.includes('--look') ? args[args.indexOf('--look') + 1] : undefined;
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const sheets = new KitSheets({ shippedDir: resolve(root, 'assets/kit-sheets'), dir: resolve(root, 'data/none'), style: STYLE.kitTextures });

for (const [look, houses] of worldHouses()) {
  if (only && look !== only) continue;
  const { textures, tiles, missing } = await sheets.textures(look);
  if (missing.length) {
    process.stdout.write(`${look}: not baked, its sheet has no ${missing.join(', ')} yet.\n`);
    continue;
  }
  const started = Date.now();
  const baked = bakeLook(houses, { textures, tiles });
  const index = await writeLook(resolve(root, 'assets/building-pieces', look), look, baked);
  const { places, pieces } = buildingPieces.pieceReuse(index);
  const kept = await stat(resolve(root, 'assets/building-pieces', look, KIT_COLOUR)).then(() => ' (same pieces, painted colours kept)', () => '');
  process.stdout.write(`${look}: ${Object.keys(baked.houses).length} house(s), ${places} places from ${pieces} pieces${kept}, ${((Date.now() - started) / 1000).toFixed(0)} s\n`);
  for (const [key, why] of Object.entries(baked.failed)) process.stdout.write(`  ✗ ${key}: ${why.join('; ')}\n`);
}
