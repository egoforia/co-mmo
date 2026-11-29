import { RACES, applyContent, hashString, placeholderArt, regionPictures, ruleItemId, standing, wishArtKey, type ArtManifest, type ContentEntry, type ItemDef, type PicturedWish, type RaceId, type RuleItem } from '@co-mmo/shared';

// Everything the God has made, as this client knows it: the content log, and
// a picture for each wished thing. Until the image model paints a wish's own
// art, it wears the built-in sprite of its kind as it is.

const entries = new Map<string, ContentEntry>();
const urls = new Map<string, string>();
const listeners = new Set<(changed: ContentEntry[]) => void>();

/** Applies a content message: registers definitions and prepares art. */
export function updateContent(list: ContentEntry[], replace: boolean): void {
  if (replace) {
    for (const old of entries.values()) if (!list.some((e) => e.id === old.id)) applyContent({ ...old, status: 'rolled-back' });
    entries.clear();
  }
  for (const entry of list) {
    entries.set(entry.id, entry);
    applyContent(entry);
  }
  void Promise.all(list.map(prepareArt)).then(() => {
    for (const listener of listeners) listener(list);
  });
}

export function onContent(listener: (changed: ContentEntry[]) => void): void {
  listeners.add(listener);
}

export function contentEntries(): ContentEntry[] {
  return [...entries.values()].sort((a, b) => b.at - a.at);
}

/** The body a player wears with no look of their own: their people's, or one of the approved beastfolk bodies before they chose a people. */
export function playerArt(playerId: string, race?: RaceId): string {
  if (race) return RACES[race].body;
  return hashString(playerId) % 2 === 0 ? 'zephyr-falcon' : 'bramble-ursine';
}

/** The art key of a player's own look, once they have described it. */
export function lookArt(playerId: string): string | undefined {
  // A newer look (changed in the Wish Workshop) replaces an older one.
  let newest: ContentEntry | undefined;
  for (const e of entries.values()) {
    if (standing(e) && e.definition?.kind === 'player' && e.wisher.id === playerId && (!newest || e.at > newest.at)) newest = e;
  }
  if (!newest) return undefined;
  // Until it is painted, their people's own body, which walks all four ways (races.ts).
  const race = newest.definition?.kind === 'player' ? newest.definition.race : undefined;
  return !newest.art && race ? RACES[race].body : wishArtKey(newest.id);
}

/**
 * Art the world scene draws for granted wishes, as [texture key, URL]: each
 * wished thing, the creatures and person a region brings, and a wished
 * biome's painted kit.
 */
export function sceneArt(): [string, string][] {
  const art: [string, string][] = [];
  for (const e of entries.values()) {
    const def = e.definition;
    if (e.status !== 'granted' || !def) continue;
    if (def.kind === 'region') {
      for (const p of regionPictures(e.id, def)) {
        const key = wishArtKey(p.id);
        if (urls.has(key)) art.push([key, urls.get(key)!]);
      }
      for (const [id, url] of Object.entries(e.kitArt ?? {})) art.push([id, url]);
    } else if (def.kind !== 'recipe' && def.kind !== 'loot' && def.kind !== 'size' && def.kind !== 'fit') {
      const key = wishArtKey(e.id);
      art.push([key, artSrc(key)]);
    }
  }
  return art;
}

/** Every picture the game knows of, shipped and painted since (main.ts keeps it current). */
let knownArt: ArtManifest = {};

/** Tells item icons which pictures exist now, after the art manifest loads or changes. */
export function knowArt(manifest: ArtManifest): void {
  knownArt = manifest;
}

/**
 * An item's icon: its own once painted (a picture painted again in God's
 * View comes from where it was saved), else its stand-in, an icon like it.
 */
export function itemIcon(def: Pick<ItemDef, 'art' | 'standIn'>): string {
  const own = knownArt[def.art];
  if (own?.redone) return own.file;
  if (own || !def.standIn || def.art.startsWith('wished-')) return artSrc(def.art, true);
  return artSrc(def.standIn, true);
}

/** Picture for an asset key, wished or built-in. */
export function artSrc(asset: string, icon = false): string {
  if (asset.startsWith('wished-')) return urls.get(asset) ?? 'art/item-goat-horn-icon.png';
  return icon ? `art/${asset}-icon.png` : `art/${asset}.png`;
}

async function prepareArt(entry: ContentEntry): Promise<void> {
  const def = entry.definition;
  if (!def || entry.status !== 'granted') return;
  // A scripted rule brings items, each with its own picture.
  if (def.kind === 'rule') {
    await Promise.all(Object.entries(def.items).map(([key, item]) => {
      const id = ruleItemId(entry.id, key);
      return picture(wishArtKey(id), entry.itemArt?.[id], item);
    }));
    return;
  }
  if (def.kind === 'region') {
    await Promise.all(regionPictures(entry.id, def).map((p) => picture(wishArtKey(p.id), entry.itemArt?.[p.id], p.def)));
    return;
  }
  if (def.kind !== 'recipe' && def.kind !== 'loot' && def.kind !== 'size' && def.kind !== 'fit' && def.kind !== 'calling' && def.kind !== 'skill') await picture(wishArtKey(entry.id), entry.art, def);
}

async function picture(key: string, painted: string | undefined, def: PicturedWish | RuleItem): Promise<void> {
  if (painted) {
    urls.set(key, painted);
    return;
  }
  if (!urls.has(key)) urls.set(key, `art/${placeholderArt(def)}.png`);
}
