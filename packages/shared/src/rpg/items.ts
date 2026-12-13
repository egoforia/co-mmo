// Every item by id, and how items' bonuses are named. Crafted copies are
// worked out from their ids by copies.ts. Re-exported from rpg.ts.

import type { Light } from '../light.ts';
import type { MaterialInfo } from '../materials.ts';
import type { CopyInfo } from '../copies.ts';
import type { CraftId, ToolTier } from '../crafts.ts';
import type { OffhandFamily, WeaponFamily } from '../weapons.ts';
import type { Bonus, EquipSlot, InventorySlot, Rarity } from './character.ts';
import type { DrinkEffect } from './drinks.ts';

export interface ItemDef {
  name: string;
  kind: 'book' | 'consumable' | 'material' | 'equipment' | 'scroll' | 'tool' | 'coins';
  art: string;
  description: string;
  /** Cannot be dropped, sold, traded or destroyed. */
  bound?: boolean;
  /** Health restored when used. */
  heal?: number;
  /** Tonics: what else they do when taken (energy, a status, a cleanse; drinks.ts). */
  drink?: DrinkEffect;
  /** Equipment: where it is worn, and what it adds. */
  slot?: EquipSlot;
  bonus?: Bonus;
  rarity?: Rarity;
  /** Weapons: their family, which sets speed, reach and scaling (weapons.ts). */
  weapon?: WeaponFamily;
  /** Off-hand items: shield, tome, orb or lantern. */
  offhand?: OffhandFamily;
  /** Shields: chance (0 to 0.4) to block a hit, and how much a block takes off. */
  block?: number;
  blockAmount?: number;
  /** Scrolls: the ability reading it teaches. */
  teaches?: string;
  /** What a shop pays for it is half of this, in gold. */
  value?: number;
  /** Equipment that burns or glows: the light it casts while held. */
  light?: Light;
  /** Materials: family, home regions, source, tier and trait (materials.ts). */
  material?: MaterialInfo;
  /** A crafted copy: who made it, its quality and what it carries (copies.ts). */
  copy?: CopyInfo;
  /** One of a kind (a unique recipe's piece): each copy binds to whoever first wears it (copies.ts). */
  unique?: boolean;
  /** A painted picture shown until its own `art` is painted (an icon like it). */
  standIn?: string;
  /** Tools: the craft they work and their tier (crafts.ts). */
  tool?: { craft: CraftId; tier: ToolTier };
  /** Garments: the region style it belongs to (STYLES), which counts toward a full-style bonus. */
  style?: string;
}

/**
 * Every item by id. A crafted copy's id (copies.ts) is not stored here: it is
 * worked out from the id when asked, so every server and browser knows it.
 * Listing ITEMS lists only the items themselves.
 */
export const ITEMS: Record<string, ItemDef> = new Proxy<Record<string, ItemDef>>({
  bible: {
    name: 'The Bible',
    kind: 'book',
    art: 'item-bible',
    bound: true,
    description: "A leather-bound tome with brass corners and the God's sigil on its cover. It holds the world's own story and rules.",
  },
  gold: {
    name: 'Gold Coins',
    kind: 'coins',
    art: 'item-gold',
    standIn: 'item-scarab-charm',
    description: 'Stamped gold coins carried in your bag. Spend them at shops, trade them, or guard them with your life: whoever finds your body may take them.',
  },
  tonic: {
    name: 'Tonic',
    kind: 'consumable',
    art: 'item-tonic',
    heal: 30,
    description: 'A little stoppered bottle of something green and fizzy. Restores 30 health.',
  },
  // The tonics a belt carries (docs/inventory.md, Tonics): each does one job.
  'memory-tonic': {
    name: 'Memory Tonic',
    kind: 'consumable',
    art: 'item-memory-tonic',
    standIn: 'item-tonic',
    rarity: 'rare',
    heal: 70,
    value: 75,
    description: 'Night-spore tonic of the hedge-apothecaries, brewed so travellers keep their names. Restores 70 health.',
  },
  'ember-draught': {
    name: 'Ember Draught',
    kind: 'consumable',
    art: 'item-ember-draught',
    standIn: 'item-tonic',
    rarity: 'uncommon',
    drink: { energy: 40 },
    value: 25,
    description: 'A hot copper flask of snowbell spirit. It burns going down. Restores 40 energy.',
  },
  'gloam-cordial': {
    name: 'Gloam Cordial',
    kind: 'consumable',
    art: 'item-gloam-cordial',
    standIn: 'item-tonic',
    rarity: 'uncommon',
    drink: { status: 'graced', seconds: 10, amount: 5 },
    value: 30,
    description: 'Slow moss cordial, sipped at dusk. Heals 5 health each second for 10 seconds; a second sip starts it over.',
  },
  'ashwort-purge': {
    name: 'Ashwort Purge',
    kind: 'consumable',
    art: 'item-ashwort-purge',
    standIn: 'item-tonic',
    rarity: 'uncommon',
    drink: { cleanse: true },
    value: 25,
    description: 'A bitter grey swamp purge. Clears poison, bleeding, burning and every other ailment, but not the weakness of a fall.',
  },
  'barkiron-philter': {
    name: 'Barkiron Philter',
    kind: 'consumable',
    art: 'item-barkiron-philter',
    standIn: 'item-tonic',
    rarity: 'rare',
    drink: { status: 'shielded', seconds: 6, amount: 40 },
    value: 40,
    description: 'Ironbark steeped until it sets like armour. A 40-point shield takes damage first for 6 seconds.',
  },
  'goat-horn': {
    name: 'Goat Horn',
    kind: 'material',
    art: 'item-goat-horn',
    description: 'A curled horn, sun-bleached and carved with old caravan marks. Traders and crafters will want it.',
    value: 12,
    material: { family: 'bone', homes: ['desert'], source: 'creature', tier: 1, traits: [] },
  },
  'mushroom-cap': {
    name: 'Mushroom Cap',
    kind: 'material',
    art: 'item-mushroom-cap',
    description: 'A springy spotted cap from a Walking Mushroom. Herbalists brew it; hatters wear it.',
    value: 2,
    material: { family: 'herb', homes: ['woods'], source: 'creature', tier: 1, traits: [] },
  },
  'crab-shell': {
    name: 'Crab Shell',
    kind: 'material',
    art: 'item-crab-shell',
    description: "A hard coral plate from a Crab Knight's back. Good for armour and lance tips.",
    value: 4,
    material: { family: 'plate', homes: ['shore'], source: 'creature', tier: 1, traits: ['sturdy'] },
  },
  'scarab-shell': {
    name: 'Scarab Wing Case',
    kind: 'material',
    art: 'item-scarab-shell',
    description: 'A golden wing case that never quite cools. Charm makers prize it.',
    value: 6,
    material: { family: 'plate', homes: ['desert'], source: 'creature', tier: 1, traits: ['shimmering'] },
  },
  'wooden-sword': {
    name: 'Wooden Sword',
    kind: 'equipment',
    art: 'item-wooden-sword',
    slot: 'weapon',
    weapon: 'sword',
    rarity: 'common',
    bonus: { attack: 2 },
    description: 'A carved practice sword with a twine grip. Better than bare hands.',
    value: 15,
  },
  'crab-lance': {
    name: 'Crab-Shell Lance',
    kind: 'equipment',
    art: 'item-crab-lance',
    slot: 'weapon',
    weapon: 'spear',
    rarity: 'uncommon',
    bonus: { attack: 5, agility: 1 },
    description: 'A driftwood lance tipped with a needle of crab shell, light and quick.',
    value: 40,
  },
  'mushroom-hat': {
    name: 'Toadstool Hat',
    kind: 'equipment',
    art: 'item-mushroom-hat',
    slot: 'head',
    rarity: 'common',
    bonus: { armor: 1, spirit: 1 },
    description: 'A floppy hat sewn from mushroom caps. It smells of rain and makes you feel calm.',
    value: 10,
  },
  'traveller-coat': {
    name: "Traveller's Coat",
    kind: 'equipment',
    art: 'item-traveller-coat',
    slot: 'body',
    rarity: 'common',
    bonus: { armor: 2 },
    description: 'A hooded wool coat with brass buttons, patched at the elbows.',
    value: 20,
  },
  'shell-mail': {
    name: 'Shell Mail',
    kind: 'equipment',
    art: 'item-shell-mail',
    slot: 'body',
    rarity: 'uncommon',
    bonus: { armor: 5, might: 1 },
    description: 'A vest of overlapping crab-shell scales. It clicks when you walk.',
    value: 45,
  },
  'scarab-charm': {
    name: 'Scarab Charm',
    kind: 'equipment',
    art: 'item-scarab-charm',
    slot: 'charm',
    rarity: 'rare',
    bonus: { agility: 2, wit: 2 },
    description: 'A golden scarab amulet on a braided cord. Luck clings to it.',
    value: 60,
  },
  'scroll-firebolt': {
    name: 'Scroll of Firebolt',
    kind: 'scroll',
    art: 'item-scroll',
    teaches: 'firebolt',
    rarity: 'uncommon',
    description: 'Read it to learn Firebolt: a spark of Wit flung at a creature up to five steps away.',
    value: 40,
  },
}, {
  get: (items, id) => (typeof id === 'string' && !Object.hasOwn(items, id) && id.includes('~') ? copyResolver?.(items, id) : Reflect.get(items, id)),
  has: (items, id) => Reflect.has(items, id) || (typeof id === 'string' && id.includes('~') && Boolean(copyResolver?.(items, id))),
});

/** Works out a crafted copy's ItemDef from its id (copies.ts registers it as the game loads). */
let copyResolver: ((items: Record<string, ItemDef>, id: string) => ItemDef | undefined) | undefined;

/** Turns gear given by its base id into pieces of its own (copies.ts ownPieces); as they are until copies.ts loads. */
let gearPieces: (slots: InventorySlot[]) => InventorySlot[] = (slots) => slots;

/** Gear given by its base id, as pieces of their own once copies.ts has loaded. */
export function asPieces(slots: InventorySlot[]): InventorySlot[] {
  return gearPieces(slots);
}

/** Lets copies.ts make every piece of gear its own copy where gear comes in by its base id. */
export function ownPiecesWith(own: (slots: InventorySlot[]) => InventorySlot[]): void {
  gearPieces = own;
}

/** Lets copies.ts teach ITEMS how to read a copy's id. */
export function resolveCopiesWith(resolve: (items: Record<string, ItemDef>, id: string) => ItemDef | undefined): void {
  copyResolver = resolve;
}

/** Each bonus's name in the words items' cards use. */
export const BONUS_NAMES: Record<string, string> = {
  attack: 'damage', armor: 'armour', ward: 'ward', might: 'Might', agility: 'Agility', wit: 'Wit', spirit: 'Spirit', vigor: 'Vigor',
  dodge: 'dodge', haste: 'attack speed', regen: 'health regeneration', energyRegen: 'Energy regeneration',
  healing: 'healing received', shorter: 'shorter harmful statuses',
};
/** Bonuses counted in percent. */
export const PERCENT_KEYS = new Set(['dodge', 'haste', 'regen', 'energyRegen', 'healing', 'shorter']);
