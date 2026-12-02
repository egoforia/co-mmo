// How big each kind of monster stands. A kind's own size (CreatureDef.size)
// is where it starts; God's View can choose another for every monster of
// that kind at once, so similar monsters stay one size wherever they live.
// The size is the height its picture is shown at (walk.ts tiers) and how wide
// its body is and how far it reaches (hit-boxes.ts). Every choice is a content
// entry like a loot change (loot.ts): saved, shared with every region server
// and browser, and undone like any wish. The newest choice that stands wins.
// Each person (NPC) has a size of their own too, chosen in the Art Studio;
// until one is chosen they stand as tall as their picture was painted.

import { CREATURES } from './rpg.ts';
import { CREATURE_HEIGHTS, type CreatureSizeTier } from './walk.ts';

/** The sizes, smallest first, as God's View offers them. */
export const SIZE_TIERS = Object.keys(CREATURE_HEIGHTS) as CreatureSizeTier[];

/** What each size is called where people read it. */
export const SIZE_WORDS: Record<CreatureSizeTier, string> = {
  tiny: 'Tiny',
  small: 'Small',
  medium: 'Medium (a player’s height)',
  high: 'Tall',
  colossal: 'Colossal',
};

/** God's View or the Art Studio choosing how big every monster of one kind, or one person, stands. */
export interface SizeWish {
  kind: 'size';
  name: string;
  description: string;
  /** The creature kind's id, for a monster. */
  creature?: string;
  /** The person's (NPC's) id, for one person. */
  npc?: string;
  /** The person's picture, so the change is shown by it. */
  art?: string;
  size: CreatureSizeTier;
}

/** True for one of the five sizes. */
export function isSizeTier(v: unknown): v is CreatureSizeTier {
  return typeof v === 'string' && v in CREATURE_HEIGHTS;
}

/** A size choice from God's View or the Art Studio made clean, or what is wrong with it in words. */
export function validateSize(raw: unknown): SizeWish | string {
  const d = (raw ?? {}) as Record<string, unknown>;
  const sizes = `Choose one of the sizes: ${SIZE_TIERS.map((t) => SIZE_WORDS[t].toLowerCase()).join(', ')}.`;
  if (typeof d.npc === 'string') {
    if (!/^[\w:.-]{1,120}$/.test(d.npc)) return 'That person no longer lives in the world.';
    if (!isSizeTier(d.size)) return sizes;
    const who = typeof d.name === 'string' && d.name.trim() ? d.name.trim().slice(0, 60) : d.npc;
    const art = typeof d.art === 'string' && /^[\w-]{1,80}$/.test(d.art) ? { art: d.art } : {};
    return { kind: 'size', name: `${who} size`, description: `${who} stands ${SIZE_WORDS[d.size].toLowerCase()}.`, npc: d.npc, ...art, size: d.size };
  }
  const creature = typeof d.creature === 'string' ? d.creature : '';
  const def = CREATURES[creature];
  if (!def) return 'That monster no longer lives in the world.';
  if (!isSizeTier(d.size)) return sizes;
  return {
    kind: 'size',
    name: `${def.name} size`,
    description: `Every ${def.name} stands ${SIZE_WORDS[d.size].toLowerCase()}.`,
    creature,
    size: d.size,
  };
}

/** The picture a size choice is shown by: its monster's, or the person's. */
export function sizeArt(def: SizeWish): string {
  return def.art ?? (def.npc ? 'sanctum-pilgrim' : CREATURES[def.creature ?? '']?.art ?? 'woods-mushroom');
}

/** A size choice that stands, by content entry id. */
interface SizeChange {
  at: number;
  creature?: string;
  /** The person's id, for a person's size. */
  npc?: string;
  size: CreatureSizeTier;
}

const CHANGES = new Map<string, SizeChange>();

/** Notes a granted size choice, replacing an earlier copy of the same entry. */
export function applySize(id: string, change: SizeChange): void {
  CHANGES.set(id, change);
}

/** Forgets a size choice that was undone or switched off. */
export function removeSize(id: string): void {
  CHANGES.delete(id);
}

/** The newest standing choice that `of` picks out. */
function newest(of: (c: SizeChange) => boolean): SizeChange | undefined {
  let found: SizeChange | undefined;
  for (const c of CHANGES.values()) if (of(c) && (!found || c.at >= found.at)) found = c;
  return found;
}

/** How big a kind of creature stands now: the newest choice that stands, else its own size, else a player's (medium). */
export function creatureSize(kind: string): CreatureSizeTier {
  return newest((c) => c.creature === kind)?.size ?? CREATURES[kind]?.size ?? 'medium';
}

/** How big a person (NPC) stands, when a size was chosen for them; otherwise they stand as painted. */
export function npcSize(id: string): CreatureSizeTier | undefined {
  return newest((c) => c.npc === id)?.size;
}

/** How tall a kind of creature's figure is shown, in pixels (a player's is CHARACTER_HEIGHT). */
export function creatureHeight(kind: string): number {
  return CREATURE_HEIGHTS[creatureSize(kind)];
}
