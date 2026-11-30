// RPG rules shared by server and client: stats, levels, items, creatures and
// quests. Content here is the hand-made starting set; wishes add more later
// as data in the same shapes.

import type { Light } from './light.ts';
import { SLEEPING_ABILITIES } from './mods.ts';
import type { Active } from './sky.ts';
import type { CreatureSizeTier } from './walk.ts';
import type { CallingId } from './classes.ts';
import type { RaceId } from './races.ts';
import type { MaterialInfo } from './materials.ts';
import type { CopyInfo } from './copies.ts';
import type { MonsterSkill } from './monster-gear.ts';
import type { CraftId, CraftProgress, ToolTier } from './crafts.ts';
import { maxEnergy, maxHp } from './rpg/attributes.ts';
import { levelUpStats } from './rpg/callings.ts';
import { HOTBAR_SIZE, settleSkills, slotSkill, upgradeHotbar } from './rpg/skills.ts';
import { CALLING_SKILLS } from './skills/index.ts';
import { addsWeapon, type AbilityDef } from './rpg/abilities.ts';
import { settlePathSkills, type SkillLook } from './rpg/paths.ts';
import { PATH_ABILITIES } from './skills/paths.ts';
import type { OffhandFamily, WeaponFamily } from './weapons.ts';
import { twoHanded } from './weapons.ts';
import { BAG_FULL, GOLD, addItem, bagRoom, bagWithout, coinsFromSavedGold, fitsAll, putItem, removeFromStacks } from './rpg/bag.ts';

export * from './rpg/attributes.ts';
export * from './rpg/callings.ts';
export * from './rpg/abilities.ts';
export * from './rpg/statuses.ts';
export * from './rpg/compare.ts';
export * from './rpg/gauges.ts';
export * from './rpg/skills.ts';
export * from './rpg/paths.ts';
export * from './rpg/bag.ts';
export * from './rpg/stash.ts';
export * from './rpg/bag-order.ts';
export * from './rpg/piles.ts';
export * from './skills/paths.ts';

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

export function newCharacter(): Character {
  const c: Character = {
    level: 1,
    xp: 0,
    hp: 0,
    favor: STARTING_FAVOR_POINTS,
    stats: { ...STARTING_STATS },
    // The Bible is item number one: every character starts with it.
    inventory: [{ item: 'bible', qty: 1 }],
    quests: [],
    discovered: ['bible'],
    weakenedUntil: 0,
    energy: 0,
    equipment: {},
    abilities: [],
    hotbar: Array<string>(HOTBAR_SIZE).fill(''),
    creatorXp: 0,
    creatorLevel: 1,
    freePoints: 0,
  };
  c.hp = maxHp(c);
  c.energy = maxEnergy(c);
  return c;
}

/** Fills in fields added since a character was saved. */
export function upgradeCharacter(saved: Partial<Character> | undefined): Character {
  const fresh = newCharacter();
  if (!saved) return fresh;
  const c: Character = { ...fresh, ...saved, stats: { ...fresh.stats, ...saved.stats } };
  // Vigor came after Might held health: a saved character starts as tough as they were strong.
  if (saved.stats && saved.stats.vigor === undefined) c.stats.vigor = c.stats.might;
  if (!c.inventory.some((s) => s.item === 'bible')) c.inventory.unshift({ item: 'bible', qty: 1 });
  // Every piece of gear is its own copy: gear held from before copies is split into pieces.
  c.inventory = gearPieces(c.inventory.map((s) => ({ ...s })));
  // Gold was a number before it was coins in the bag: it moves in once, and the number goes.
  coinsFromSavedGold(c, saved);
  delete (c as { gold?: number }).gold;
  c.equipment = Object.fromEntries(Object.entries(c.equipment ?? {}).map(([slot, id]) => [slot, id ? gearPieces([{ item: id, qty: 1 }])[0]!.item : id]));
  c.abilities = [...c.abilities];
  forgetVanished(c);
  upgradeHotbar(c, saved);
  // Characters from before the skills step learn their Calling's core skills for their level now.
  settleSkills(c);
  c.hp = Math.min(Math.max(1, c.hp), maxHp(c));
  c.energy = Math.min(Math.max(0, c.energy), maxEnergy(c));
  return c;
}

/** Things and abilities a rolled-back wish made are gone from every bag, body and spellbook; a switched-off wish's sleep. */
export function forgetVanished(c: Character): void {
  c.inventory = c.inventory.filter((s) => ITEMS[s.item]);
  for (const slot of EQUIP_SLOTS) {
    const worn = c.equipment[slot];
    if (!worn || ITEMS[worn]?.slot === slot) continue;
    delete c.equipment[slot];
    // Gear whose wish was switched off still exists, asleep: it goes back in the bag, full or not.
    if (ITEMS[worn]) putItem(c, worn);
  }
  c.abilities = c.abilities.filter((a) => ABILITIES[a] || SLEEPING_ABILITIES.has(a));
  if (c.hotbar) c.hotbar = c.hotbar.map((a) => (a && c.abilities.includes(a) ? a : ''));
}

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

type Gear = Pick<Character, 'level' | 'stats'> & Partial<Pick<Character, 'equipment'>>;

/** XP needed to go from this level to the next. */
export function xpToNext(level: number): number {
  // Doubles every 5 levels on top of 20 × level^1.5 (combat decisions, step 4): about 2,200 XP for level 10, 25,000 for 20.
  return Math.round(20 * level ** 1.5 * 2 ** ((level - 1) / 5));
}

/** A party's tuning default, not a server limit (design doc, Social play). */
export const PARTY_SIZE = 6;
/** Each extra party member sharing a defeat adds this much to the XP shared out. */
export const PARTY_XP_BONUS = 0.2;

/**
 * XP each of `sharers` party members gets for a defeat worth `xp`: the
 * total grows a little with each member, then is split evenly, so fighting
 * together never pays less than a fair share.
 */
export function partyXp(xp: number, sharers: number): number {
  if (sharers <= 1) return xp;
  return Math.ceil((xp * (1 + PARTY_XP_BONUS * (sharers - 1))) / sharers);
}

/**
 * Adds XP, levelling up as many times as it covers. Each level raises the
 * Calling's two attributes and gives a free point (levelUpStats), teaches
 * the core skill of that level (settleSkills), and restores health. Returns
 * the number of levels gained.
 */
export function gainXp(c: Character, amount: number): number {
  c.xp += amount;
  let levels = 0;
  while (c.xp >= xpToNext(c.level)) {
    c.xp -= xpToNext(c.level);
    c.level++;
    levels++;
    levelUpStats(c);
  }
  if (levels) {
    settleSkills(c);
    settlePathSkills(c);
    c.hp = maxHp(c);
    c.energy = maxEnergy(c);
    c.favor += levels * LEVEL_FAVOR;
  }
  return levels;
}

/** How many of an item the bag holds, over all its stacks. */
export function itemCount(c: Pick<Character, 'inventory'>, item: string): number {
  return c.inventory.reduce((n, s) => (s.item === item ? n + s.qty : n), 0);
}

/** Removes items; false (and no change) when there are not enough. */
export function takeItem(c: Character, item: string, qty = 1): boolean {
  if (ITEMS[item]?.bound) return false;
  return removeFromStacks(c, item, qty);
}

export function discover(c: Character, id: string): void {
  // A crafted copy is met as the item it copies, for the Armoury.
  const at = id.indexOf('~');
  const base = at < 0 ? id : id.slice(0, at);
  if (!c.discovered.includes(base)) c.discovered.push(base);
}

// --- Items -----------------------------------------------------------------

export interface ItemDef {
  name: string;
  kind: 'book' | 'consumable' | 'material' | 'equipment' | 'scroll' | 'tool' | 'coins';
  art: string;
  description: string;
  /** Cannot be dropped, sold, traded or destroyed. */
  bound?: boolean;
  /** Health restored when used. */
  heal?: number;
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

/** Lets copies.ts make every piece of gear its own copy where gear comes in by its base id. */
export function ownPiecesWith(own: (slots: InventorySlot[]) => InventorySlot[]): void {
  gearPieces = own;
}

/** Lets copies.ts teach ITEMS how to read a copy's id. */
export function resolveCopiesWith(resolve: (items: Record<string, ItemDef>, id: string) => ItemDef | undefined): void {
  copyResolver = resolve;
}

// --- Abilities ---------------------------------------------------------------

/**
 * Every ability. Calling skills (skills/*.ts) are learned on levelling up;
 * the rest are common techniques anyone can slot, learned from trainers,
 * scrolls and quests (docs/classes.md, Common techniques). Wished abilities
 * join them.
 */
export const ABILITIES: Record<string, AbilityDef> = {
  ...CALLING_SKILLS,
  ...PATH_ABILITIES,
  'power-strike': {
    name: 'Power Strike',
    description: 'A heavy two-handed blow at the creature in reach. Might and your weapon make it hurt.',
    effect: 'strike', energy: 8, cooldown: 6, range: 1.8, base: 4, stat: 'might', factor: 1.5,
  },
  mend: {
    name: 'Mend',
    description: 'A quiet prayer that closes wounds, yours or a friend\'s up to five steps away. Spirit makes it stronger.',
    effect: 'heal', energy: 10, cooldown: 12, range: 5, base: 8, stat: 'spirit', factor: 3,
  },
  firebolt: {
    name: 'Firebolt',
    description: 'A spark of Wit flung at a creature up to five steps away.',
    effect: 'bolt', energy: 6, cooldown: 3, range: 5, base: 3, stat: 'wit', factor: 1.5,
  },
};

/** Damage or healing an ability does for this character, before randomness. */
export function abilityAmount(c: Gear, a: AbilityDef): number {
  const amount = a.base + c.level + Math.round(totalStats(c)[a.stat] * a.factor);
  return addsWeapon(a) ? amount + gearBonus(c, 'attack') : amount;
}

/** Learns an ability, putting it on the first free key; false when it is unknown or already known. */
export function learnAbility(c: Character, id: string): boolean {
  if (!ABILITIES[id] || c.abilities.includes(id)) return false;
  c.abilities.push(id);
  slotSkill(c, id);
  return true;
}

// --- Equipment ----------------------------------------------------------------

/**
 * Wears an item from the bag, putting back whatever was in its slot.
 * Returns why not, or undefined when done.
 */
export function equip(c: Character, worn: string, bind?: (item: string) => string): string | undefined {
  const def = ITEMS[worn];
  if (!def?.slot) return 'That is not something you can wear.';
  if (itemCount(c, worn) === 0) return 'That is not in your bag.';
  // What comes off goes back in the bag: there must be room for it once this piece is out.
  const freed = def.slot === 'weapon' && twoHanded(worn) ? 'offhand' : def.slot === 'offhand' && twoHanded(c.equipment.weapon) ? 'weapon' : undefined;
  const back = [c.equipment[def.slot], freed && c.equipment[freed]].filter((id): id is string => !!id).map((id) => ({ item: id, qty: 1 }));
  if (!fitsAll(bagWithout(c, [{ item: worn, qty: 1 }]), back)) return BAG_FULL;
  // A unique piece may bind to its wearer as it goes on (copies.ts bindOnWear), and is worn as its bound copy.
  const item = bind ? bind(worn) : worn;
  // Out of the bag directly: takeItem keeps bound things in, so they are never dropped or sold.
  removeFromStacks(c, item, 1);
  const old = c.equipment[def.slot];
  c.equipment[def.slot] = item;
  if (old) putItem(c, old);
  // A two-handed weapon and an off-hand item cannot be held together.
  if (freed) unequip(c, freed);
  clampVitals(c);
  return undefined;
}

/** Takes off what is worn in a slot and puts it in the bag; false when nothing is worn there or the bag is full. */
export function unequip(c: Character, slot: EquipSlot): boolean {
  const old = c.equipment[slot];
  if (!old || bagRoom(c, old) < 1) return false;
  delete c.equipment[slot];
  addItem(c, old);
  clampVitals(c);
  return true;
}

/** Health and Energy never stay above a maximum that gear just lowered. */
function clampVitals(c: Character): void {
  c.hp = Math.min(c.hp, maxHp(c));
  c.energy = Math.min(c.energy, maxEnergy(c));
}

/** Each bonus's name in the words items' cards use. */
export const BONUS_NAMES: Record<string, string> = {
  attack: 'damage', armor: 'armour', ward: 'ward', might: 'Might', agility: 'Agility', wit: 'Wit', spirit: 'Spirit', vigor: 'Vigor',
  dodge: 'dodge', haste: 'attack speed', regen: 'health regeneration', energyRegen: 'Energy regeneration',
  healing: 'healing received', shorter: 'shorter harmful statuses',
};
/** Bonuses counted in percent. */
export const PERCENT_KEYS = new Set(['dodge', 'haste', 'regen', 'energyRegen', 'healing', 'shorter']);

/** A short line of what an item adds, e.g. "+2 damage, +1 Spirit, +5% health regeneration". */
export function bonusText(bonus: Bonus | undefined): string {
  if (!bonus) return '';
  return Object.entries(bonus).filter(([, v]) => v).map(([k, v]) => `+${v}${PERCENT_KEYS.has(k) ? '%' : ''} ${BONUS_NAMES[k] ?? k}`).join(', ');
}

/**
 * What wished equipment adds, worked out from its slot and rarity, never
 * from the wish itself. `focus` is the stat the wisher wanted it to help.
 */
export function equipmentBonus(slot: EquipSlot, rarity: Rarity, focus?: keyof Stats): Bonus {
  const tier = RARITIES.indexOf(rarity) + 1;
  // An off-hand item (a shield, a torch), a cloak and boots guard like a hat does.
  const bonus: Bonus = slot === 'weapon' ? { attack: 1 + tier } : slot === 'charm' ? {} : { armor: tier + (slot === 'body' ? 1 : 0) };
  const stat = focus ?? (slot === 'weapon' ? 'might' : slot === 'charm' ? 'wit' : 'spirit');
  const extra = slot === 'charm' ? tier + 1 : tier - 1;
  if (extra > 0) bonus[stat] = (bonus[stat] ?? 0) + extra;
  return bonus;
}

// --- Creatures -----------------------------------------------------------

/**
 * Behaviours from the design doc's small library. `wander` creatures only
 * fight back, and run when badly hurt; `guard` creatures attack anyone close
 * to their spot; `chase` creatures go after anyone they notice; `patrol`
 * creatures walk rounds about their spot and attack anyone they meet;
 * `timid` creatures never fight and run from anyone who comes close; `pack`
 * creatures roam together and all join in when one of them hunts.
 */
export type Behavior = 'wander' | 'guard' | 'chase' | 'patrol' | 'timid' | 'pack';

/** Every behaviour, for checking wishes. */
export const BEHAVIORS: Behavior[] = ['wander', 'guard', 'chase', 'patrol', 'timid', 'pack'];

/**
 * How a monster breaks off a chase (combat decisions, step 6): `timed` gives
 * up after a while, sooner the farther it is from home; `lost` follows until
 * dragged too far, then stays and wanders where it ends up; `edge` chases to
 * the edge of its reach and keeps watch there.
 */
export type BreakOff = 'timed' | 'lost' | 'edge';

/** Every way of breaking off, for checking wishes and the editor. */
export const BREAK_OFFS: BreakOff[] = ['timed', 'lost', 'edge'];

/** The way that fits each behaviour, for a kind that does not say. */
export const BEHAVIOR_BREAK_OFF: Record<Behavior, BreakOff> = { wander: 'lost', guard: 'edge', chase: 'timed', patrol: 'edge', timid: 'timed', pack: 'timed' };

/** How a monster breaks off a chase: its own way, or the one its behaviour fits. */
export function breakOffOf(def: Pick<CreatureDef, 'breakOff' | 'behavior'>): BreakOff {
  return def.breakOff ?? BEHAVIOR_BREAK_OFF[def.behavior];
}

/** A monster's health back each second, in a fight or out of it, when its kind does not say: 1% of its health. */
export function regenOf(def: Pick<CreatureDef, 'regen' | 'hp'>): number {
  return def.regen ?? Math.max(0.2, def.hp / 100);
}

/** How close a player must come before a creature of each behaviour notices them, unless its kind says. */
export const BEHAVIOR_NOTICE: Record<Behavior, number> = { wander: 0, guard: 2.5, chase: 4, patrol: 3, timid: 3.5, pack: 4 };

export interface Drop {
  item: string;
  chance: number;
  qty?: number;
}

export interface CreatureDef {
  name: string;
  art: string;
  description: string;
  behavior: Behavior;
  level: number;
  hp: number;
  damage: number;
  /** Defence against physical hits (weapons) and arcane ones (spells); none when missing. */
  armor?: number;
  ward?: number;
  /** Seconds between its attacks. */
  cooldown: number;
  /** Tiles per second when chasing. */
  speed: number;
  /** How close a player must come before it attacks (guard, chase, patrol, pack) or runs (timid). */
  notice: number;
  /** When it is up and about; it sleeps the rest of the time (see sky.ts). Always, unless said. */
  active?: Active;
  xp: number;
  gold: [number, number];
  drops: Drop[];
  respawnSeconds: number;
  /** How big it stands (walk.ts tiers): its body's width (hit-boxes.ts) and reach. Medium, a player's size, unless said. */
  size?: CreatureSizeTier;
  /** How it breaks off a chase (breakOffOf); the way its behaviour fits when missing. */
  breakOff?: BreakOff;
  /** Health back each second, always (regenOf); 1% of its health when missing. */
  regen?: number;
  /** Skills it uses in a fight besides its plain blow (monster-gear.ts), each on its own cooldown. */
  skills?: MonsterSkill[];
}

/** The server takes at most one item use this often (2 a second): a macro can drink no faster than a hand (combat decisions, step 4). */
export const ITEM_USE_MS = 500;
/** How near another player must be to use a Tonic on them, in tiles. */
export const ITEM_REACH = 4;

/** A defeated creature's body stays this long, in seconds, for its finders to search. */
export const BODY_SECONDS = 300;
/** A player must be this close to a body to search it, in tiles. */
export const SEARCH_RANGE = 1.6;

/** What a creature leaves on its body: each drop on its list is rolled against its own chance. */
export function rollDrops(drops: Drop[], random: () => number): InventorySlot[] {
  const found: InventorySlot[] = [];
  for (const drop of drops) {
    if (ITEMS[drop.item] && random() < drop.chance) found.push({ item: drop.item, qty: drop.qty ?? 1 });
  }
  return found;
}

export const CREATURES: Record<string, CreatureDef> = {
  'walking-mushroom': {
    name: 'Walking Mushroom',
    art: 'woods-mushroom',
    description: 'A grumpy toadstool on stubby legs. Harmless unless you start it.',
    behavior: 'wander',
    level: 1,
    hp: 18,
    damage: 3,
    armor: 1,
    ward: 0,
    cooldown: 1.4,
    speed: 2,
    notice: 0,
    xp: 7,
    gold: [0, 2],
    drops: [{ item: 'mushroom-cap', chance: 0.6 }, { item: 'tonic', chance: 0.25 }],
    respawnSeconds: 20,
    size: 'small',
  },
  'crab-knight': {
    name: 'Crab Knight',
    art: 'shore-crab-knight',
    description: 'A crab in a plumed helm who guards its patch of sand with a needle-sharp lance.',
    behavior: 'patrol',
    level: 2,
    hp: 34,
    damage: 5,
    armor: 3,
    ward: 1,
    cooldown: 1.3,
    speed: 2.5,
    notice: 2.5,
    xp: 14,
    gold: [2, 6],
    drops: [{ item: 'crab-shell', chance: 0.5 }, { item: 'tonic', chance: 0.2 }],
    respawnSeconds: 25,
    size: 'small',
  },
  'sun-scarab': {
    name: 'Sun Scarab',
    art: 'desert-scarab',
    description: 'A golden beetle that rolls out of the dunes at anything that moves.',
    behavior: 'pack',
    active: 'day',
    level: 3,
    hp: 30,
    damage: 6,
    armor: 3,
    ward: 1,
    cooldown: 1.2,
    speed: 3,
    notice: 4,
    xp: 16,
    gold: [1, 5],
    drops: [{ item: 'scarab-shell', chance: 0.45 }, { item: 'goat-horn', chance: 0.25 }, { item: 'tonic', chance: 0.15 }],
    respawnSeconds: 25,
    size: 'tiny',
  },
};

// --- NPCs and quests -------------------------------------------------------

export type QuestGoal =
  | { kind: 'talk'; npc: string }
  | { kind: 'defeat'; creature: string; count: number }
  /** Bring these things; they are handed over when the quest is. */
  | { kind: 'gather'; items: InventorySlot[] };

export interface QuestDef {
  title: string;
  giver: string;
  /** What the giver says when offering it. */
  offer: string;
  /** Said by the giver while it is in progress. */
  waiting: string;
  /** Said when it is completed. */
  thanks: string;
  goal: QuestGoal;
  requires?: string;
  /** Offered only to this Calling (a trial), and from this level. */
  calling?: CallingId;
  minLevel?: number;
  /** Who it is handed in to, when not the one who gave it (a trial ends with the Path mentor). */
  turnIn?: string;
  reward: { xp: number; gold: number; items?: InventorySlot[]; ability?: string };
  /** Made in the world editor: offered only while its land lays it (`RegionMap.quests`), not as a draft or once taken back. */
  edit?: boolean;
}

export const QUESTS: Record<string, QuestDef> = {
  'meet-bramble': {
    title: 'A Walk in the Woods',
    giver: 'sister-amala',
    offer: 'Come into the lantern-light, pilgrim. My feathers still shiver from the long Hush, yet the young God stirs at last. Follow the gloaming road west into the Whispering Woods and seek Old Bramble; the roots whisper to her quills.',
    waiting: 'Old Bramble keeps a warded hollow-tree cottage at the end of the western road. Step inside—her hearth still remembers its name.',
    thanks: 'Sister Amala sent you? Good—my quills have been prickling since dusk, and I need steady paws.',
    goal: { kind: 'talk', npc: 'old-bramble' },
    reward: { xp: 15, gold: 5, items: [{ item: 'tonic', qty: 2 }] },
  },
  'mushroom-trouble': {
    title: 'Mushroom Trouble',
    giver: 'old-bramble',
    requires: 'meet-bramble',
    offer: 'Old wishstuff has pooled in the peat, waking blind toadstools that choke my warding-herb beds and gnaw the root-wards. Drive four of them back into the loam before the Hush takes my garden. Press Space to strike.',
    waiting: 'Four walking mushrooms still root among the wards. Clear them out.',
    thanks: 'Good iron in your swing! The root-wards breathe easier already. Watch how an old thorn-warden puts weight behind a blow: Press 1 for a Power Strike.',
    goal: { kind: 'defeat', creature: 'walking-mushroom', count: 4 },
    reward: { xp: 40, gold: 15, items: [{ item: 'tonic', qty: 2 }], ability: 'power-strike' },
  },
  'crab-tolls': {
    title: 'Crab Tolls',
    giver: 'marina',
    offer: 'Some drowned lord once wished for sentries to hold the basalt tide-line. Now his crab knights still pace the black sand with shell-lances lowered, skewering any Lutran salvager who approaches the wrecks. Break three of their patrols for me.',
    waiting: 'Watch their shell-shields and needle lances along the black sand. Three crab knights.',
    thanks: 'My whiskers twitch easier with the tide-road clear. Take this from my salvage creel—you earned it.',
    goal: { kind: 'defeat', creature: 'crab-knight', count: 3 },
    reward: { xp: 60, gold: 25, items: [{ item: 'tonic', qty: 2 }] },
  },
  'scarab-swarm': {
    title: 'The Golden Swarm',
    giver: 'cactus-elder',
    offer: 'Fevered wishstuff from the Sun King\'s broken reign still burns inside those golden scarabs. They swarm every caravan that seeks our dark oasis water. Scatter three of them so the dunes may rest.',
    waiting: 'Their gilded shells still skitter across the burnt sand. Three sun scarabs.',
    thanks: 'Stillness returns to the oasis. Keep this carved horn—dead caravans carried it before the Hush swallowed their names.',
    goal: { kind: 'defeat', creature: 'sun-scarab', count: 3 },
    reward: { xp: 70, gold: 25, items: [{ item: 'goat-horn', qty: 1 }] },
  },
};

/** What an NPC says when there is no quest to talk about. */
export const NPC_GREETINGS: Record<string, string> = {
  'sister-amala': 'Keep close to the shrine\'s glow, Wishbearer. What is spoken here is remembered against the Hush.',
  'old-bramble': 'Mind the black roots and mind the spore-caps; half this forest has forgotten who planted it.',
  marina: 'Barnacles, black pearl and wreck-iron. Tell me what the tide spared you, and we will trade.',
  'cactus-elder': 'Drink while the oasis remembers it is water, traveller. My spines have outlived three dynasties.',
  // The five Sanctum mentors teach their Calling, and send its players on their trial at level 10 (trials.ts).
  'bramble-ursine-npc': 'Stand like petrified root against the dark, Wishbearer. I teach the Wardens; return at level 10, and I will send you to fallen Mossgate.',
  'tide-lutran-npc': 'Even in the blackest tide, wishstuff glimmers for those who dare spin it. I teach the Wishweavers; at level 10, the abyssal halls await.',
  'zephyr-falcon-npc': 'Keep your talons sharp and your sight above the mist. I teach the Rangers; at level 10, you will claim a high watch of your own.',
  'dune-scorpid-npc': 'Strike once from the gloaming and waste no venom. I teach the Duelists; at level 10, the Mirage Palace will test your edge.',
  'sylvan-cervid-npc': 'Press your hooves to the stone: the deep roots still hum beneath the Hush. I teach the Bellkeepers; at level 10, you will carry a memory-bell.',
};

/** The quest an NPC can offer this character now, if any. */
export function questOffered(c: Character, npc: string, land?: { quests?: string[] }): string | undefined {
  return Object.entries(QUESTS).find(
    ([id, q]) =>
      q.giver === npc &&
      (!q.edit || !!land?.quests?.includes(id)) &&
      !c.quests.some((s) => s.id === id) &&
      (!q.calling || q.calling === c.calling) &&
      c.level >= (q.minLevel ?? 0) &&
      (!q.requires || c.quests.some((s) => s.id === q.requires && s.done)),
  )?.[0];
}

/** Whether a defeat or gather quest is ready to hand in (gathering counts what is in the bag). */
export function questComplete(state: QuestState, c?: Character): boolean {
  const q = QUESTS[state.id];
  if (!q || state.done) return false;
  if (q.goal.kind === 'gather') return !!c && q.goal.items.every((i) => itemCount(c, i.item) >= i.qty);
  return q.goal.kind === 'defeat' && state.count >= q.goal.count;
}

/** Who a quest is handed in to. */
export function questTurnIn(id: string): string {
  const q = QUESTS[id]!;
  return q.goal.kind === 'talk' ? q.goal.npc : q.turnIn ?? q.giver;
}

/** True when a quest's reward (its coins and items) fits in the bag once what it asks for is handed over. */
export function questRewardFits(c: Character, state: QuestState): boolean {
  const q = QUESTS[state.id]!;
  const handed = q.goal.kind === 'gather' ? q.goal.items : [];
  return fitsAll(bagWithout(c, handed), [...(q.reward.gold ? [{ item: GOLD, qty: q.reward.gold }] : []), ...gearPieces(q.reward.items ?? [])]);
}

/** Gives a quest's rewards and marks it done (check questRewardFits first). Returns levels gained. */
export function completeQuest(c: Character, state: QuestState): number {
  const q = QUESTS[state.id]!;
  if (q.goal.kind === 'gather') for (const i of q.goal.items) takeItem(c, i.item, i.qty);
  state.done = true;
  if (q.reward.gold) putItem(c, GOLD, q.reward.gold);
  c.favor += QUEST_FAVOR;
  // Gear comes as pieces of its own, each in its own slot.
  for (const r of gearPieces(q.reward.items ?? [])) putItem(c, r.item, r.qty);
  if (q.reward.ability) learnAbility(c, q.reward.ability);
  return gainXp(c, q.reward.xp);
}

export function rewardText(id: string): string {
  const r = QUESTS[id]!.reward;
  const parts = [`${r.xp} XP`];
  if (r.gold) parts.push(`${r.gold} gold`);
  parts.push(`${QUEST_FAVOR} Favor`);
  for (const i of r.items ?? []) parts.push(`${i.qty > 1 ? `${i.qty} × ` : ''}${ITEMS[i.item]?.name ?? i.item}`);
  if (r.ability) parts.push(`the ${ABILITIES[r.ability]?.name ?? r.ability} ability`);
  return parts.join(', ');
}

export function questProgressText(state: QuestState, c?: Character): string {
  const q = QUESTS[state.id];
  if (!q) return '';
  if (q.goal.kind === 'talk') return `Talk to ${npcName(q.goal.npc)}`;
  if (q.goal.kind === 'gather') {
    if (questComplete(state, c)) return `Return to ${npcName(questTurnIn(state.id))}`;
    return `Bring ${q.goal.items.map((i) => `${ITEMS[i.item]?.name ?? i.item}: ${c ? Math.min(itemCount(c, i.item), i.qty) : 0}/${i.qty}`).join(', ')}`;
  }
  const name = CREATURES[q.goal.creature]?.name ?? q.goal.creature;
  if (state.count >= q.goal.count) return `Return to ${npcName(questTurnIn(state.id))}`;
  return `Defeat ${name}s: ${state.count}/${q.goal.count}`;
}

/** NPC names as said in lines like "Walk up to ... to trade". */
export const NPC_NAMES: Record<string, string> = {
  'sister-amala': 'Sister Amala',
  'old-bramble': 'Old Bramble',
  marina: 'Marina the Trader',
  'cactus-elder': 'the Cactus Elder',
  'bramble-ursine-npc': 'Bramble Ursine',
  'tide-lutran-npc': 'Tide Lutran',
  'zephyr-falcon-npc': 'Zephyr Falcon',
  'dune-scorpid-npc': 'Dune Scorpid',
  'sylvan-cervid-npc': 'Sylvan Cervid',
};

export function npcName(id: string): string {
  return NPC_NAMES[id] ?? id;
}
