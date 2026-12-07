// Measures every biome's ground and water against the ground and water rules
// (docs/ground-and-water.md), for free: how busy each texture is at game size
// and whether each biome's water reads apart from its ground. Paints nothing.
//
//   npm run surfaces                          # the shipped pictures in assets/anchors
//   npm run surfaces -- --dir data/wished-art/redone   # repainted ones first, then the shipped
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measureLands } from '../assets/land-quality.ts';
import type { SurfaceStats } from '../assets/surface-check.ts';

const args = process.argv.slice(2);
const at = args.indexOf('--dir');
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const dirs = [...(at >= 0 && args[at + 1] ? [resolve(root, args[at + 1])] : []), resolve(root, 'assets/anchors')];

async function read(id: string): Promise<Buffer | undefined> {
  for (const dir of dirs) {
    const png = await readFile(resolve(dir, `${id}.png`)).catch(() => undefined);
    if (png) return png;
  }
  return undefined;
}

const show = (s: SurfaceStats) => `lightness ${s.mean.toFixed(0)}, spread ${s.spread.toFixed(1)}, grain ${s.grain.toFixed(1)}, colour a ${s.a.toFixed(1)} b ${s.b.toFixed(1)}`;
let problems = 0;
for (const land of await measureLands(read)) {
  problems += land.breaks.length;
  process.stdout.write(`${land.biome}\n  ground ${land.ground.id}: ${show(land.ground.stats)}\n  water  ${land.water.id}: ${show(land.water.stats)}\n`);
  process.stdout.write(`  shore: ${land.shore.lightness.toFixed(0)} apart in lightness, ${land.shore.colour.toFixed(0)} in colour\n${land.breaks.map((n) => `  ✗ ${n}\n`).join('')}`);
}
process.stdout.write(problems ? `\n${problems} thing(s) break the ground and water rules.\n` : '\nEvery ground and water picture follows the rules.\n');
