// Cuts the old bell tower's big bell out of the painted picture as a piece of
// furniture, for free: the kit's own bell and beam (building-kit/bell-tower.ts),
// in the colours the painting gave them, stood on two tiles by two. The bell
// stands apart from the belfry's cutaway so people can walk behind it. Run it
// again only if the painting or the bell's shape changes.
//
//   npx tsx src/tools/bell-tower-bell.ts
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { BELL_TOWER_SPEC, BELL_TOWER_STYLE, ISO_TILE, buildingKit, furnitureArt } from '@co-mmo/shared';
import { KitSheets } from '../assets/building-kit/kit-sheets.ts';
import { lightNeutralMaps } from '../assets/building-kit/maps.ts';
import { KitCanvas, render } from '../assets/building-kit/raster.ts';
import { STYLE } from '../assets/style-profile.ts';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const sheets = new KitSheets({ shippedDir: resolve(root, 'assets/kit-sheets'), dir: resolve(root, 'data/none'), style: STYLE.kitTextures });
const { textures } = await sheets.textures('old-bell-tower');

const tower = new buildingKit.KitBuilding(BELL_TOWER_SPEC);
/** A bay is two tiles, so as wide on screen as one tile's diamond; the bell stands on one bay by one. */
const u = ISO_TILE.width * (buildingKit.BAY_TILES / 2);
const width = 2 * u;
const { faces, floor } = buildingKit.bellAlone(tower);
const cv = new KitCanvas(faces, u, 2, width);
const maps = lightNeutralMaps(render(faces, textures, cv));
// The front corner of the bay in the middle of the belfry's floor: the middle of the picture's bottom edge.
const [cx, cy] = cv.px([tower.W / 2 - 0.5, tower.D / 2 - 0.5, floor]).map((v) => Math.round(v / cv.ss)) as [number, number];
// The lowest row stays on that corner; the top is trimmed to the beam.
let top = 0;
while (!maps.colour.subarray(top * maps.width * 4, (top + 1) * maps.width * 4).some((v, i) => i % 4 === 3 && v > 0)) top++;
const box = { left: cx - width / 2, top, width, height: cy - top };
const file = resolve(root, 'packages/client/public/art', `${furnitureArt(BELL_TOWER_STYLE, 'bell')}.png`);
await sharp(Buffer.from(maps.colour), { raw: { width: maps.width, height: maps.height, channels: 4 } }).extract(box).png({ compressionLevel: 9 }).toFile(file);
process.stdout.write(`${file}: ${box.width} by ${box.height}\n`);
