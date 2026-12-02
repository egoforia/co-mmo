// Dry-run recipe previews and request builders for every ArtAsk kind, using a
// typed handler registry so new art kinds can be added in one place.

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import {
  BUILDING_STYLES,
  type Footprint,
} from '@co-mmo/shared';
import { plain } from '../art-jobs.ts';
import { Previewed, dryImage, recipeUsd, type Recipe } from '../art-recipes.ts';
import type { SheetGuide } from '../assets/building-kit/sheet.ts';
import { pictureName } from '../assets/names.ts';
import type { ImageProvider, ImageRequest } from '../assets/provider.ts';
import { seaCaveBox } from '../assets/sea-cave-kit.ts';
import { rampBox } from '../assets/ramp-kit.ts';
import { galleonBox } from '../assets/galleon-kit.ts';
import { homeLandBox } from '../assets/home-land-art.ts';
import { KEY_COLOR, paintedFootprint } from '../assets/style.ts';
import { paintKitAsset, resolveReferenceImage } from '../assets/wild-kit.ts';
import { estimateImageUsd } from '../assets/wish-art.ts';
import { normalRequest } from '../normal-painter.ts';
import { facingWords } from '../walk-painter.ts';
import type { ArtCatalog } from './catalog.ts';
import {
  type ArtAsk,
  type ArtReferenceInfo,
  type ArtReferenceVersion,
  ArtRequestError,
  type ArtReview,
  type ArtStudioOptions,
  fingerprint,
  ownPrompt,
  useOf,
  withSelf,
} from './types.ts';

/** What painting one picture again would send. */
export async function previewPaint(
  asset: string,
  note: string,
  options: ArtStudioOptions,
  catalog: ArtCatalog,
  redoneDir: string,
  references?: string[],
  tiles?: Footprint,
): Promise<Recipe> {
  note = note.trim().slice(0, 1000);
  const [wishId, pictureId] = asset.includes(':') ? asset.split(':', 2) : [];
  if (wishId && pictureId) {
    const record = options.store.contentById(wishId);
    if (!record || record.status !== 'granted') throw new ArtRequestError('That wish is not granted, so it has no picture to paint again.');
    return options.wishes.preview(record, pictureId, note ? `${catalog.promptOf(record, pictureId)}\nAlso: ${note}` : undefined);
  }
  if (Object.values(BUILDING_STYLES).some((s) => asset.startsWith(`${s.id}-`))) return options.buildings.preview(asset, note, tiles);
  const kit = catalog.kitAsset(asset);
  if (!kit) throw new ArtRequestError('There is no picture by that name.');
  // A sea cave or home land piece is painted the first time at its kit's size.
  const box = (await options.shipped())[asset] ?? seaCaveBox(asset) ?? galleonBox(asset) ?? homeLandBox(asset) ?? rampBox(asset);
  if (!box) throw new ArtRequestError('That picture is not part of the game yet.');
  const provider = options.ai.image(useOf(kit));
  if (!provider) throw new ArtRequestError('No image model is set. Choose one on the AI models tab first.');
  const dry = dryImage(provider);
  await paintKitAsset(withSelf(kit), dry, options.anchorDir, redoneDir, {
    box: { width: box.width, height: box.height },
    note,
    references,
    ...(tiles ? { tiles } : {}),
    artDir: options.artDir,
    readArt: options.readArt,
    nameOf: (id) => catalog.nameOf(id),
  }).catch((err) => {
    if (!(err instanceof Previewed)) throw err;
  });
  return { at: Date.now(), steps: [await options.recipes.imageStep(kit.name ?? asset, provider, dry.sent!, estimateImageUsd(provider.model))] };
}

/** The picture, model and request for painting a picture's normal map; refused when it cannot be painted. */
export async function normalAsk(
  asset: string,
  prompt: string | undefined,
  options: ArtStudioOptions,
  catalog: ArtCatalog,
): Promise<{ name: string; picture: Buffer; provider: ImageProvider; request: ImageRequest }> {
  const read = options.readArt;
  if (asset.includes(':') || !read) throw new ArtRequestError("Normal maps can be painted for the game's own pictures, not for wished ones yet.");
  const file = await catalog.pictureFile(asset);
  if (!file) throw new ArtRequestError('That picture is not part of the game yet, so it has no normal map to paint.');
  const provider = options.ai.image(catalog.useFor(asset));
  if (!provider) throw new ArtRequestError('No image model is set. Choose one on the AI models tab first.');
  const name = await catalog.nameOf(asset);
  const picture = await read(file).catch(() => {
    throw new ArtRequestError('That picture could not be read from disk.');
  });
  return { name, picture, provider, request: await normalRequest(picture, name, ownPrompt(prompt)) };
}

/** What painting a picture's normal map would send. */
export async function previewNormal(
  asset: string,
  prompt: string | undefined,
  options: ArtStudioOptions,
  catalog: ArtCatalog,
): Promise<Recipe> {
  const { name, provider, request } = await normalAsk(asset, prompt, options, catalog);
  return { at: Date.now(), steps: [await options.recipes.imageStep(`Normal map of ${name}`, provider, request, estimateImageUsd(provider.model))] };
}

/** The guide, model and request for painting a building look's texture sheet, or only some of its textures again. */
export async function sheetAsk(
  look: string,
  textures: string[],
  note: string,
  options: ArtStudioOptions,
): Promise<{ name: string; label: string; provider: ImageProvider; request: ImageRequest; guide: SheetGuide }> {
  const sheets = options.sheets;
  const found = sheets?.look(look);
  if (!sheets || !found) throw new ArtRequestError('There is no building look by that name.');
  const provider = options.ai.image('buildings');
  if (!provider) throw new ArtRequestError('No image model is set. Choose one on the AI models tab first.');
  const names = [...new Set(textures)];
  const guide = await sheets.guide(look, names, note).catch((err) => {
    throw new ArtRequestError(plain(err));
  });
  const label = names.length ? `Paint ${names.length === 1 ? `the ${names[0]} texture` : `${names.length} textures`} of the ${found.name.toLowerCase()} sheet again` : `Paint the ${found.name.toLowerCase()} texture sheet`;
  return { name: found.name, label, provider, request: sheets.request(guide), guide };
}

/** How each reference a repaint sends is shown to the Owner: its name, picture and the versions it could send instead. */
export async function referenceInfos(refs: string[], options: ArtStudioOptions, catalog: ArtCatalog): Promise<ArtReferenceInfo[]> {
  const refInfos: ArtReferenceInfo[] = [];
  for (const refId of refs) {
    if (refId.startsWith('ref:')) {
      const hash = refId.slice(4);
      const metaFile = resolve(options.artDir, 'references', 'meta.json');
      const meta: Record<string, string> = await readFile(metaFile, 'utf8').then((t) => JSON.parse(t) as Record<string, string>, () => ({}));
      refInfos.push({ id: refId, name: meta[hash] ?? `Reference ${hash.slice(0, 6)}`, url: `/wished-art/references/${hash}.png` });
    } else {
      const [assetId, ver] = refId.includes('@') ? refId.split('@', 2) : [refId, undefined];
      const versionId = ver || 'current';
      const baseName = (await catalog.nameOf(assetId!)) || pictureName(assetId!);

      const versions = await catalog.history.versions(assetId!);
      const shipped = await options.shipped();
      const hasShipped = Boolean(shipped[assetId!]);
      const shippedFile = shipped[assetId!]?.file;
      const shippedUrl = shippedFile ? (shippedFile.startsWith('assets/') ? `/${shippedFile}` : `/${shippedFile.replace(/^\/?/, '')}`) : `/art/${assetId}.png`;

      const redone = await catalog.getRedone();
      const isRedone = Boolean(redone[assetId!]);
      const currentFile = await catalog.pictureFile(assetId!);
      const currentUrl = currentFile ? (currentFile.startsWith('assets/') ? `/${currentFile}` : `/${currentFile.replace(/^\/?/, '')}`) : `/art/${assetId}.png`;

      const availableVersions: ArtReferenceVersion[] = [
        { id: 'current', label: 'Current version', url: currentUrl },
      ];
      for (const v of versions) {
        const timeStr = v.recipe?.at ? new Date(v.recipe.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : v.id;
        availableVersions.push({
          id: v.id,
          label: `Earlier (${timeStr})`,
          url: v.url,
        });
      }
      if (hasShipped && (isRedone || versions.length > 0)) {
        availableVersions.push({
          id: 'shipped',
          label: 'Original shipped version',
          url: shippedUrl,
        });
      }

      let refDisplayName = baseName;
      let url = currentUrl;
      if (versionId === 'shipped') {
        url = shippedUrl;
        refDisplayName = `${baseName} (Shipped)`;
      } else if (versionId !== 'current') {
        const vMatch = versions.find((v) => v.id === versionId);
        if (vMatch) {
          url = vMatch.url;
          refDisplayName = `${baseName} (${versionId})`;
        }
      } else if (availableVersions.length > 1) {
        refDisplayName = `${baseName} (Current)`;
      }

      refInfos.push({
        id: refId,
        assetId,
        versionId,
        name: refDisplayName,
        url,
        availableVersions: availableVersions.length > 1 ? availableVersions : undefined,
      });
    }
  }
  return refInfos;
}

type ReviewHandler<K extends ArtAsk['kind']> = (
  ask: Extract<ArtAsk, { kind: K }>,
  options: ArtStudioOptions,
  catalog: ArtCatalog,
  redoneDir: string,
) => Promise<{ title: string; parts: ArtReview['parts']; references?: ArtReferenceInfo[]; tiles?: ArtReview['tiles'] }>;

/** Handler registry keyed by ArtAsk['kind']. Add new reviewable art asks here. */
const REVIEW_HANDLERS: { [K in ArtAsk['kind']]: ReviewHandler<K> } = {
  paint: async (ask, options, catalog, redoneDir) => {
    const footprint = paintedFootprint(ask.asset.includes(':') ? '' : ask.asset, catalog.kitAsset(ask.asset)?.kind ?? 'furniture');
    const name = await catalog.nameOf(ask.asset);
    const kit = catalog.kitAsset(ask.asset);
    const defaultRefs = kit ? withSelf(kit).references ?? [] : [];
    const activeRefs = ask.references ?? defaultRefs;
    const refInfos = await referenceInfos(activeRefs, options, catalog);
    return {
      title: `Paint ${name} again`,
      parts: [{ name, recipe: await previewPaint(ask.asset, ask.note ?? '', options, catalog, redoneDir, ask.references, ask.tiles) }],
      references: refInfos,
      // A picture that stands on tiles shows them in its footprint guide; the Owner may pick others.
      ...(footprint ? { tiles: { shown: ask.tiles ?? footprint, footprint } } : {}),
    };
  },
  group: async (ask, options, catalog, redoneDir) => {
    const group = await catalog.group(ask.group);
    const parts: ArtReview['parts'] = [];
    for (const item of group.items) parts.push({ name: item.name, recipe: await previewPaint(item.id, '', options, catalog, redoneDir) });
    return {
      title: ask.group.startsWith('spot-states:') ? `Paint ${group.items.length} spot state pictures: ${group.title}` : `Paint all ${group.items.length} pictures of ${group.title} again`,
      parts,
    };
  },
  view: async (ask, options, catalog) => {
    const walker = catalog.walker(ask.walker, 'two-legged');
    const direction = catalog.way(ask.direction);
    return {
      title: `Paint ${walker.name} standing, facing ${facingWords(direction)}`,
      parts: [{ name: walker.name, recipe: await options.walks.previewView(walker, direction, ownPrompt(ask.prompt), await catalog.sourcesFor(walker, direction, ask.from)) }],
    };
  },
  ways: async (ask, options, catalog, redoneDir) => {
    const todo = await catalog.waysToPaint(ask.walker);
    if (!todo.length) throw new ArtRequestError('Every walker already has a standing picture for every isometric way.');
    const title = ask.walker
      ? `Paint ${todo[0]!.name} standing in the four isometric ways, together on one sheet`
      : `Paint the four isometric ways of every walker missing some: ${todo.length} sheet${todo.length > 1 ? 's' : ''}`;
    const parts: ArtReview['parts'] = [];
    const prompt = ownPrompt(ask.prompt ?? ask.note);
    let refInfos: ArtReferenceInfo[] | undefined;

    if (ask.walker && todo.length === 1) {
      const walker = todo[0]!;
      const rawRefs = ask.references && ask.references.length > 0 ? ask.references : [walker.id];
      refInfos = [];
      const customRefBuffers: { data: Buffer; label: string }[] = [];

      for (const refId of rawRefs) {
        if (refId.startsWith('ref:')) {
          const hash = refId.slice(4);
          const refFile = resolve(options.artDir, 'references', `${hash}.png`);
          const data = await readFile(refFile).catch(() => undefined);
          if (data) {
            refInfos.push({
              id: refId,
              name: `Reference image (${hash.slice(0, 6)})`,
              url: `/wished-art/references/${hash}.png`,
            });
            const magentaBuf = await sharp(data).flatten({ background: KEY_COLOR.hex }).png().toBuffer();
            customRefBuffers.push({ data: magentaBuf, label: `Reference image (${hash.slice(0, 6)}), on magenta` });
          }
        } else {
          const [assetId, versionId = 'current'] = refId.includes('@') ? refId.split('@', 2) : [refId, 'current'];
          const baseName = await catalog.nameOf(assetId!);
          const key = assetId!.replace(/:/g, '~');
          const versions = await catalog.history.versions(key);

          const shipped = await options.shipped();
          const hasShipped = Boolean(shipped[assetId!]);
          const shippedFile = shipped[assetId!]?.file;
          const shippedUrl = shippedFile ? (shippedFile.startsWith('assets/') ? `/${shippedFile}` : `/${shippedFile.replace(/^\/?/, '')}`) : `/art/${assetId}.png`;

          const redone = await catalog.getRedone();
          const isRedone = Boolean(redone[assetId!]);
          const currentFile = await catalog.pictureFile(assetId!);
          const currentUrl = currentFile ? (currentFile.startsWith('assets/') ? `/${currentFile}` : `/${currentFile.replace(/^\/?/, '')}`) : `/art/${assetId}.png`;

          const availableVersions: ArtReferenceVersion[] = [
            { id: 'current', label: 'Current version', url: currentUrl },
          ];
          for (const v of versions) {
            const timeStr = v.recipe?.at ? new Date(v.recipe.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : v.id;
            availableVersions.push({
              id: v.id,
              label: `Earlier (${timeStr})`,
              url: v.url,
            });
          }
          if (hasShipped && (isRedone || versions.length > 0)) {
            availableVersions.push({
              id: 'shipped',
              label: 'Original shipped version',
              url: shippedUrl,
            });
          }

          let refDisplayName = baseName;
          let url = currentUrl;
          if (versionId === 'shipped') {
            url = shippedUrl;
            refDisplayName = `${baseName} (Shipped)`;
          } else if (versionId !== 'current') {
            const vMatch = versions.find((v) => v.id === versionId);
            if (vMatch) {
              url = vMatch.url;
              refDisplayName = `${baseName} (${versionId})`;
            }
          } else if (availableVersions.length > 1) {
            refDisplayName = `${baseName} (Current)`;
          }

          refInfos.push({
            id: refId,
            assetId,
            versionId,
            name: refDisplayName,
            url,
            availableVersions: availableVersions.length > 1 ? availableVersions : undefined,
          });

          const resolved = await resolveReferenceImage(refId, {
            anchorDir: options.anchorDir,
            artDir: options.artDir,
            outDir: redoneDir,
            readArt: options.readArt,
            nameOf: (id) => catalog.nameOf(id),
          });
          if (resolved) {
            const magentaBuf = await sharp(resolved.data).flatten({ background: KEY_COLOR.hex }).png().toBuffer();
            const label = assetId === 'ref-isometric-standing'
              ? '4-Way Isometric Standing Guide, on magenta'
              : `${resolved.label}'s approved picture, on magenta`;
            customRefBuffers.push({ data: magentaBuf, label });
          }
        }
      }

      parts.push({
        name: walker.name,
        recipe: await options.walks.previewWays(walker, prompt, customRefBuffers.length > 0 ? customRefBuffers : undefined),
      });
    } else {
      for (const walker of todo) {
        parts.push({ name: walker.name, recipe: await options.walks.previewWays(walker, prompt) });
      }
    }

    return { title, parts, ...(refInfos ? { references: refInfos } : {}) };
  },
  clip: async (ask, options, catalog) => {
    const walker = catalog.walker(ask.walker, ask.body);
    const direction = catalog.way(ask.direction);
    const title = `Make ${walker.name}'s walk clip, walking ${facingWords(direction)}`;
    return {
      title,
      parts: [{ name: walker.name, recipe: await options.walks.previewClip(walker, direction, ownPrompt(ask.prompt)) }],
    };
  },
  normal: async (ask, options, catalog) => {
    const name = await catalog.nameOf(ask.asset);
    return {
      title: `Paint a normal map for ${name}`,
      parts: [{ name, recipe: await previewNormal(ask.asset, ask.prompt, options, catalog) }],
    };
  },
  sheet: async (ask, options) => {
    const { name, label, provider, request } = await sheetAsk(ask.look, ask.textures ?? [], ask.note ?? '', options);
    return {
      title: label,
      parts: [{
        name,
        recipe: {
          at: Date.now(),
          steps: [await options.recipes.imageStep(label, provider, request, estimateImageUsd(provider.model))],
          notes: ['Each texture is checked for free when it comes back; only those that pass are used, and the rest stay as they were.'],
        },
      }],
    };
  },
  sound: async (ask, options) => {
    const sounds = options.sounds;
    const item = (await sounds?.list())?.find((x) => x.id === ask.sound);
    if (!sounds || !item) throw new ArtRequestError('There is no sound by that name.');
    return {
      title: `Make ${item.name} again`,
      parts: [{ name: item.name, recipe: sounds.preview(ask.sound, (ask.note ?? '').trim().slice(0, 1000)) }],
    };
  },
};

/**
 * Exactly what a request would send to the AI models, before anything is
 * painted: the Owner approves this, and the request then names its
 * fingerprint so nothing different is painted.
 */
export async function reviewAsk(
  ask: ArtAsk,
  options: ArtStudioOptions,
  catalog: ArtCatalog,
  redoneDir: string,
): Promise<ArtReview> {
  try {
    const handler = REVIEW_HANDLERS[ask.kind] as ReviewHandler<typeof ask.kind>;
    const { title, parts, references, tiles } = await handler(ask, options, catalog, redoneDir);
    const estimateUsd = parts.reduce((n, p) => n + recipeUsd(p.recipe), 0);
    return { title, parts, estimateUsd, fingerprint: fingerprint(parts), ...(references ? { references } : {}), ...(tiles ? { tiles } : {}) };
  } catch (err) {
    if (err instanceof ArtRequestError) throw err;
    throw new ArtRequestError(plain(err));
  }
}
