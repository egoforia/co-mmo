// Paints a launch land's ground patches by editing its own ground picture
// (docs/ground-and-water.md, Ground patches; ground-patch-edit.ts). One image a land.
//
//   npm run ground-patches -- --dry-run                 the prompts and the cost, nothing painted
//   npm run ground-patches -- --only woods-moss         paint one land's patches
//   npm run ground-patches -- --cut-only                cut the patches again from the saved edits, nothing painted
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { patchIds } from '@co-mmo/shared';
import { ANCHORS } from '../assets/anchors.ts';
import { BIOME_KIT } from '../assets/kit.ts';
import { GROUND_PATCH_RECIPES } from '../assets/ground-patch-kit.ts';
import { editSource, patchEditPrompt, patchesFromEdit } from '../assets/ground-patch-edit.ts';
import { loadEnv, toolImageProvider } from './saved-model.ts';

const args = process.argv.slice(2);
const value = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const only = value('only');
const outDir = resolve(fileURLToPath(new URL('../../../../assets/anchors/', import.meta.url)));
const root = resolve(outDir, '../..');
loadEnv(root);
const pricePerImage = Number(process.env.IMAGE_PRICE_USD ?? 0.035);
const selected = GROUND_PATCH_RECIPES.filter((r) => !only || r.ground === only);
const span = (ground: string): number => [...ANCHORS, ...BIOME_KIT].find((a) => a.id === ground)?.span ?? 1;
console.info(`${selected.length} lands, about $${(selected.length * pricePerImage).toFixed(2)} at $${pricePerImage}/image.`);

if (args.includes('--dry-run')) {
  for (const r of selected) console.info(`\n--- ${r.ground} patches (edits ${r.ground}.png)\n${patchEditPrompt(r.change, span(r.ground))}`);
  process.exit(0);
}

const provider = args.includes('--cut-only') ? undefined : await toolImageProvider(root, { provider: value('provider'), model: value('model') });
for (const r of selected) {
  const source = resolve(outDir, 'raw', `${r.ground}-patch-source.png`);
  const edited = resolve(outDir, 'raw', `${r.ground}-patch-edit.png`);
  if (provider) {
    const before = await editSource(await readFile(resolve(outDir, `${r.ground}.png`)), span(r.ground));
    await writeFile(source, before);
    const image = await provider.generate({ prompt: patchEditPrompt(r.change, span(r.ground)), references: [{ mimeType: 'image/png', data: before }], edit: true });
    await writeFile(edited, image.data);
  }
  const patches = await patchesFromEdit(await readFile(source), await readFile(edited), span(r.ground));
  for (const [i, id] of patchIds(r.ground, patches.length).entries()) {
    await writeFile(resolve(outDir, `${id}.png`), patches[i]!);
    await writeFile(resolve(outDir, `${id}.json`), JSON.stringify({ id, description: { id, name: `${r.ground} patch ${i + 1}`, kind: 'decal', biome: 'any' }, from: `${r.ground}-patch-edit` }, null, 2));
  }
  console.info(`${r.ground}: ${patches.length} patches`);
}
