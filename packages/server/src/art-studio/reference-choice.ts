// The pictures sent along with a repaint as references: the Owner's own
// defaults for a picture, in place of the ones its recipe names, and a
// warning on any picture (or version of one) the game does not show, so a
// repaint is never steered by art players never see.
import { resolve } from 'node:path';
import { BIOMES, BUILDING_STYLES, type BiomeId } from '@co-mmo/shared';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';
import type { KitAsset } from '../assets/kit.ts';
import { ArtRequestError, withSelf, type ArtReferenceDefaults, type ArtReferenceInfo, type ArtReview, type LandView } from './types.ts';

/** The Owner's own default references, by picture id; kept in the database. */
export class ReferenceDefaults {
  private readonly doc: KeptDoc<Record<string, string[]>>;

  constructor(kept: Kept | undefined, artDir: string) {
    this.doc = new KeptDoc(kept, 'art-studio', 'reference-defaults', resolve(artDir, 'reference-defaults.json'));
  }

  /** The Owner's default references for a picture, or nothing when it keeps its recipe's. */
  async get(asset: string): Promise<string[] | undefined> {
    return (await this.doc.read())?.[asset];
  }

  /** Saves a picture's default references; nothing goes back to its recipe's. */
  async set(asset: string, references: string[] | undefined): Promise<void> {
    const all = { ...(await this.doc.read()) };
    if (references) all[asset] = references.map(String).filter(Boolean).slice(0, 12);
    else delete all[asset];
    await this.doc.write(all);
  }
}

const PART = /^(.+)-(floor|wall|door)$/;

/**
 * Why the game never shows a picture, in words for the Owner, or nothing when
 * it does (or when it cannot tell). It knows building tiles, kit tiles drawn
 * in their place, and biome pictures of biomes no land has.
 */
export function pictureUse(lands: LandView[], biomeOf: (id: string) => string | undefined): (id: string) => string | undefined {
  const shown = new Set<string>();
  const kitInstead = new Map<string, string>();
  const styles = new Set<string>();
  for (const land of lands) {
    for (const b of [...land.map.buildings, ...land.map.storeys]) {
      styles.add(b.style);
      for (const part of ['floor', 'wall'] as const) {
        const art = b.art?.[part];
        if (art) kitInstead.set(`${b.style}-${part}`, art);
        else shown.add(`${b.style}-${part}`);
      }
      if (!b.art) shown.add(`${b.style}-door`);
      for (const art of Object.values(b.art ?? {})) if (art) shown.add(art);
    }
  }
  const biomes = new Set(lands.map((l) => l.biome));
  return (id) => {
    if (shown.has(id)) return undefined;
    const part = PART.exec(id);
    const style = part ? BUILDING_STYLES[part[1]!] : undefined;
    if (style) {
      const instead = kitInstead.get(id);
      if (instead) return `The game never shows this picture: ${style.name} is drawn with ${instead} instead.`;
      return styles.has(style.id) ? undefined : `The game never shows this picture: no land has ${style.name}.`;
    }
    const biome = biomeOf(id);
    if (biome && biome !== 'any' && biome in BIOMES && !biomes.has(biome)) {
      return `The game doesn't show this picture yet: no land is ${BIOMES[biome as BiomeId].name}.`;
    }
    return undefined;
  };
}

/** Why a chosen version of a reference is not the one the game shows, or nothing when it is. */
export function versionWarning(ref: ArtReferenceInfo): string | undefined {
  if (!ref.versionId || ref.versionId === 'current') return undefined;
  if (ref.versionId === 'shipped') return 'This is the first picture the game shipped with. The game now shows a newer one.';
  return 'This is an earlier version. The game shows the current one.';
}

/** The references with a warning on each the game does not show, or whose chosen version it does not show. */
export function warnReferences(refs: ArtReferenceInfo[], use: (id: string) => string | undefined): ArtReferenceInfo[] {
  return refs.map((ref) => {
    const warning = versionWarning(ref) ?? (ref.assetId ? use(ref.assetId) : undefined);
    return warning ? { ...ref, warning } : ref;
  });
}

/** Adds to a paint review a warning on the picture itself and on each reference the game does not show. */
export function annotateReview(review: ArtReview, asset: string, use: (id: string) => string | undefined): ArtReview {
  const unused = use(asset);
  return {
    ...review,
    ...(review.references ? { references: warnReferences(review.references, use) } : {}),
    ...(unused ? { unused } : {}),
  };
}

/** The Art Studio's reference choices: the Owner's saved defaults, and which pictures the game shows. */
export class ReferenceChoice {
  private readonly saved: ReferenceDefaults;

  constructor(
    kept: Kept | undefined,
    artDir: string,
    private readonly lands: () => LandView[],
    private readonly kitOf: (id: string) => KitAsset | undefined,
    /** How references are shown to the Owner (review.ts referenceInfos). */
    private readonly infos: (refs: string[]) => Promise<ArtReferenceInfo[]>,
  ) {
    this.saved = new ReferenceDefaults(kept, artDir);
  }

  /** The Owner's saved default references for a picture, if any. */
  savedFor(asset: string): Promise<string[] | undefined> {
    return this.saved.get(asset);
  }

  /** Why the game never shows a picture, or nothing when it does. */
  use(): (id: string) => string | undefined {
    const lands = this.lands();
    return lands.length ? pictureUse(lands, (id) => this.kitOf(id)?.biome) : () => undefined;
  }

  /** A picture's default references (or `preview`'s, tried before saving), each with a warning when the game does not show it. */
  async defaults(asset: string, preview?: string[]): Promise<ArtReferenceDefaults> {
    const usual = withSelf(this.kit(asset)).references ?? [];
    const saved = await this.saved.get(asset);
    const references = warnReferences(await this.infos(preview ?? saved ?? usual), this.use());
    return { references, saved: Boolean(saved), usual, ...(saved ? { savedRefs: saved } : {}) };
  }

  /** Saves the references a picture's repaints start from; none puts back the ones its recipe names. */
  async save(asset: string, references: string[] | undefined): Promise<void> {
    this.kit(asset);
    await this.saved.set(asset, references);
  }

  private kit(asset: string): KitAsset {
    const kit = this.kitOf(asset);
    if (!kit) throw new ArtRequestError('Only scenery, characters and items keep default references.');
    return kit;
  }
}
