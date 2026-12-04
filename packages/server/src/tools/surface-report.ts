// Measures every biome's ground and water against the ground and water rules
// (docs/ground-and-water.md), for free: how busy each texture is at game size
// and whether each biome's water reads apart from its ground. Paints nothing.
//
//   npm run surfaces                          # the shipped pictures in assets/anchors
//   npm run surfaces -- --dir data/wished-art/redone   # repainted ones first, then the shipped
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BIOMES, biomeLook, type BiomeId } from '@co-mmo/shared';
import { busyReason, shorelineReason, surfaceStats, type SurfaceStats } from '../assets/surface-check.ts';

const args = process.argv.slice(2);
const at = args.indexOf('--dir');
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const dirs = [...(at >= 0 && args[at + 1] ? [resolve(root, args[at + 1])] : []), resolve(root, 'assets/anchors')];

async function measure(id: string, centerCrop?: number): Promise<SurfaceStats | undefined> {
  for (const dir of dirs) {
    const png = await readFile(resolve(dir, `${id}.png`)).catch(() => undefined);
    if (png) return surfaceStats(png, centerCrop);
  }
  return undefined;
}

const show = (s: SurfaceStats) => `lightness ${s.mean.toFixed(0)}, spread ${s.spread.toFixed(1)}, grain ${s.grain.toFixed(1)}, colour a ${s.a.toFixed(0)} b ${s.b.toFixed(0)}`;
let problems = 0;
for (const biome of Object.keys(BIOMES) as BiomeId[]) {
  const look = biomeLook(biome);
  const [ground, water] = await Promise.all([measure(look.ground), measure(look.water)]);
  if (!ground || !water) {
    process.stdout.write(`${biome}: not painted yet\n`);
    continue;
  }
  const notes = [busyReason(ground) && `ground: ${busyReason(ground)}`, busyReason(water) && `water: ${busyReason(water)}`, shorelineReason(ground, water) && `shore: ${shorelineReason(ground, water)}`].filter(Boolean);
  problems += notes.length;
  process.stdout.write(`${biome}\n  ground ${look.ground}: ${show(ground)}\n  water  ${look.water}: ${show(water)}\n${notes.map((n) => `  ✗ ${n}\n`).join('')}`);
}
process.stdout.write(problems ? `\n${problems} thing(s) break the ground and water rules.\n` : '\nEvery ground and water picture follows the rules.\n');
