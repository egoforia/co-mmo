// Paints the world's atmosphere pictures (assets/atmosphere-art.ts): the
// contact-shadow pad, motes, rain, snow, dust, ripples and ground mist. Each
// is checked, painted once more if it fails, and shipped at its game size
// with a manifest entry. It paints through the art tools' meter, so the cost
// counts against God's View's budget and shows in the API Log.
//
//   npm run atmosphere-art                      # the missing ones
//   npm run atmosphere-art -- --only atmo-mist  # one, painted again
//   npm run atmosphere-art -- --process-only    # cut again from the kept originals, for free
//   npm run atmosphere-art -- --dry-run         # print the prompts
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { ArtManifest } from '@co-mmo/shared';
import { ATMOSPHERE_ANCHORS, atmospherePrompt, processAtmosphere, type AtmosphereAnchor } from '../assets/atmosphere-art.ts';
import { STYLE_VERSION } from '../assets/style.ts';
import { retryNote } from '../assets/style-check.ts';
import { loadEnv, toolImageProvider } from './saved-model.ts';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const value = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const anchorDir = resolve(root, 'assets/anchors');
const rawDir = resolve(anchorDir, 'raw');
const artDir = resolve(root, 'packages/client/public/art');
/** Effect sprites are painted beside these, so their facets match the game's spell effects. */
const STYLE_REFERENCES = ['fx-ember', 'fx-slash'];

const only = value('only');
const chosen = ATMOSPHERE_ANCHORS.filter((a) => !only || a.id === only);
if (!chosen.length) {
  console.error(`No atmosphere picture is called ${only}. Known: ${ATMOSPHERE_ANCHORS.map((a) => a.id).join(', ')}`);
  process.exit(1);
}
if (flag('dry-run')) {
  for (const a of chosen) console.info(`\n--- ${a.id} (${a.route})\n${atmospherePrompt(a)}`);
  process.exit(0);
}

await mkdir(rawDir, { recursive: true });
const manifestFile = resolve(artDir, 'manifest.json');
const manifest: ArtManifest = JSON.parse(await readFile(manifestFile, 'utf8'));
const exists = (path: string) => access(path).then(() => true, () => false);

/** Writes the game copy and its manifest entry. */
async function ship(a: AtmosphereAnchor, png: Buffer): Promise<void> {
  await writeFile(resolve(anchorDir, `${a.id}.png`), png);
  await writeFile(resolve(artDir, `${a.id}.png`), png);
  manifest[a.id] = { file: `art/${a.id}.png`, kind: 'effect', width: a.width, height: a.height };
}

if (flag('process-only')) {
  for (const a of chosen) {
    const raw = await readFile(resolve(rawDir, `${a.id}.png`)).catch(() => undefined);
    if (!raw) continue;
    const made = await processAtmosphere(a, raw);
    if ('why' in made) console.warn(`${a.id}: ${made.why}`);
    else await ship(a, made.png);
  }
} else {
  loadEnv(root);
  const provider = await toolImageProvider(root, { provider: value('provider'), model: value('model') });
  const references = await Promise.all(STYLE_REFERENCES.map(async (id) => ({ mimeType: 'image/png', data: await readFile(resolve(rawDir, `${id}.png`)) })));
  for (const a of chosen) {
    if (!only && !flag('force') && manifest[a.id] && (await exists(resolve(rawDir, `${a.id}.png`)))) {
      console.info(`skip ${a.id} (painted; --only ${a.id} to paint it again)`);
      continue;
    }
    const prompt = atmospherePrompt(a);
    let made: Awaited<ReturnType<typeof processAtmosphere>> = { why: 'not painted' };
    let used = prompt;
    let raw = Buffer.alloc(0);
    // One try, and one more told what was wrong.
    for (let attempt = 0; attempt < 2; attempt++) {
      used = attempt === 0 ? prompt : `${prompt}\n${retryNote((made as { why: string }).why)}`;
      const image = await provider.generate({ prompt: used, ...(a.route === 'effect' ? { references, labels: STYLE_REFERENCES.map((r) => `Style reference: ${r}`) } : {}) });
      raw = await sharp(image.data).png().toBuffer();
      made = await processAtmosphere(a, raw);
      if (!('why' in made)) break;
      console.warn(`${a.id}: ${made.why}${attempt === 0 ? '; painting it once more' : ''}`);
    }
    await writeFile(resolve(rawDir, `${a.id}.png`), raw);
    await writeFile(resolve(anchorDir, `${a.id}.json`), `${JSON.stringify({ id: a.id, description: a.description, route: a.route, prompt: used, references: a.route === 'effect' ? STYLE_REFERENCES : [], provider: provider.id, model: provider.model, styleVersion: STYLE_VERSION, mimeType: 'image/png', createdAt: new Date().toISOString() }, null, 2)}\n`);
    if ('why' in made) {
      console.error(`${a.id} was not shipped: ${made.why}. Its original is kept in assets/anchors/raw to look at.`);
      continue;
    }
    await ship(a, made.png);
    console.info(`made ${a.id}`);
  }
}
const sorted = Object.fromEntries(Object.entries(manifest).sort(([x], [y]) => x.localeCompare(y)));
await writeFile(manifestFile, `${JSON.stringify(sorted, null, 2)}\n`);
