// Wished content: what the God's wish compiler produces, the checks it must
// pass, and how a granted wish becomes ordinary game data. Wishes are data
// the engine already understands (design doc, "How wishes become
// mechanics", layer 1), never code.

import { cleanStories, setWishedLore } from './lore/index.ts';
import { BIOMES, type BiomeId } from './biomes.ts';
import { RECIPES } from './kit.ts';
import { WISHED_REGIONS, type RegionDef } from './world.ts';
import { hashString } from './random.ts';
import { WISHED_MATERIAL_VALUE, cleanMaterial, type MaterialInfo } from './materials.ts';
import { isCopyId } from './copies.ts';
import { garmentMaterials, garmentRecipe, isGarmentSlot, wishedStyle } from './fashion-wishes.ts';
import { STYLE_CHOICES } from './fashion.ts';
import { RACES, isRace, type RaceId } from './races.ts';
import { CALLINGS, isCalling, type CallingId } from './classes.ts';
import { applyLoot, removeLoot } from './loot.ts';
import { applyFit, removeFit, type FitWish } from './asset-fit.ts';
import { applySize, removeSize, sizeArt, type SizeWish } from './creature-size.ts';
import { levelStats } from './creature-tune.ts';
import { cleanLight, type Light } from './light.ts';
import { SLEEPING_ABILITIES, switchMod, type ModSwitch } from './mods.ts';
import { WISHED_ABILITY_NUMBERS, wishedEffect, wishedStatus } from './wished-abilities.ts';
import type { StatusId } from './rpg/statuses.ts';
import { validMonsterSkills, type MonsterSkill } from './monster-gear.ts';
import type { BuildProblem } from './build-problems.ts';
import {
  ABILITIES,
  BEHAVIORS,
  BREAK_OFFS,
  type BreakOff,
  BEHAVIOR_NOTICE,
  CREATURES,
  EQUIP_SLOTS,
  ITEMS,
  NPC_GREETINGS,
  RARITIES,
  equipmentBonus,
  type AbilityDef,
  type AbilityEffect,
  type Behavior,
  type CreatureDef,
  type Drop,
  type EquipSlot,
  type InventorySlot,
  type ItemDef,
  type Rarity,
  type Stats,
} from './rpg.ts';
import {
  OFFHAND_FAMILIES,
  UNDEAD_WORDS,
  WEAPON_FAMILIES,
  WEAPON_FAMILY_IDS,
  creatureDefence,
  familyFromWords,
  offhandFromWords,
  shieldBlock,
  type OffhandFamily,
  type WeaponFamily,
} from './weapons.ts';

export type WishTier = 'minor' | 'moderate' | 'major' | 'engine' | 'refused';

/** How a wished thing should look; becomes an image prompt, or a tinted placeholder. */
export interface WishLook {
  /** The one feature you would recognise it by. */
  hook: string;
  /** Body and shape in a sentence. */
  body: string;
  /** Main colour as #rrggbb; tints the placeholder until the art is painted. */
  color: string;
  mood: string;
}

export interface ItemWish {
  kind: 'item';
  name: string;
  description: string;
  /** consumable items heal; trinkets and materials are kept; the rest are worn in that slot. */
  itemKind: 'consumable' | 'material' | 'trinket' | EquipSlot;
  heal?: number;
  /** Equipment: how rare it is (Common to Rare for wishes) and which stat it helps. */
  rarity?: Rarity;
  focus?: keyof Stats;
  /** Weapons: their family (sword, bow, staff...); off-hand items: shield, tome, orb or lantern. */
  family?: WeaponFamily | OffhandFamily;
  /** Gear that burns or glows: the light it casts while held. */
  light?: Light;
  /** Materials: family, tier (1 or 2), at most one trait, home regions (materials.ts). */
  material?: MaterialInfo;
  /** Garments (head, body, cloak, feet): the region style it belongs to (fashion-wishes.ts). */
  style?: string;
  /** Garments: what its recipe takes, from its style's region. */
  materials?: InventorySlot[];
  look: WishLook;
}

/** A new way to make something from materials (design doc, Crafting: new recipes can be wished). */
export interface RecipeWish {
  kind: 'recipe';
  name: string;
  description: string;
  /** Existing item ids and how many of each it takes. */
  materials: InventorySlot[];
  /** The existing item it makes, and how many. */
  result: InventorySlot;
}

/** A new ability, taught by a scroll that appears in the wisher's bag. */
export interface AbilityWish {
  kind: 'ability';
  name: string;
  description: string;
  effect: AbilityEffect;
  /** The one status it adds, from those its effect may carry (wishedStatus). */
  status?: StatusId;
  /** How the scroll looks. */
  look: WishLook;
}

export interface CreatureWish {
  kind: 'creature';
  name: string;
  description: string;
  behavior: Behavior;
  /** Up only by day or only by night, asleep the rest; about at all hours when missing. */
  active?: 'day' | 'night';
  /** How it breaks off a chase (rpg.ts BreakOff); the way its behaviour fits when missing. */
  breakOff?: BreakOff;
  /** Up to four skills it uses in a fight (monster-gear.ts), checked by validMonsterSkills. */
  skills?: MonsterSkill[];
  level: number;
  /** How many appear around the wisher. */
  count: number;
  /** Existing item ids it may drop. */
  drops?: string[];
  look: WishLook;
}

export interface NpcWish {
  kind: 'npc';
  name: string;
  description: string;
  /** What they say when spoken to. */
  greeting: string;
  /** What they tell when asked (lore/stories.ts). */
  stories?: { ask: string; says: string }[];
  look: WishLook;
}

/**
 * A player's own look, described in words when the character is created:
 * their first, free wish (design doc, Characters and progression).
 */
export interface PlayerLookWish {
  kind: 'player';
  /** The player's name. */
  name: string;
  /** Their words, as written. */
  description: string;
  look: WishLook;
  /** Their people, which decides the body the painter draws (docs/races.md). */
  race?: RaceId;
}

/**
 * A player changes their own people or Calling, or both (docs/classes.md,
 * Changing Calling): a Moderate wish made in the Workshop, never by prayer,
 * like a new look. It changes only the wisher's character.
 */
export interface CallingWish {
  kind: 'calling';
  name: string;
  description: string;
  race?: RaceId;
  calling?: CallingId;
}

/**
 * A Calling Wish (calling-wish.ts): one of the wisher's skills gets a new
 * name and look; its numbers stay the world's. Free, at levels 10 and 20.
 */
export interface SkillLookWish {
  kind: 'skill';
  /** The ability id it reshapes. */
  skill: string;
  /** The skill's new name. */
  name: string;
  description: string;
  look: WishLook;
}

/** A creature a wished region brings: one that already exists, or a new one. */
export type RegionCreature =
  | { existing: string; count: number }
  | (Omit<CreatureWish, 'kind' | 'level'> & { existing?: undefined });

/**
 * A new region beyond the world's edge (design doc, World structure: new
 * regions are added at the world's edges when players wish for them). Its
 * biome, danger, how wild it is, its creatures and its one person are data;
 * the layout is generated from them, the same on server and client.
 */
export interface RegionWish {
  kind: 'region';
  name: string;
  description: string;
  biome: BiomeId;
  /** 1 to 6: wished creatures there are this level. */
  danger: number;
  /** How thick each grows, 0 (none) to 3. */
  trees: number;
  rocks: number;
  water: number;
  creatures: RegionCreature[];
  npc?: Omit<NpcWish, 'kind'>;
}

/**
 * Things a creature that already exists may drop when defeated. A wish adds
 * them to what it drops; God's View sets its whole list (design: Loot tab).
 */
export interface LootWish {
  kind: 'loot';
  name: string;
  description: string;
  /** The creature's id. */
  creature: string;
  drops: Drop[];
  /** add: joins what it drops already (wishes); set: becomes its whole list (God's View). */
  mode: 'add' | 'set';
}

export type WishDefinition = ItemWish | CreatureWish | NpcWish | PlayerLookWish | CallingWish | SkillLookWish | RecipeWish | AbilityWish | RegionWish | LootWish | SizeWish | FitWish;

/**
 * Wished things that have one picture of their own (not recipes, regions,
 * loot, a Calling, or a skill's new look, which is painted with the skill
 * effects in build plan step 10).
 */
export type PicturedWish = Exclude<WishDefinition, RecipeWish | RegionWish | LootWish | SizeWish | FitWish | CallingWish | SkillLookWish>;

/** Whether a wish paints a picture of its own (recipes and loot use pictures that exist; regions paint their parts). */
export function isPictured(def: Definition): def is PicturedWish {
  return def.kind !== 'recipe' && def.kind !== 'region' && def.kind !== 'loot' && def.kind !== 'size' && def.kind !== 'fit' && def.kind !== 'rule' && def.kind !== 'calling' && def.kind !== 'skill';
}

/** An item a scripted rule brings with it (fish for fishing, a rod). */
export type RuleItem = Omit<ItemWish, 'kind'>;

/**
 * A scripted rule: a new verb for the world (design doc, How wishes become
 * mechanics, layer 2). The script runs on the server in a sandbox; players
 * only ever see its name, how to play it and its items.
 */
export interface RuleWish {
  kind: 'rule';
  name: string;
  description: string;
  /** One line telling players how to use it ("Press E beside water while holding a Fishing Rod"). */
  howTo: string;
  /** Its own items, by short key; the script refers to them by that key. */
  items: Record<string, RuleItem>;
  /** Event script; stripped from what players receive. */
  script?: string;
}

export type Definition = WishDefinition | RuleWish;

/** pending and approved are for major and engine wishes, which people build. */
export type WishStatus = 'granted' | 'pending' | 'approved' | 'rejected' | 'rolled-back';

/** One entry in the content log, as every player sees it. */
export interface ContentEntry {
  id: string;
  wisher: { id: string; name: string };
  regionId: string;
  at: number;
  tier: WishTier;
  title: string;
  summary: string;
  status: WishStatus;
  favor: number;
  definition?: Definition;
  /** Where creatures and NPCs were placed. */
  placements?: { x: number; y: number }[];
  /** A wished region's square on the world grid. */
  cell?: { x: number; y: number };
  /** Painted art, once generated: a URL path. Until then a tinted placeholder is drawn. */
  art?: string;
  /** Painted art for the things a rule or region brings (items, creatures, its person), by id. */
  itemArt?: Record<string, string>;
  /** A wished region's biome kit (ground, water, trees, rocks), by art id, once painted. */
  kitArt?: Record<string, string>;
  /** Where the wish stands now, worked out by the server from its status, draft, test run and rule. */
  progress?: WishProgress;
  /** Made in God's View rather than wished (a creature's loot set there); `wisher` is who made it. */
  godsView?: boolean;
  /** Switched off by a Steward: out of the world until switched on again. */
  off?: ModSwitch;
  /** An Engine wish's mod id, which its code checks with `modOn`. */
  mod?: string;
  /** An Engine wish that takes an earlier wish's code change out again: that wish's id. */
  undoes?: string;
}

/**
 * Where a wish stands, in four plain states (plus closed for rejected or
 * undone wishes): the God working on it, waiting for a person, stuck on an
 * error, or done.
 */
export type WishProgressState = 'in-progress' | 'needs-input' | 'error' | 'done' | 'closed';

export interface WishProgress {
  state: WishProgressState;
  /** A few words, e.g. "Waiting for a Steward". */
  label: string;
  /** Why, or what happens next. */
  detail?: string;
  /** Where to follow it: the pull request or issue a coding agent works on. */
  link?: string;
}

/**
 * An Engine wish (or a Major wish the God could not script) being built as
 * a code change (design doc, Building Engine wishes automatically):
 * queued, being built on a GitHub issue, waiting for the Owner's review of
 * the pull request, merged and waiting for the Updates tab, then live. When
 * the pull request's checks fail, the coding agent fixes it before it goes
 * back to review. It can fail, be closed by the Owner, or be split into
 * smaller wishes. 'resolved' is an issue someone closed by hand on GitHub,
 * for example because another change already did it.
 */
export type BuildState = 'queued' | 'building' | 'fixing' | 'review' | 'merged' | 'live' | 'failed' | 'closed' | 'split' | 'resolved';

export interface BuildTrack {
  state: BuildState;
  /** When it entered this state. */
  at: number;
  /** The Owner's approval note, handed to the coding agent. */
  note?: string;
  /** The Owner allowed changes to sign-in, roles, the budget, keys and the sandbox. */
  allowCore?: boolean;
  issue?: { number: number; url: string };
  pr?: { number: number; url: string };
  /** The merge commit, so the server can tell when it is running it. */
  sha?: string;
  /** Why it failed, was closed or split, or why it still waits in the queue. */
  message?: string;
  /** A queued build that only a person can unblock (GitHub not connected yet). */
  held?: boolean;
  /** When the latest try started (its issue opened). */
  startedAt?: number;
  /** Tries so far (each opens a new issue). */
  tries?: number;
  /** The wisher heard that it went live. */
  told?: boolean;
  /** What went wrong on this and earlier tries, newest last, for the Wishes page. */
  problems?: BuildProblem[];
}

/** The parts of a content record (beyond the entry) that decide its progress. */
export interface WishTrack {
  build?: BuildTrack;
  draft?: { state: 'drafting' | 'ready' | 'failed' | 'impossible'; message?: string };
  test?: { passed: boolean; errors: string[]; summary: string[] };
  rule?: { paused: boolean; reason?: string };
}

export function wishProgress(entry: Pick<ContentEntry, 'status' | 'tier' | 'definition' | 'off'> & WishTrack): WishProgress {
  const { status, draft, test, rule, build } = entry;
  if (build?.state === 'resolved') {
    return { state: 'closed', label: 'Closed on GitHub', ...(build.message ? { detail: build.message } : {}), ...(build.issue ? { link: build.issue.url } : {}) };
  }
  if (status === 'rejected') return { state: 'closed', label: 'Not approved' };
  if (status === 'rolled-back') return { state: 'closed', label: 'Undone' };
  if (status === 'granted' && entry.off) {
    return { state: 'closed', label: 'Switched off', detail: `Switched off by ${entry.off.by}. A Steward can switch it on again in God's View.` };
  }
  if (build) {
    const built = buildProgress(status, build);
    if (built) return built;
  }
  if (status === 'granted') {
    if (rule?.paused) {
      const reason = rule.reason ?? '';
      return reason.startsWith('Paused by')
        ? { state: 'needs-input', label: 'Paused', detail: `${reason} A Steward can resume it in God's View.` }
        : { state: 'error', label: 'Stopped itself', detail: `${reason} A Steward can resume or roll it back in God's View.` };
    }
    return { state: 'done', label: entry.definition?.kind === 'rule' ? 'Live' : 'Done' };
  }
  if (status === 'approved') {
    return { state: 'needs-input', label: 'Approved, waiting to be built', detail: 'The God cannot build this alone yet; a person has to add it to the game.' };
  }
  // Pending.
  if (entry.tier === 'engine') return { state: 'needs-input', label: 'Waiting for the Owner', detail: 'Engine wishes change the game itself and need the Owner to approve them.' };
  if (entry.tier !== 'major') return { state: 'needs-input', label: 'Waiting for a Steward' };
  if (!draft) return { state: 'needs-input', label: 'Waiting for a Steward', detail: 'No rule drafted yet. A Steward can ask the God to draft one.' };
  if (draft.state === 'drafting') return { state: 'in-progress', label: 'The God is drafting a rule', detail: 'It is written, then put through a test run.' };
  if (draft.state === 'failed') return { state: 'error', label: 'Drafting failed', detail: `${draft.message ?? 'Unknown error.'} A Steward can ask the God to try again.` };
  // A drafted rule that failed its test run, even if a later try gave up.
  if (test && !test.passed) {
    return { state: 'error', label: 'Test run failed', detail: `${test.errors[0] ?? test.summary[0] ?? 'The drafted rule did not pass.'} A Steward can ask the God to revise it.` };
  }
  if (draft.state === 'impossible') return { state: 'needs-input', label: 'Waiting for a Steward', detail: `The God cannot make this a scripted rule: ${draft.message ?? ''}`.trim() };
  return { state: 'needs-input', label: 'Ready, waiting for a Steward', detail: 'The rule passed its test run and waits for approval.' };
}

/** Where a code-change wish stands; undefined hands back to the usual steps. */
function buildProgress(status: WishStatus, b: BuildTrack): WishProgress | undefined {
  const link = b.pr?.url ?? b.issue?.url;
  const withLink = (p: WishProgress): WishProgress => (link ? { ...p, link } : p);
  switch (b.state) {
    case 'live':
      return { state: 'done', label: 'Live' };
    case 'split':
      return { state: 'closed', label: 'Split into smaller wishes', detail: b.message };
    case 'resolved':
      return withLink({ state: 'closed', label: 'Closed on GitHub', detail: b.message });
    case 'closed':
      return status === 'pending'
        ? withLink({ state: 'needs-input', label: 'Waiting for the Owner', detail: `The pull request was closed${b.message ? `: ${b.message}` : '.'} Approve it to build again, or reject it.` })
        : undefined;
    case 'queued':
      return b.held
        ? { state: 'needs-input', label: 'Queued to be built', detail: b.message ?? 'Waiting for the Owner to connect GitHub.' }
        : { state: 'in-progress', label: 'Queued to be built', detail: b.message ?? 'It is built when the wishes before it are done.' };
    case 'building':
      return withLink({ state: 'in-progress', label: 'Being built', detail: 'A coding agent is writing the change and its tests.' });
    case 'fixing':
      return withLink({ state: 'in-progress', label: 'Fixing failed checks', detail: b.message ?? 'The checks on the change failed, so a coding agent is fixing it.' });
    case 'review':
      return withLink({ state: 'needs-input', label: "Waiting for the Owner's review", detail: 'The change passed its checks. The Owner merges it, asks for changes, or closes it.' });
    case 'merged':
      return withLink({ state: 'in-progress', label: 'Updating', detail: "Merged. It goes live when God's View's Updates tab pulls main and restarts the game." });
    case 'failed':
      return withLink({ state: 'error', label: 'Build failed', detail: `${b.message ?? 'The coding agent gave up.'} The Owner can try again or reject it.` });
  }
}

/** The wish card a player confirms before anything is built. */
export interface WishCard {
  id: string;
  tier: WishTier;
  title: string;
  summary: string;
  /** Favor it costs; 0 for wishes that wait for review. */
  cost: number;
  /** Where it will appear. */
  where: string;
  /** False when it waits for a Steward or the Owner instead of appearing now. */
  instant: boolean;
}

export const WISH_COSTS: Record<WishTier, number> = { minor: 2, moderate: 6, major: 0, engine: 0, refused: 0 };
export const MAX_WISHED_LEVEL = 6;
/** A wished drop comes at most this often, this many at a time, and a wish adds at most this many. */
export const MAX_WISHED_CHANCE = 0.5;
export const MAX_WISHED_DROP_QTY = 3;
export const MAX_WISHED_DROPS = 4;
/** The most lines a creature's loot may have when set in God's View. */
export const MAX_LOOT_LINES = 12;
export const MAX_WISHED_COUNT = 5;
export const MAX_WISHED_HEAL = 50;
export const MAX_RULE_ITEMS = 6;
export const MAX_SCRIPT_LENGTH = 8000;
/** Wished equipment is at most this rare; Epic and Legendary things are earned, not wished. */
export const MAX_WISHED_RARITY: Rarity = 'rare';
export const MAX_RECIPE_MATERIALS = 4;
/** A region is the biggest wish the God grants at once, and costs more than one creature. */
export const REGION_WISH_COST = 12;
/** Kinds of creature a wished region may bring, and how many of each at most. */
export const MAX_REGION_CREATURE_KINDS = 2;
export const MAX_REGION_CREATURES = 6;
export const MAX_RECIPE_RESULT = 3;

/** The tier a buildable wish costs: things for your bag are minor, the rest moderate. */
export function contentTier(def: WishDefinition): 'minor' | 'moderate' {
  // A creature's loot changes what everyone finds, so it weighs like a creature.
  return def.kind === 'item' || def.kind === 'recipe' || def.kind === 'player' || def.kind === 'skill' ? 'minor' : 'moderate';
}

/** Favor a buildable wish costs: its tier's price, more for a whole region. */
export function wishCost(def: WishDefinition): number {
  // A Calling Wish is free: it is earned at levels 10 and 20.
  if (def.kind === 'skill') return 0;
  return def.kind === 'region' ? REGION_WISH_COST : WISH_COSTS[contentTier(def)];
}

/** The id of the i-th new creature a wished region brings. */
export function regionCreatureId(entryId: string, i: number): string {
  return `${entryId}-c${i}`;
}

/** The id of the person a wished region brings. */
export function regionNpcId(entryId: string): string {
  return `${entryId}-npc`;
}

/** Things a region wish brings that each have a picture, by id. */
export function regionPictures(entryId: string, def: RegionWish): { id: string; def: CreatureWish | NpcWish }[] {
  const pictures: { id: string; def: CreatureWish | NpcWish }[] = [];
  def.creatures.forEach((c, i) => {
    if (c.existing === undefined) pictures.push({ id: regionCreatureId(entryId, i), def: { kind: 'creature', ...c, level: def.danger } });
  });
  if (def.npc) pictures.push({ id: regionNpcId(entryId), def: { kind: 'npc', ...def.npc } });
  return pictures;
}

/**
 * The region a granted region wish adds, laid out from its definition. Its
 * exits are worked out by the world from where it sits.
 */
export function regionFromWish(entry: Pick<ContentEntry, 'id' | 'wisher' | 'cell' | 'definition'>): RegionDef | undefined {
  const d = entry.definition;
  if (d?.kind !== 'region' || !entry.cell) return undefined;
  return {
    id: entry.id,
    name: d.name,
    biome: d.biome,
    seed: hashString(entry.id) % 100_000,
    at: { ...entry.cell },
    exits: {},
    wild: {
      danger: d.danger,
      trees: d.trees,
      rocks: d.rocks,
      water: d.water,
      creatures: d.creatures.map((c, i) => {
        if (c.existing !== undefined) {
          const known = CREATURES[c.existing];
          return { kind: c.existing, name: known?.name ?? c.existing, asset: known?.art ?? c.existing, count: c.count };
        }
        const id = regionCreatureId(entry.id, i);
        return { kind: id, name: c.name, asset: wishArtKey(id), count: c.count };
      }),
      ...(d.npc ? { npc: { id: regionNpcId(entry.id), name: d.npc.name, asset: wishArtKey(regionNpcId(entry.id)) } } : {}),
      wisher: entry.wisher.name,
    },
  };
}

/** The built-in picture each equipment slot is drawn with until its own is painted. */
const SLOT_ART: Partial<Record<EquipSlot, string>> = { weapon: 'item-wooden-sword', head: 'item-mushroom-hat', body: 'item-traveller-coat', cloak: 'item-pelt-cloak', feet: 'item-wolf-pelt', charm: 'item-scarab-charm' };

/** The art key a wished thing is drawn with. */
export function wishArtKey(id: string): string {
  return `wished-${id}`;
}

/** A rule item's id: the wish's id and the item's key. */
export function ruleItemId(entryId: string, key: string): string {
  return `${entryId}-${key}`;
}

/** Built-in art drawn (tinted) until a wish's own art is painted. */
export function placeholderArt(def: WishDefinition | RuleItem): string {
  const itemArt = (kind: ItemWish['itemKind']) => kind === 'consumable' ? 'item-tonic' : (SLOT_ART as Record<string, string>)[kind] ?? 'item-goat-horn';
  if (!('kind' in def)) return itemArt(def.itemKind);
  if (def.kind === 'item') return itemArt(def.itemKind);
  if (def.kind === 'ability' || def.kind === 'recipe' || def.kind === 'skill') return 'item-scroll';
  if (def.kind === 'npc') return 'sanctum-pilgrim';
  // A people's own body until the look is painted (races.ts).
  if (def.kind === 'player') return def.race ? RACES[def.race].body : 'zephyr-falcon';
  if (def.kind === 'calling') return 'zephyr-falcon';
  if (def.kind === 'region') return 'sanctum-shrine';
  if (def.kind === 'loot' || def.kind === 'size') return def.kind === 'size' ? sizeArt(def) : CREATURES[def.creature]?.art ?? 'woods-mushroom';
  if (def.kind === 'fit') return def.fit.asset;
  return def.behavior === 'chase' ? 'desert-scarab' : def.behavior === 'guard' ? 'shore-crab-knight' : 'woods-mushroom';
}

/**
 * Checks a compiled wish against the schema and the balance limits, and
 * returns a cleaned copy: lengths trimmed, numbers clamped, unknown drops
 * dropped. Throws with a message the God can relay when it cannot be fixed.
 */
export function validateDefinition(raw: unknown, opts: { styleOptional?: boolean } = {}): WishDefinition {
  const d = (raw ?? {}) as Record<string, unknown>;
  if (d.kind === 'loot') return validateLoot(d, false);
  const name = text(d.name, 40);
  const description = text(d.description, 240);
  if (!name) throw new WishError('It needs a name.');
  if (d.kind === 'recipe') return validateRecipe(name, description, d);
  const look = cleanLook(d.look);
  if (d.kind === 'item') {
    const slot = EQUIP_SLOTS.find((s) => s === d.itemKind);
    const itemKind = d.itemKind === 'consumable' || d.itemKind === 'material' ? d.itemKind : slot ?? 'trinket';
    const heal = itemKind === 'consumable' ? clamp(Math.round(Number(d.heal) || 20), 5, MAX_WISHED_HEAL) : undefined;
    // A wished material says its family, tier, trait and home regions, so recipes and crafts can use it.
    const material = itemKind === 'material' ? cleanMaterial(d.material, `${name} ${description}`) : undefined;
    if (!slot) return { kind: 'item', name, description, itemKind, ...(heal ? { heal } : {}), ...(material ? { material } : {}), look };
    const rarity = RARITIES.slice(0, RARITIES.indexOf(MAX_WISHED_RARITY) + 1).find((r) => r === d.rarity) ?? 'common';
    const focus = (['might', 'agility', 'wit', 'spirit', 'vigor'] as const).find((k) => k === d.focus);
    const light = cleanLight(d.light);
    const family = slot === 'weapon' ? weaponFamily(d.family, `${name} ${description}`) : slot === 'offhand' ? offhandFamily(d.family, `${name} ${description}`) : undefined;
    // A garment belongs to a region's style and is made from that region's materials (Region fashion plan).
    const garment = isGarmentSlot(slot) ? wishedGarment(d, `${name} ${description}`, slot, opts.styleOptional) : {};
    return { kind: 'item', name, description, itemKind, rarity, ...(focus ? { focus } : {}), ...(family ? { family } : {}), ...(light ? { light } : {}), ...garment, look };
  }
  if (d.kind === 'ability') {
    const effect = wishedEffect(d.effect);
    const status = wishedStatus(effect, d.status);
    return { kind: 'ability', name, description, effect, ...(status ? { status } : {}), look };
  }
  if (d.kind === 'creature') {
    const behavior: Behavior = BEHAVIORS.find((b) => b === d.behavior) ?? 'wander';
    const active = d.active === 'day' || d.active === 'night' ? d.active : undefined;
    const breakOff = BREAK_OFFS.find((b) => b === d.breakOff);
    const skills = validMonsterSkills(d.skills);
    const drops = Array.isArray(d.drops)
      ? d.drops.filter((i): i is string => typeof i === 'string' && !isCopyId(i) && !!ITEMS[i] && !ITEMS[i]!.bound).slice(0, 3)
      : [];
    return {
      kind: 'creature',
      name,
      description,
      behavior,
      ...(active ? { active } : {}),
      ...(breakOff ? { breakOff } : {}),
      ...(skills.length ? { skills } : {}),
      level: clamp(Math.round(Number(d.level) || 1), 1, MAX_WISHED_LEVEL),
      count: clamp(Math.round(Number(d.count) || 3), 1, MAX_WISHED_COUNT),
      drops,
      look,
    };
  }
  if (d.kind === 'npc') {
    const greeting = text(d.greeting, 280) || `Hello, traveller. I am ${name}.`;
    const stories = cleanStories(d.stories).map(({ ask, says }) => ({ ask, says }));
    return { kind: 'npc', name, description, greeting, ...(stories.length ? { stories } : {}), look };
  }
  if (d.kind === 'region') return validateRegion(name, description, d);
  throw new WishError('The God can only make items, creatures, people, recipes, abilities and new regions so far.');
}

/**
 * A region needs a biome (there is only one Sanctum), a danger level and at
 * least one kind of creature; a person is optional. New creatures are as
 * strong as the region is dangerous.
 */
function validateRegion(name: string, description: string, d: Record<string, unknown>): RegionWish {
  const biome = (Object.keys(BIOMES) as BiomeId[]).find((b) => b === d.biome && b !== 'sanctum');
  if (!biome) throw new WishError('A new region needs a land to be: meadows, woods, mushrooms, shore, snow, embers, desert, swamp or sky ruins.');
  const danger = clamp(Math.round(Number(d.danger) || 1), 1, MAX_WISHED_LEVEL);
  const level = (v: unknown, fallback: number) => clamp(Math.round(Number(v ?? fallback)), 0, 3);
  const creatures: RegionCreature[] = [];
  for (const raw of Array.isArray(d.creatures) ? d.creatures : []) {
    const c = (raw ?? {}) as Record<string, unknown>;
    const count = clamp(Math.round(Number(c.count) || 4), 1, MAX_REGION_CREATURES);
    if (typeof c.existing === 'string') {
      if (CREATURES[c.existing] && !creatures.some((x) => x.existing === c.existing)) creatures.push({ existing: c.existing, count });
    } else {
      try {
        const { kind: _k, level: _l, ...made } = validateDefinition({ ...c, kind: 'creature', level: danger }) as CreatureWish;
        creatures.push({ ...made, count });
      } catch (err) {
        if (!(err instanceof WishError)) throw err;
      }
    }
    if (creatures.length >= MAX_REGION_CREATURE_KINDS) break;
  }
  if (!creatures.length) throw new WishError('A new region needs at least one kind of creature to live there.');
  let npc: RegionWish['npc'];
  if (d.npc && typeof d.npc === 'object') {
    try {
      const { kind: _k, ...person } = validateDefinition({ ...(d.npc as object), kind: 'npc' }) as NpcWish;
      npc = person;
    } catch (err) {
      if (!(err instanceof WishError)) throw err;
    }
  }
  return {
    kind: 'region',
    name,
    description,
    biome,
    danger,
    trees: level(d.trees, 2),
    rocks: level(d.rocks, 1),
    water: level(d.water, 1),
    creatures,
    ...(npc ? { npc } : {}),
  };
}

/**
 * Loot for a creature that exists. A wish adds up to four things that can be
 * traded, each at most a 1 in 2 chance and three at a time; God's View
 * (`gods`) sets the whole list, anything that exists, at any chance.
 */
export function validateLoot(raw: unknown, gods: boolean): LootWish {
  const d = (raw ?? {}) as Record<string, unknown>;
  const creature = typeof d.creature === 'string' ? d.creature : '';
  const def = CREATURES[creature];
  if (!def) throw new WishError('Loot is for a creature that lives in the world. Which one?');
  const drops: Drop[] = [];
  for (const raw of Array.isArray(d.drops) ? d.drops : []) {
    const r = (typeof raw === 'string' ? { item: raw } : raw ?? {}) as Record<string, unknown>;
    const item = typeof r.item === 'string' ? r.item : '';
    if (isCopyId(item) || !ITEMS[item] || (!gods && ITEMS[item]!.bound) || drops.some((x) => x.item === item)) continue;
    const chance = Number(r.chance);
    drops.push({
      item,
      chance: gods
        ? clamp(Number.isFinite(chance) ? Math.round(chance * 100) / 100 : 0.25, 0.01, 1)
        : clamp(Number.isFinite(chance) ? Math.round(chance * 100) / 100 : 0.25, 0.05, MAX_WISHED_CHANCE),
      qty: clamp(Math.round(Number(r.qty) || 1), 1, gods ? 99 : MAX_WISHED_DROP_QTY),
    });
    if (drops.length >= (gods ? MAX_LOOT_LINES : MAX_WISHED_DROPS)) break;
  }
  if (!gods && !drops.length) throw new WishError(`Choose something that exists in the world for the ${def.name} to drop.`);
  const names = drops.map((x) => ITEMS[x.item]!.name);
  return {
    kind: 'loot',
    name: text(d.name, 40) || `${def.name} loot`,
    description: text(d.description, 240) || (names.length ? `The ${def.name} may drop ${names.join(', ')}.` : `The ${def.name} drops nothing.`),
    creature,
    drops,
    mode: gods ? 'set' : 'add',
  };
}

/** A wished garment's style and recipe materials; a garment naming no style cannot be made as content. */
function wishedGarment(d: Record<string, unknown>, words: string, slot: EquipSlot, optional = false): Pick<ItemWish, 'style' | 'materials'> {
  const style = wishedStyle(d.style, words);
  // A scripted rule's own items need no style: the Stewards review the rule.
  if (!style && optional) return {};
  if (!style) throw new WishError(`A hat, coat, cloak or pair of boots belongs to one region's style: ${STYLE_CHOICES.map(([, label]) => label).join(', ')}. Which is it?`);
  const materials = garmentMaterials(d.materials, style, slot);
  return { style, ...(materials.length ? { materials } : {}) };
}

/** A recipe must use things that exist, and give back no more than it takes. */
function validateRecipe(name: string, description: string, d: Record<string, unknown>): RecipeWish {
  // Never a crafted copy: only the people who make one can say how good it is.
  const tradable = (id: unknown): id is string => typeof id === 'string' && !isCopyId(id) && !!ITEMS[id] && !ITEMS[id]!.bound;
  const materials: InventorySlot[] = [];
  for (const m of Array.isArray(d.materials) ? d.materials : []) {
    const slot = (m ?? {}) as Record<string, unknown>;
    if (!tradable(slot.item) || materials.some((x) => x.item === slot.item)) continue;
    materials.push({ item: slot.item, qty: clamp(Math.round(Number(slot.qty) || 1), 1, 10) });
    if (materials.length >= MAX_RECIPE_MATERIALS) break;
  }
  const r = (d.result ?? {}) as Record<string, unknown>;
  if (!materials.length) throw new WishError('A recipe needs materials that exist in the world.');
  if (!tradable(r.item)) throw new WishError('A recipe has to make something that exists in the world.');
  if (materials.some((m) => m.item === r.item)) throw new WishError('A recipe cannot use what it makes.');
  const taken = materials.reduce((sum, m) => sum + m.qty, 0);
  const qty = clamp(Math.round(Number(r.qty) || 1), 1, Math.min(MAX_RECIPE_RESULT, taken));
  return { kind: 'recipe', name, description, materials, result: { item: r.item, qty } };
}

/**
 * Checks a compiled rule: its name, how to play it, up to six items and a
 * script of bounded length. The script itself is checked by running it in
 * the sandbox (server/src/rules.ts), not here.
 */
export function validateRule(raw: unknown): RuleWish {
  const d = (raw ?? {}) as Record<string, unknown>;
  const name = text(d.name, 40);
  if (!name) throw new WishError('The rule needs a name.');
  const script = typeof d.script === 'string' ? d.script.trim() : '';
  if (!script) throw new WishError('The rule has no script.');
  if (script.length > MAX_SCRIPT_LENGTH) throw new WishError(`The script is longer than ${MAX_SCRIPT_LENGTH} characters.`);
  const items: Record<string, RuleItem> = {};
  const rawItems = d.items && typeof d.items === 'object' ? (d.items as Record<string, unknown>) : {};
  for (const [key, value] of Object.entries(rawItems).slice(0, MAX_RULE_ITEMS)) {
    const k = key.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
    if (!k) continue;
    const { kind: _k, ...item } = validateDefinition({ ...(value as object), kind: 'item' }, { styleOptional: true }) as ItemWish;
    items[k] = item;
  }
  return {
    kind: 'rule',
    name,
    description: text(d.description, 300),
    howTo: text(d.howTo, 200) || 'Ask the Stewards how it works.',
    items,
    script,
  };
}

export class WishError extends Error {}

/**
 * A wished weapon's family: the one it names, or else the one its words
 * name ("Coral Spear"), or a sword. A family that does not exist is refused.
 */
function weaponFamily(raw: unknown, words: string): WeaponFamily {
  if (raw !== undefined && raw !== null && raw !== '') {
    const family = WEAPON_FAMILY_IDS.find((f) => f === raw);
    if (!family) throw new WishError(`A weapon must be one of these kinds: ${WEAPON_FAMILY_IDS.map((f) => WEAPON_FAMILIES[f].name.toLowerCase()).join(', ')}.`);
    return family;
  }
  return familyFromWords(words) ?? 'sword';
}

/** A wished off-hand item's family, when it names one or its words do; none otherwise. */
function offhandFamily(raw: unknown, words: string): OffhandFamily | undefined {
  return (Object.keys(OFFHAND_FAMILIES) as OffhandFamily[]).find((f) => f === raw) ?? offhandFromWords(words);
}

/** Stats for a wished creature come from its level, never from the wish itself. */
export function creatureFromWish(id: string, w: CreatureWish): CreatureDef {
  const l = w.level;
  return {
    name: w.name,
    art: wishArtKey(id),
    description: w.description,
    behavior: w.behavior,
    ...(w.active ? { active: w.active } : {}),
    ...(w.breakOff ? { breakOff: w.breakOff } : {}),
    // A skill hits at most twice as hard as its plain blow, whatever the wish said.
    ...(w.skills?.length ? { skills: w.skills.map((k) => ({ ...k, power: Math.min(k.power, levelStats(l).damage * 2) })) } : {}),
    level: l,
    ...levelStats(l),
    ...creatureDefence(l, UNDEAD_WORDS.test(`${w.name} ${w.description}`) ? 'undead' : undefined),
    cooldown: 1.3,
    // Hunters are quicker, and the timid quickest of all at running away.
    speed: w.behavior === 'chase' || w.behavior === 'pack' ? 2.8 : w.behavior === 'timid' ? 3 : 2.2,
    notice: BEHAVIOR_NOTICE[w.behavior] ?? 0,
    drops: (w.drops ?? []).map((item) => ({ item, chance: 0.25 })),
    respawnSeconds: 25,
  };
}

export function itemFromWish(id: string, w: ItemWish | RuleItem): ItemDef {
  const slot = EQUIP_SLOTS.find((s) => s === w.itemKind);
  if (slot) {
    const rarity = w.rarity ?? 'common';
    return {
      name: w.name,
      kind: 'equipment',
      art: wishArtKey(id),
      description: w.description,
      slot,
      rarity,
      bonus: equipmentBonus(slot, rarity, w.focus),
      ...gearFamily(slot, rarity, w),
      value: 10 * (RARITIES.indexOf(rarity) + 1),
      ...(w.light ? { light: w.light } : {}),
      ...('style' in w && w.style ? { style: w.style } : {}),
    };
  }
  return {
    name: w.name,
    kind: w.itemKind === 'consumable' ? 'consumable' : 'material',
    art: wishArtKey(id),
    description: w.description,
    ...(w.heal ? { heal: w.heal } : {}),
    ...(w.itemKind === 'material' ? wishedMaterial(w) : {}),
  };
}

/** A wished material's data and value; one wished before materials had data gets it from its words. */
function wishedMaterial(w: ItemWish | RuleItem): Pick<ItemDef, 'material' | 'value'> {
  const material = w.material ?? cleanMaterial(undefined, `${w.name} ${w.description}`);
  return { material, value: WISHED_MATERIAL_VALUE[material.tier] };
}

/** A wished weapon's family (older wishes get theirs from their words), or a shield's block. */
function gearFamily(slot: EquipSlot, rarity: Rarity, w: ItemWish | RuleItem): Partial<ItemDef> {
  const words = `${w.name} ${w.description}`;
  if (slot === 'weapon') {
    const named = WEAPON_FAMILY_IDS.find((f) => f === w.family);
    return { weapon: named ?? familyFromWords(words) ?? 'sword' };
  }
  if (slot !== 'offhand') return {};
  const offhand = (Object.keys(OFFHAND_FAMILIES) as OffhandFamily[]).find((f) => f === w.family) ?? offhandFromWords(words);
  if (!offhand) return {};
  return offhand === 'shield' ? { offhand, ...shieldBlock(rarity) } : { offhand };
}

/** Numbers for a wished ability come from its effect, a little below the built-in ones (wished-abilities.ts). */
export function abilityFromWish(w: AbilityWish): AbilityDef {
  const effect = wishedEffect(w.effect);
  const status = wishedStatus(effect, w.status);
  return { name: w.name, description: w.description, effect, ...WISHED_ABILITY_NUMBERS[effect], ...(status ? { status } : {}) };
}

/** The scroll a wished ability comes on; it shares the wish's id. */
export function scrollFromWish(id: string, w: AbilityWish): ItemDef {
  return {
    name: `Scroll of ${w.name}`,
    kind: 'scroll',
    art: wishArtKey(id),
    description: `Read it to learn ${w.name}: ${w.description}`.slice(0, 280),
    teaches: id,
    rarity: 'uncommon',
    value: 20,
  };
}

/** Who wished each thing into the world, by item, creature, person, recipe or ability id. */
const WISHERS = new Map<string, string>();

/** The player who wished for this thing, if anyone (for Creator XP). */
export function wisherOf(id: string): string | undefined {
  return WISHERS.get(id);
}

/**
 * Registers a granted wish's definitions with the shared registries, so the
 * server's rules and the client's screens treat it like built-in content.
 */
export function applyContent(entry: ContentEntry): void {
  if (entry.mod) switchMod(entry.mod, !entry.off);
  const d = entry.definition;
  if (!d) return;
  if (entry.status !== 'granted') return removeContent(entry);
  if (entry.off) return sleepContent(entry);
  if (d.kind === 'player' || d.kind === 'calling') return;
  WISHERS.set(entry.id, entry.wisher.id);
  if (d.kind === 'rule') {
    for (const [key, item] of Object.entries(d.items)) {
      ITEMS[ruleItemId(entry.id, key)] = itemFromWish(ruleItemId(entry.id, key), item);
      WISHERS.set(ruleItemId(entry.id, key), entry.wisher.id);
    }
  } else if (d.kind === 'item') {
    ITEMS[entry.id] = itemFromWish(entry.id, d);
    // A wished garment brings its recipe, under the same id, so switching the wish off takes both.
    if (d.style && d.materials?.length) RECIPES[entry.id] = garmentRecipe(entry.id, d.materials, d.rarity);
  }
  else if (d.kind === 'creature') CREATURES[entry.id] = creatureFromWish(entry.id, d);
  else if (d.kind === 'npc') {
    NPC_GREETINGS[entry.id] = d.greeting;
    setWishedLore(entry.id, cleanStories(d.stories), entry.wisher.name);
  }
  else if (d.kind === 'loot') applyLoot({ id: entry.id, at: entry.at, creature: d.creature, mode: d.mode, drops: d.drops });
  else if (d.kind === 'size') applySize(entry.id, { at: entry.at, ...(d.npc ? { npc: d.npc } : { creature: d.creature }), size: d.size });
  else if (d.kind === 'fit') applyFit(entry.id, { at: entry.at, fit: d.fit });
  else if (d.kind === 'recipe') RECIPES[entry.id] = { name: d.name, materials: d.materials, result: d.result, level: 1 };
  else if (d.kind === 'ability') {
    ABILITIES[entry.id] = abilityFromWish(d);
    ITEMS[entry.id] = scrollFromWish(entry.id, d);
  } else if (d.kind === 'region') {
    for (const picture of regionPictures(entry.id, d)) {
      if (picture.def.kind === 'creature') CREATURES[picture.id] = creatureFromWish(picture.id, picture.def);
      else {
        NPC_GREETINGS[picture.id] = picture.def.greeting;
        setWishedLore(picture.id, cleanStories(picture.def.stories), entry.wisher.name);
      }
      WISHERS.set(picture.id, entry.wisher.id);
    }
    const region = regionFromWish(entry);
    if (region) WISHED_REGIONS.set(entry.id, region);
  }
}

/**
 * A switched-off wish: its things leave the world, but what players hold
 * stays in their bags as a sleeping copy (no use, no gear bonus, no trade)
 * and its abilities stay in spellbooks unused, until it is switched on.
 */
function sleepContent(entry: ContentEntry): void {
  removeContent(entry);
  const d = entry.definition;
  if (d?.kind === 'item') ITEMS[entry.id] = asleep(itemFromWish(entry.id, d));
  else if (d?.kind === 'ability') {
    ITEMS[entry.id] = asleep(scrollFromWish(entry.id, d));
    SLEEPING_ABILITIES.add(entry.id);
  } else if (d?.kind === 'rule') {
    for (const [key, item] of Object.entries(d.items)) ITEMS[ruleItemId(entry.id, key)] = asleep(itemFromWish(ruleItemId(entry.id, key), item));
  }
}

/** A thing whose wish is switched off: it keeps its look and name and does nothing. */
function asleep(def: ItemDef): ItemDef {
  return { name: def.name, kind: 'material', art: def.art, bound: true, description: `${def.description} It sleeps for now: the wish that made it is switched off.` };
}

export function removeContent(entry: ContentEntry): void {
  SLEEPING_ABILITIES.delete(entry.id);
  if (entry.definition?.kind === 'rule') {
    for (const key of Object.keys(entry.definition.items)) {
      delete ITEMS[ruleItemId(entry.id, key)];
      WISHERS.delete(ruleItemId(entry.id, key));
    }
  }
  if (entry.definition?.kind === 'region') {
    for (const picture of regionPictures(entry.id, entry.definition)) {
      delete CREATURES[picture.id];
      delete NPC_GREETINGS[picture.id];
      setWishedLore(picture.id, undefined);
      WISHERS.delete(picture.id);
    }
    WISHED_REGIONS.delete(entry.id);
  }
  delete ITEMS[entry.id];
  delete CREATURES[entry.id];
  delete NPC_GREETINGS[entry.id];
  setWishedLore(entry.id, undefined);
  delete RECIPES[entry.id];
  delete ABILITIES[entry.id];
  removeLoot(entry.id);
  removeSize(entry.id);
  removeFit(entry.id);
  WISHERS.delete(entry.id);
}

export const MAX_LOOK_LENGTH = 300;

/** Colour words a look may mention, for the placeholder tint until it is painted. */
const LOOK_COLORS: [RegExp, string][] = [
  [/\b(crimson|scarlet|red)\b/, '#b13e53'],
  [/\b(orange|amber|copper)\b/, '#ef7d57'],
  [/\b(gold|golden|yellow|blond|blonde)\b/, '#e8c170'],
  [/\b(green|emerald|moss)\b/, '#38b764'],
  [/\b(teal|turquoise)\b/, '#257179'],
  [/\b(blue|azure|navy|sapphire)\b/, '#3b5dc9'],
  [/\b(purple|violet|lilac|plum)\b/, '#8a4fa8'],
  [/\b(pink|rose)\b/, '#e58fb5'],
  [/\b(brown|leather|chestnut)\b/, '#8b5a3c'],
  [/\b(white|silver|pale)\b/, '#d8dce6'],
  [/\b(black|dark|shadow)\b/, '#3a3550'],
  [/\b(grey|gray|ash)\b/, '#8a8aa0'],
];

/**
 * Turns a player's own words about how they look into their look wish.
 * Throws a WishError with a friendly message when there is nothing to draw.
 */
export function lookFromWords(name: string, raw: string, race?: RaceId): PlayerLookWish {
  const description = text(raw, MAX_LOOK_LENGTH);
  if (description.length < 3) throw new WishError('Tell the God a little about how you look.');
  const lower = description.toLowerCase();
  const color = LOOK_COLORS.find(([re]) => re.test(lower))?.[1] ?? '#c8a2c8';
  const first = description.split(/[.!?;]/)[0]!.trim();
  const who = race ? `A ${RACES[race].name} adventurer, ${RACES[race].animal}folk` : 'An adventurer';
  return {
    kind: 'player',
    name: text(name, 40),
    description,
    look: { hook: first.slice(0, 120) || description.slice(0, 120), body: `${who}: ${description}`.slice(0, 200), color, mood: 'warm and adventurous' },
    ...(race ? { race } : {}),
  };
}

/**
 * Checks a change of people or Calling a player shaped in the Wish Workshop.
 * Kept apart from validateDefinition so a prayer can never make one.
 */
export function validateCallingWish(raw: unknown): CallingWish {
  const d = (raw ?? {}) as Record<string, unknown>;
  const race = isRace(d.race) ? d.race : undefined;
  const calling = isCalling(d.calling) ? d.calling : undefined;
  if (!race && !calling) throw new WishError('Choose a new people, a new Calling, or both.');
  const what = [race && `one of the ${RACES[race].name}`, calling && `a ${CALLINGS[calling].name}`].filter(Boolean).join(' and ');
  return {
    kind: 'calling',
    name: calling ? `Called as a ${CALLINGS[calling].name}` : `Born again as a ${RACES[race!].name}`,
    description: `Become ${what}.`,
    ...(race ? { race } : {}),
    ...(calling ? { calling } : {}),
  };
}

/**
 * Checks a new look a player shaped for themself in the Wish Workshop. Kept
 * apart from validateDefinition so a prayer can never make anyone's look.
 */
export function validateLookWish(raw: unknown): PlayerLookWish {
  const d = (raw ?? {}) as Record<string, unknown>;
  const name = text(d.name, 40);
  const description = text(d.description, MAX_LOOK_LENGTH);
  if (!name) throw new WishError('It needs a name.');
  if (description.length < 3) throw new WishError('Tell the God a little about how you look.');
  return { kind: 'player', name, description, look: cleanLook(d.look), ...(isRace(d.race) ? { race: d.race } : {}) };
}

function cleanLook(raw: unknown): WishLook {
  const l = (raw ?? {}) as Record<string, unknown>;
  const color = typeof l.color === 'string' && /^#[0-9a-f]{6}$/i.test(l.color) ? l.color.toLowerCase() : '#c8a2c8';
  return {
    hook: text(l.hook, 120) || 'a striking silhouette',
    body: text(l.body, 200) || 'small and rounded',
    color,
    mood: text(l.mood, 60) || 'whimsical',
  };
}

function text(v: unknown, max: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}
