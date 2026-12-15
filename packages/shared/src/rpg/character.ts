// What a character is: their stats, gear slots and saved fields, the
// constants every rule shares, and what worn gear adds. Re-exported from rpg.ts.

import type { CallingId } from '../classes.ts';
import type { RaceId } from '../races.ts';
import type { CraftId, CraftProgress } from '../crafts.ts';
import type { SkillLook } from './paths.ts';
import { ITEMS } from './items.ts';

export interface Stats {
  /** Heavy weapon damage and a little health. */
  might: number;
  /** Attack speed, critical hits and dodging. */
  agility: number;
  /** Magic, Energy, shorter cooldowns and crafting. */
  wit: number;
  /** Healing, Energy and health regeneration, and Ward. */
  spirit: number;
  /** Health (the main source), Armor, and shorter harmful statuses. */
  vigor: number;
}

/**
 * Where equipment is worn (design doc, Items: equipment slots). Cloak and feet
 * came with the Region fashion plan, so a full outfit is four garments: head,
 * body, cloak and feet.
 */
export type EquipSlot = 'weapon' | 'offhand' | 'head' | 'body' | 'cloak' | 'feet' | 'charm';
export const EQUIP_SLOTS: readonly EquipSlot[] = ['weapon', 'offhand', 'head', 'body', 'cloak', 'feet', 'charm'];
export const SLOT_NAMES: Record<EquipSlot, string> = { weapon: 'Weapon', offhand: 'Off hand', head: 'Head', body: 'Body', cloak: 'Cloak', feet: 'Feet', charm: 'Charm' };
/** The four slots a garment is worn in (Region fashion plan). */
export const GARMENT_SLOTS: readonly EquipSlot[] = ['head', 'body', 'cloak', 'feet'];

/** Rarity from Common to Legendary (design doc, Items). */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary'];

/**
 * What a piece of equipment adds while worn: stats, weapon damage, armour and
 * ward, and (from material traits, Region fashion plan) percentages: dodge
 * chance, attack speed, health and Energy regeneration.
 */
export type Bonus = Partial<Stats> & {
  attack?: number; armor?: number; ward?: number;
  dodge?: number; haste?: number; regen?: number; energyRegen?: number;
  /** Full-style bonuses: more healing received, and harmful statuses shorter, in percent. */
  healing?: number; shorter?: number;
};

/** The parts of a Bonus that are not attributes, summed over everything worn by `gearBonus`. */
export type GearKey = 'attack' | 'armor' | 'ward' | 'dodge' | 'haste' | 'regen' | 'energyRegen' | 'healing' | 'shorter';

export interface InventorySlot {
  item: string;
  qty: number;
}

export interface QuestState {
  id: string;
  /** Kills (defeat quests) counted so far. */
  count: number;
  /** Turned in and rewarded. */
  done: boolean;
}

/** Everything about a character that is saved with the account. */
export interface Character {
  level: number;
  xp: number;
  hp: number;
  /** The wish currency (design doc, The God: Favor). */
  favor: number;
  stats: Stats;
  inventory: InventorySlot[];
  quests: QuestState[];
  /** Creature kinds and item ids met so far, for the Bestiary and Armoury. */
  discovered: string[];
  /** Epoch ms until which the Weakened debuff (after dying) lasts. */
  weakenedUntil: number;
  /** Spent by abilities; comes back over time. */
  energy: number;
  /** Item ids worn, by slot. Worn items are not in the bag. */
  equipment: Partial<Record<EquipSlot, string>>;
  /** Abilities learned (the spellbook), in the order learned. */
  abilities: string[];
  /** What sits on keys 1 to 6: an ability id from the spellbook, or '' for an empty key (rpg/skills.ts). */
  hotbar: string[];
  /** The quick-use belt: a pouch of three tonic stacks outside the bag, on keys Q, R and F; null for an empty key (rpg/belt.ts). */
  belt: (InventorySlot | null)[];
  /** Creator XP: earned when others use, fight or visit what this player wished for. */
  creatorXp: number;
  creatorLevel: number;
  /** Their people (docs/races.md); missing on characters from before peoples, until they choose. */
  race?: RaceId;
  /** Their Calling (docs/classes.md); without one, levels raise all five attributes. */
  calling?: CallingId;
  /** The Path chosen after the Calling's level-10 trial (rpg/paths.ts). */
  path?: string;
  /** Calling Wishes spent (one comes at level 10 and one at 20). */
  callingWishesUsed?: number;
  /** Skills a Calling Wish gave a new look and name, by ability id; the numbers stay the world's. */
  skillLooks?: Record<string, SkillLook>;
  /** Attribute points gained by levelling and not yet placed. */
  freePoints: number;
  /** Where each placed point went, oldest first, so a level lost on death takes back the last one (death.ts). */
  placed?: (keyof Stats)[];
  /** Levels in each craft practised so far; others are at their starting level (crafts.ts). */
  crafts?: Partial<Record<CraftId, CraftProgress>>;
  /** Up to two crafts mastered. */
  masteries?: CraftId[];
  /** Set once the free tools of their people's home crafts were given. */
  homeTools?: boolean;
  /** When each gathering spot they emptied grows back for them, by land and spot (spot-states.ts regrowKey). */
  regrow?: Record<string, number>;
  /** Passages people told this character when asked, as `npc:topic` keys (lore/index.ts). */
  heard?: string[];
}

/** Favor a new character starts with: enough for a first small wish or two. */
export const STARTING_FAVOR_POINTS = 10;
/** Favor earned per quest completed and per level gained. */
export const QUEST_FAVOR = 3;
export const LEVEL_FAVOR = 2;

export const STARTING_STATS: Stats = { might: 3, agility: 3, wit: 3, spirit: 3, vigor: 3 };
export const WEAKENED_MS = 30_000;
/** How long a player at 0 HP lies Fallen, where a friend may raise them, before waking at the shrine. */
export const FALLEN_MS = 10_000;
/** A player must be this close to a creature to hit it, in tiles. */
export const ATTACK_RANGE = 1.6;
/** ...and this close to an NPC to talk. */
export const TALK_RANGE = 2.2;
export const MAX_STACK = 99;

/** Stats with what the character wears added. */
export function totalStats(c: Pick<Character, 'stats'> & Partial<Pick<Character, 'equipment'>>): Stats {
  const total = { ...c.stats };
  for (const id of Object.values(c.equipment ?? {})) {
    const bonus = id ? ITEMS[id]?.bonus : undefined;
    if (!bonus) continue;
    for (const k of Object.keys(total) as (keyof Stats)[]) total[k] += bonus[k] ?? 0;
  }
  return total;
}

/** Weapon damage, armour, ward or a percentage from everything worn, full-style bonuses included. */
export function gearBonus(c: Partial<Pick<Character, 'equipment'>>, key: GearKey): number {
  let sum = 0;
  for (const id of Object.values(c.equipment ?? {})) sum += (id ? ITEMS[id]?.bonus?.[key] : 0) ?? 0;
  for (const style of fullStyles(c)) sum += STYLES[style]?.bonus[key] ?? 0;
  return sum;
}

// --- Region styles (Region fashion plan, F3) ----------------------------------------

/** A region's line of garments; fashion-styles.ts fills STYLES. */
export interface StyleDef {
  name: string;
  /** The region it comes from, by id. */
  region: string;
  /** What it looks like, for its card and the painter. */
  feel: string;
  /** What wearing FULL_STYLE_PIECES or more of it adds, anywhere. */
  bonus: Bonus;
  /** The shopkeeper who sells it at home, by NPC id. */
  tailor: string;
}

/** Every region style, by id. */
export const STYLES: Record<string, StyleDef> = {};

/** Garments of one style worn together for its full-style bonus. */
export const FULL_STYLE_PIECES = 3;

/** The styles a character wears enough of for their full-style bonus. */
export function fullStyles(c: Partial<Pick<Character, 'equipment'>>): string[] {
  const counts = new Map<string, number>();
  for (const slot of GARMENT_SLOTS) {
    const id = c.equipment?.[slot];
    const style = id ? ITEMS[id]?.style : undefined;
    if (style) counts.set(style, (counts.get(style) ?? 0) + 1);
  }
  return [...counts].filter(([style, n]) => n >= FULL_STYLE_PIECES && STYLES[style]).map(([style]) => style);
}

/** How many of an item the bag holds, over all its stacks. */
export function itemCount(c: Pick<Character, 'inventory'>, item: string): number {
  return c.inventory.reduce((n, s) => (s.item === item ? n + s.qty : n), 0);
}

export function discover(c: Character, id: string): void {
  // A crafted copy is met as the item it copies, for the Armoury.
  const at = id.indexOf('~');
  const base = at < 0 ? id : id.slice(0, at);
  if (!c.discovered.includes(base)) c.discovered.push(base);
}
