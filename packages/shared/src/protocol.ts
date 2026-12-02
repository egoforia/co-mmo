// Messages exchanged over the game WebSocket. JSON for now; can move to a
// binary encoding later without changing these shapes.

import { isCalling, type CallingId } from './classes.ts';
import type { ContentEntry, WishCard } from './content.ts';
import { isRace, type RaceId } from './races.ts';
import type { ShopDef, TradeOffer } from './kit.ts';
import type { DraftView } from './workshop.ts';
import { isMakeCount, type MakeCount } from './crafting/making.ts';
import type { RegionDef } from './world.ts';
import type { SkyConfig, Weather } from './sky.ts';
import { BAG_SLOTS, EQUIP_SLOTS, MAX_STACK, MOST_STASH_SLOTS, isStat, type Character, type EquipSlot, type InventorySlot, type Stats } from './rpg.ts';
import type { DamageType } from './weapons.ts';
import type { StatusId, StatusView } from './rpg/statuses.ts';
import type { GaugeId } from './rpg/gauges.ts';
import type { PathChoice } from './trials.ts';
import type { CreatureSizeTier } from './walk.ts';

/**
 * Say: players nearby. Region: everyone in your region. Party: your party.
 * Whisper: one player. World: everyone online.
 */
export type ChatChannel = 'say' | 'region' | 'party' | 'whisper' | 'world';

export const CHAT_CHANNELS: readonly ChatChannel[] = ['say', 'region', 'party', 'whisper', 'world'];

export interface InputMessage {
  t: 'input';
  /** Increasing sequence number, echoed back as `ack` in snapshots. */
  seq: number;
  /** Direction intent, each -1, 0 or 1. */
  dx: number;
  dy: number;
}

/**
 * The newest snapshot the browser has received, sent a few times a second.
 * The server times how long snapshots take to arrive, and when a connection
 * falls behind it skips snapshots until it catches up, rather than queueing
 * ever older ones (socket-net.ts, SnapshotGate).
 */
export interface SeenMessage {
  t: 'seen';
  tick: number;
}

export interface ChatSendMessage {
  t: 'chat';
  channel: ChatChannel;
  text: string;
  /** Whisper: the name of the player to whisper to. */
  to?: string;
}

/** Asks the game server to answer at once, to time the round trip (the performance overlay). */
export interface PingMessage {
  t: 'ping';
  n: number;
}

/** How a piece of gear came to an owner (combat decisions, step 2). */
export type AcquiredHow = 'crafted' | 'bought' | 'looted' | 'given' | 'found';

/** One owner in a piece of gear's history, oldest first. */
export interface OwnerEntry {
  name: string;
  how: AcquiredHow;
  /** Epoch ms. */
  at: number;
}

/** Most pieces a history request may ask about at once. */
export const MAX_HISTORY_ASK = 40;

/** Asks for the owner history of pieces of gear (the item card shows it). */
export interface HistoryAskMessage {
  t: 'history';
  items: string[];
}

/** The owner histories asked for, by item id; a piece nobody recorded has an empty list. */
export interface HistoryMessage {
  t: 'history';
  histories: Record<string, OwnerEntry[]>;
}

/** Strike the nearest creature in reach. */
export interface AttackMessage {
  t: 'attack';
  /** The creature the player chose; the nearest in reach when missing or out of reach. */
  target?: string;
}

/** While Fallen: stop waiting for a friend and wake at the shrine now. */
export interface WakeMessage {
  t: 'wake';
}

/** Talk to the nearest NPC in reach, or search the nearest body, or act on the land. */
export interface InteractMessage {
  t: 'interact';
}

/**
 * The loot window of a fallen creature: take the thing at `index` (named by
 * `item`, so a stale index never takes something else), take everything, or
 * close the window. Whatever is left stays on the body for anyone to take.
 */
export interface LootActionMessage {
  t: 'loot';
  action: 'take' | 'all' | 'close';
  body: string;
  index?: number;
  item?: string;
}

export interface UseItemMessage {
  t: 'use';
  item: string;
  /** Another player nearby to use it on (a Tonic for a friend); yourself when missing. */
  target?: string;
}

/**
 * Arranges the bag (inventory refactor, step 4): `move` a stack from cell
 * `from` to cell `to` (merging onto the same thing, else swapping), `split`
 * `qty` off the stack in cell `from`, `sort` the whole bag, or `drop` `qty`
 * (the whole stack when missing) from cell `from` on the ground as a pile.
 */
export interface BagMessage {
  t: 'bag';
  action: 'move' | 'split' | 'sort' | 'drop';
  from?: number;
  to?: number;
  qty?: number;
}

/**
 * The shared stash (rpg/stash.ts): open it by a stash chest, put a bag stack
 * in (`index` is its bag cell) or take a stash stack out (`index` is its
 * stash cell); `qty` takes part of a stack, the whole of it when missing.
 */
export interface StashMessage {
  t: 'stash';
  action: 'open' | 'in' | 'out' | 'close';
  index?: number;
  qty?: number;
}

export interface AcceptQuestMessage {
  t: 'accept';
  quest: string;
}

/** Speak to the God, from anywhere. */
export interface PrayMessage {
  t: 'pray';
  text: string;
}

/** Confirm or turn down the wish card the God offered. */
export interface WishAnswerMessage {
  t: 'wish';
  card: string;
  confirm: boolean;
}

/** Teleport to a coordinate, floor, or different region/biome. */
export interface TeleportMessage {
  t: 'teleport';
  /** Target region/biome name or id; omitted means current region. */
  region?: string;
  /** Target X coordinate. */
  x?: number;
  /** Target Y coordinate. */
  y?: number;
  /** Target floor (0 for ground, positive for storeys, negative for catacombs). */
  floor?: number;
}

/**
 * The Wish Workshop: start a draft in a subcategory, change its fields, ask
 * the God about it or have the God fill in the rest, carry a Talk wish into
 * it (shape), send it to become a wish card, or drop it.
 */
export interface DraftMessage {
  t: 'draft';
  action: 'start' | 'edit' | 'ask' | 'fill' | 'shape' | 'sample' | 'send' | 'drop';
  category?: string;
  sub?: string;
  fields?: Record<string, unknown>;
  /** Fields the player wrote themselves, which the God must not change. */
  locked?: string[];
  /** What the player says to the God (ask). */
  say?: string;
  /** Start from the talk in the Talk tab: the God fills the new draft in from it. */
  carry?: boolean;
}

/** Tell the Stewards about a wished thing or a player that should not be here. */
export interface ReportMessage {
  t: 'report';
  kind: 'content' | 'player';
  /** A content entry id, or a player's name. */
  target: string;
  reason: string;
}

/** Wear an item from the bag, or take off what is worn in a slot. */
export interface EquipMessage {
  t: 'equip';
  item?: string;
  /** Unequip: the slot to empty. */
  slot?: EquipSlot;
}

/** A character from before Callings answers the "Choose your people and Calling" screen. */
export interface ChooseCallingMessage {
  t: 'chooseCalling';
  race: RaceId;
  calling: CallingId;
}

/** Choose (or change to) a Path at the Calling's Path mentor `npc`, after the trial (rpg/paths.ts). */
export interface ChoosePathMessage {
  t: 'choosePath';
  npc: string;
  path: string;
}

/** Place one free attribute point (docs/attributes.md, How attributes grow). */
export interface SpendPointMessage {
  t: 'spendPoint';
  stat: keyof Stats;
}

/** Arrange keys 1 to 6 from the spellbook: an ability id per key, or '' for none. The server checks each is known. */
export interface HotbarMessage {
  t: 'hotbar';
  slots: string[];
}

/** Use a learned ability on `target`: a creature id for attacks, a player id for heals and buffs; the server falls back when it is out of range. */
export interface AbilityMessage {
  t: 'ability';
  ability: string;
  target?: string;
}

/**
 * Make a recipe from materials in the bag, `count` times (one when missing,
 * "all" for as many as you can); each item takes CRAFT_MS. `stop` stops
 * making and needs no recipe.
 */
export interface CraftMessage {
  t: 'craft';
  recipe?: string;
  /** Which of their people's lifted attributes the maker leans toward (fashion.ts); the server checks it. */
  lean?: keyof Stats;
  count?: MakeCount;
  stop?: boolean;
}

/** Buy, sell, learn or take up a mastery at the NPC you are talking to. */
export interface ShopMessage {
  t: 'shop';
  action: 'buy' | 'sell' | 'learn' | 'master';
  npc: string;
  /** Buy and sell: the item; learn: the ability; master: the craft. */
  id: string;
  qty?: number;
  /** Master: the mastery given up for it. */
  replace?: string;
}

/**
 * Trading with another player nearby: ask them by name, answer, change what
 * you offer (which clears both confirmations), confirm, or call it off.
 */
export interface TradeActionMessage {
  t: 'trade';
  action: 'request' | 'accept' | 'decline' | 'offer' | 'confirm' | 'cancel';
  name?: string;
  offer?: TradeOffer;
}

/** Party actions: invite someone by name, answer an invite, or leave. */
export interface PartyActionMessage {
  t: 'party';
  action: 'invite' | 'accept' | 'decline' | 'leave';
  /** Invite: the player's name. */
  name?: string;
}

export type ClientMessage =
  | HistoryAskMessage
  | LootActionMessage
  | DraftMessage
  | EquipMessage
  | SpendPointMessage
  | ChooseCallingMessage
  | ChoosePathMessage
  | AbilityMessage
  | HotbarMessage
  | CraftMessage
  | ShopMessage
  | TradeActionMessage
  | PartyActionMessage
  | InputMessage
  | ChatSendMessage
  | AttackMessage
  | WakeMessage
  | InteractMessage
  | UseItemMessage
  | BagMessage
  | StashMessage
  | AcceptQuestMessage
  | PrayMessage
  | WishAnswerMessage
  | ReportMessage
  | TeleportMessage
  | PingMessage
  | SeenMessage;

export interface PlayerInfo {
  id: string;
  name: string;
  color: number;
  role: Role;
}

export type Role = 'player' | 'steward' | 'owner';

/** Clients rebuild the map from the shared region definition with this id. */
export interface RegionInfo {
  id: string;
  name: string;
  /** How to lay it out: the same on both sides, and it may be a wished region. */
  def: RegionDef;
}

/**
 * Sent on joining or entering a region, and again when the region changes
 * around the player (a new region was wished beyond one of its edges).
 */
export interface WelcomeMessage {
  t: 'welcome';
  you: PlayerInfo;
  region: RegionInfo;
  /** The regions around it on the world grid, corners too, drawn beside it as one map. */
  neighbours: RegionDef[];
  /** The last input the server applied; later ones the client predicted are replayed from here. */
  ack: number;
  x: number;
  y: number;
  /** The floor they are on (floors.ts), when not the ground. */
  floor?: number;
  tickRate: number;
  character: Character;
  /** The sky: how it turns, the server's clock to count the hour from, and this land's weather now. */
  sky: SkyView;
}

/** What a player's screen needs to show the hour and the weather. */
export interface SkyView {
  config: SkyConfig;
  /** The server's clock (epoch ms) when this was sent. */
  now: number;
  weather: Weather;
}

/** The weather over the player's land changed, or how the sky turns did (God's View, Sky tab). */
export interface SkyMessage {
  t: 'sky';
  weather: Weather;
  /** How the sky turns now, when it changed. */
  config?: SkyConfig;
  /** The server's clock (epoch ms) when this was sent, with `config`. */
  now?: number;
}

/** What a creature is doing, when it is more than going about its business. */
export type CreatureMood = 'asleep' | 'fleeing';

export interface EntityState {
  id: string;
  name: string;
  /** Their people (races.ts), whose body they wear until they describe a look of their own. */
  race?: RaceId;
  color: number;
  x: number;
  y: number;
  /** The floor it is on (floors.ts), when not the ground. */
  floor?: number;
  /** Health as a fraction of the maximum, 0 to 1. */
  health: number;
  /** The item shown in their right hand (see heldItem), when they wear one. */
  held?: string;
  /** The item shown in their left hand (see offHandItem), when they wear one. */
  offHeld?: string;
  /** Lying Fallen at 0 HP, waiting for a friend to raise them or to wake at the shrine. */
  fallen?: true;
  /** Their running statuses (rpg/statuses.ts), when they have any. */
  statuses?: StatusId[];
}

export interface CreatureState {
  id: string;
  kind: string;
  asset: string;
  name: string;
  x: number;
  y: number;
  /** The floor it is on (floors.ts), when not the ground. */
  floor?: number;
  health: number;
  /** How big it stands (hit-boxes.ts), when not medium: the browser keeps its player out of its body. */
  size?: CreatureSizeTier;
  mood?: CreatureMood;
  /** Its running statuses (rpg/statuses.ts), when it has any. */
  statuses?: StatusId[];
  /** The gear it shows in its right and left hands (monsterHeld), when it wears any: drawn where its hands were found. */
  held?: string;
  offHeld?: string;
  /**
   * The middle of the tile it is stepping onto, while it steps: the browser
   * draws a creature near its player on the server's present along this
   * step, never past its end (Interpolator.ahead).
   */
  to?: { x: number; y: number };
}

/** A defeated creature's body, lying where it fell until it fades. */
export interface BodyState {
  id: string;
  kind: string;
  asset: string;
  name: string;
  x: number;
  y: number;
  /** The floor it is on (floors.ts), when not the ground. */
  floor?: number;
  /** Something is still on it to take (anyone may). */
  loot: boolean;
  /** On a player's body: whose it is (and their people), so it is drawn as them. */
  owner?: string;
  race?: RaceId;
}

/** A person of the town (an NPC), where they are strolling now; `size` once one is chosen for their picture (creature-size.ts npcSize), else as painted. */
export interface NpcState {
  id: string;
  name: string;
  asset: string;
  x: number;
  y: number;
  /** The floor it is on (floors.ts), when not the ground. */
  floor?: number;
  /** Asleep for the night (or the day, for those who keep other hours). */
  asleep?: boolean;
  size?: CreatureSizeTier;
}

export interface SnapshotMessage {
  t: 'snapshot';
  tick: number;
  /** Last input sequence number the server applied for this player. */
  ack: number;
  x: number;
  y: number;
  /** The floor they are on (floors.ts), when not the ground; everyone below is on it too. */
  floor?: number;
  /** The tile you are stepping onto, while you step (tiles/walker.ts), so prediction replays from the same step. */
  to?: { tx: number; ty: number };
  hp: number;
  energy: number;
  /** While you lie Fallen: whole seconds left before you wake at the shrine. */
  fallen?: number;
  /** Your running statuses and the seconds each has left, when you have any. */
  statuses?: StatusView[];
  /** Other players inside the view radius. */
  players: EntityState[];
  /** Creatures inside the view radius. */
  creatures: CreatureState[];
  /** Bodies of defeated creatures inside the view radius. */
  bodies: BodyState[];
  /** NPCs inside the view radius. */
  npcs: NpcState[];
  /** What skills left inside the view radius (traps, Echoes, a hawk, a sand double), when there is any. */
  marks?: WorldMark[];
  online: number;
  /** Snapshots skipped just before this one because the connection had fallen behind (SeenMessage). */
  skipped?: number;
  /**
   * Things still in view but far off, left out of this snapshot to keep it
   * small (they come every other one): keep drawing them, walking on as they
   * were, until their next word.
   */
  kept?: string[];
}

/**
 * Something a skill leaves in the world that is only seen, never touched:
 * a trap, an Echo, hallowed ground, a spirit hawk, a sand double. Shown as
 * its painted picture (skill-art.ts), or not at all until that is painted.
 */
export interface WorldMark {
  id: string;
  asset: string;
  x: number;
  y: number;
  floor?: number;
}

export interface ChatMessage {
  t: 'chat';
  channel: ChatChannel;
  from: { id: string; name: string };
  /** Whisper: who it was sent to (the sender sees their own whisper too). */
  to?: { id: string; name: string };
  text: string;
  at: number;
}

export interface PartyMember {
  id: string;
  name: string;
  online: boolean;
  /** Region name while online. */
  region?: string;
}

/** Your party as it is now; null when you are in none. */
export interface PartyMessage {
  t: 'party';
  party: { leader: string; members: PartyMember[] } | null;
}

/** Someone asked you to join their party. */
export interface PartyInviteMessage {
  t: 'party-invite';
  from: { id: string; name: string };
}

/** What happened in the world since you last played, sent on joining. */
export interface AwayMessage {
  t: 'away';
  since: number;
  items: { at: number; text: string }[];
  /** Lines left out to keep the feed short. */
  more: number;
}

export interface SystemMessage {
  t: 'system';
  text: string;
  at: number;
}

/** What the performance overlay shows of the server (`GET /api/admin/perf`, Stewards and the Owner): the one running your region, and the whole world. */
export interface PerfView {
  /** Where you are: the region (or the part of a split region) and the server that runs it. */
  here?: {
    region: string;
    part?: number;
    parts?: number;
    players: number;
    creatures: number;
    server: string;
    tickMs: number;
    worstTickMs: number;
    ticksPerSecond: number;
    lagMs: number;
    worstLagMs: number;
    memoryMb: number;
    heapMb: number;
  };
  /** Players online, and how many servers share the regions. */
  online: number;
  servers: number;
  /** Ticks a second when a server keeps up. */
  tickRate: number;
}

/** The answer to a ping, carrying back its number. */
export interface PongMessage {
  t: 'pong';
  n: number;
}

export interface ErrorMessage {
  t: 'error';
  code: string;
  message: string;
}

/** Someone or something took damage; drives hit flashes and numbers. */
export interface HitMessage {
  t: 'hit';
  /** Who struck: a player or creature id. */
  by: string;
  target: string;
  amount: number;
  /** The target was defeated by this hit. */
  defeated: boolean;
  /** The ability that struck, when it was one (bolts fly across the screen). */
  ability?: string;
  /** Physical (softened by Armor) or arcane (softened by Ward); physical when missing. */
  damage?: DamageType;
  /** A plain attack fired from a distance (bow, wand...), not struck in reach. */
  ranged?: boolean;
}

/**
 * Sent instead of joining to a character from before Callings: they choose
 * a people and Calling first (docs/classes.md, Migration).
 */
export interface CallingNeededMessage {
  t: 'callingNeeded';
  level: number;
}

/** The player's own character changed (XP, items, quests, level...). */
export interface CharacterMessage {
  t: 'character';
  character: Character;
}

/**
 * Walks or other pictures (a painted normal map) were painted or painted
 * again while you play: fetch the art list again and swap them in, so
 * walkers on screen step with them.
 */
export interface ArtMessage {
  t: 'art';
  /** The walk strips and pictures that changed, by art key. */
  walks: string[];
}

/** The shared stash as it is now, after opening it or each change; `open` false when it closed (walked away). */
export interface StashViewMessage {
  t: 'stash';
  open: boolean;
  slots: InventorySlot[];
  /** How many slots it holds. */
  size: number;
}

/** Something happened to you worth a line in the log ("+7 XP"). */
export interface NoticeMessage {
  t: 'notice';
  text: string;
}

/**
 * Making (crafting/making.ts): which recipe, the tool in hand, how long the
 * item under way takes, and how many are done of how many. Without a recipe,
 * making stopped.
 */
export interface MakingMessage {
  t: 'making';
  recipe?: string;
  tool?: string;
  ms?: number;
  done?: number;
  total?: MakeCount;
}

/** Gathering at a spot (gathering.ts) began, with the tool shown in the hand and how long it takes; without a tool, it stopped. */
export interface GatherMessage {
  t: 'gather';
  tool?: string;
  ms?: number;
}

export interface DialogueMessage {
  t: 'dialogue';
  npc: { id: string; name: string; asset: string };
  text: string;
  /** A quest the NPC is offering, to accept or decline. */
  offer?: { quest: string; title: string; reward: string };
  /** The NPC keeps a shop or teaches: the prices come from SHOPS. */
  shop?: boolean;
  /** The shop of someone given one in the world editor, which SHOPS does not know. */
  wares?: ShopDef;
  /** A Path mentor after the trial: the Paths the player may choose (trials.ts). */
  paths?: PathChoice[];
}

/** A fallen creature's loot, as its window shows it. */
export interface LootView {
  /** The body's id. */
  id: string;
  /** The creature's name and picture. */
  name: string;
  asset: string;
  /** What is still on it, in order. */
  items: InventorySlot[];
}

/**
 * Opens or refreshes the loot window (someone took something), or closes it
 * (null: you walked away, or the body faded).
 */
export interface LootMessage {
  t: 'loot';
  loot: LootView | null;
}

/** A trade as one side sees it; null when it closed. */
export interface TradeView {
  with: { id: string; name: string };
  mine: TradeOffer;
  theirs: TradeOffer;
  /** Who has confirmed the current offers. */
  myConfirm: boolean;
  theirConfirm: boolean;
}

export interface TradeMessage {
  t: 'trade';
  trade: TradeView | null;
}

/** An ability you used is resting for this long. */
export interface CooldownMessage {
  t: 'cooldown';
  ability: string;
  seconds: number;
}

/** Your signature gauge changed (rpg/gauges.ts): its pips, and whether your next spell is Woven. */
export interface GaugeMessage {
  t: 'gauge';
  gauge: GaugeId;
  pips: number;
  woven?: boolean;
}

/** Someone nearby asked to trade with you. */
export interface TradeRequestMessage {
  t: 'trade-request';
  from: { id: string; name: string };
}

/** The player's Workshop draft and its preview, or null when there is none. */
export interface DraftUpdateMessage {
  t: 'draft';
  view: DraftView | null;
  /** The God changed the draft: the form shows its new values. */
  god?: boolean;
  /** "Shape this wish" needs a kind of wish picked first; the God then fills it in from the talk. */
  pick?: boolean;
}

/** The God speaks, and may offer a wish card. */
export interface GodMessage {
  t: 'god';
  say: string;
  card?: WishCard;
}

/**
 * Wished content. `replace` carries the whole log (on joining); otherwise
 * these entries are new or changed.
 */
export interface ContentMessage {
  t: 'content';
  entries: ContentEntry[];
  replace: boolean;
}

export type ServerMessage =
  | HistoryMessage
  | GatherMessage
  | MakingMessage
  | SkyMessage
  | LootMessage
  | DraftUpdateMessage
  | CooldownMessage
  | GaugeMessage
  | TradeMessage
  | TradeRequestMessage
  | PartyMessage
  | PartyInviteMessage
  | AwayMessage
  | WelcomeMessage
  | GodMessage
  | ContentMessage
  | HitMessage
  | CharacterMessage
  | CallingNeededMessage
  | NoticeMessage
  | StashViewMessage
  | ArtMessage
  | DialogueMessage
  | SnapshotMessage
  | ChatMessage
  | SystemMessage
  | PongMessage
  | ErrorMessage;

export function isClientMessage(value: unknown): value is ClientMessage {
  if (typeof value !== 'object' || value === null) return false;
  const m = value as Record<string, unknown>;
  if (m.t === 'input') {
    return (
      Number.isInteger(m.seq) &&
      isAxis(m.dx) &&
      isAxis(m.dy)
    );
  }
  if (m.t === 'chat') {
    return CHAT_CHANNELS.includes(m.channel as ChatChannel) && typeof m.text === 'string' &&
      (m.to === undefined || (typeof m.to === 'string' && m.to.length <= 64));
  }
  if (m.t === 'party') {
    return ['invite', 'accept', 'decline', 'leave'].includes(m.action as string) &&
      (m.name === undefined || (typeof m.name === 'string' && m.name.length <= 64));
  }
  if (m.t === 'attack') return m.target === undefined || isId(m.target);
  if (m.t === 'interact' || m.t === 'wake') return true;
  if (m.t === 'ping') return Number.isSafeInteger(m.n);
  if (m.t === 'history') return Array.isArray(m.items) && m.items.length <= MAX_HISTORY_ASK && m.items.every(isItemId);
  if (m.t === 'seen') return Number.isSafeInteger(m.tick) && (m.tick as number) >= 0;
  if (m.t === 'loot') {
    return ['take', 'all', 'close'].includes(m.action as string) && isId(m.body) &&
      (m.index === undefined || (Number.isInteger(m.index) && (m.index as number) >= 0 && (m.index as number) < 100)) &&
      (m.item === undefined || isItemId(m.item));
  }
  if (m.t === 'use') return isItemId(m.item) && (m.target === undefined || (typeof m.target === 'string' && m.target.length <= 64));
  if (m.t === 'bag') {
    const cell = (n: unknown) => n === undefined || (Number.isInteger(n) && (n as number) >= 0 && (n as number) < BAG_SLOTS);
    return ['move', 'split', 'sort', 'drop'].includes(m.action as string) && cell(m.from) && cell(m.to) &&
      (m.qty === undefined || (Number.isSafeInteger(m.qty) && (m.qty as number) > 0));
  }
  if (m.t === 'stash') {
    return ['open', 'in', 'out', 'close'].includes(m.action as string) &&
      (m.index === undefined || (Number.isInteger(m.index) && (m.index as number) >= 0 && (m.index as number) < MOST_STASH_SLOTS)) &&
      (m.qty === undefined || (Number.isSafeInteger(m.qty) && (m.qty as number) > 0));
  }
  if (m.t === 'accept') return typeof m.quest === 'string' && m.quest.length <= 64;
  if (m.t === 'pray') return typeof m.text === 'string';
  if (m.t === 'report') {
    return (m.kind === 'content' || m.kind === 'player') && typeof m.target === 'string' && m.target.length <= 64 && typeof m.reason === 'string';
  }
  if (m.t === 'wish') return typeof m.card === 'string' && m.card.length <= 64 && typeof m.confirm === 'boolean';
  if (m.t === 'draft') {
    return ['start', 'edit', 'ask', 'fill', 'shape', 'sample', 'send', 'drop'].includes(m.action as string) &&
      (m.category === undefined || isId(m.category)) && (m.sub === undefined || isId(m.sub)) &&
      (m.say === undefined || (typeof m.say === 'string' && m.say.length <= 400)) &&
      (m.carry === undefined || typeof m.carry === 'boolean') &&
      (m.locked === undefined || (Array.isArray(m.locked) && m.locked.length <= 30 && m.locked.every(isId))) &&
      (m.fields === undefined || (typeof m.fields === 'object' && m.fields !== null && JSON.stringify(m.fields).length <= 8000));
  }
  if (m.t === 'equip') {
    return isItemId(m.item) || EQUIP_SLOTS.includes(m.slot as EquipSlot);
  }
  if (m.t === 'spendPoint') return isStat(m.stat);
  if (m.t === 'chooseCalling') return isRace(m.race) && isCalling(m.calling);
  if (m.t === 'choosePath') return isId(m.npc) && isId(m.path);
  if (m.t === 'ability') return isId(m.ability) && (m.target === undefined || isId(m.target));
  if (m.t === 'hotbar') return Array.isArray(m.slots) && m.slots.length <= 6 && m.slots.every((s) => s === '' || isId(s));
  if (m.t === 'craft') return m.stop === true || (isId(m.recipe) && (m.lean === undefined || isStat(m.lean)) && (m.count === undefined || isMakeCount(m.count)));
  if (m.t === 'shop') {
    return ['buy', 'sell', 'learn', 'master'].includes(m.action as string) && isId(m.npc) && isItemId(m.id) &&
      (m.replace === undefined || isId(m.replace)) &&
      (m.qty === undefined || (Number.isInteger(m.qty) && (m.qty as number) > 0 && (m.qty as number) <= 99));
  }
  if (m.t === 'trade') {
    return ['request', 'accept', 'decline', 'offer', 'confirm', 'cancel'].includes(m.action as string) &&
      (m.name === undefined || (typeof m.name === 'string' && m.name.length <= 64)) &&
      (m.offer === undefined || (typeof m.offer === 'object' && m.offer !== null));
  }
  if (m.t === 'teleport') {
    return (
      (m.region === undefined || (typeof m.region === 'string' && m.region.length <= 64)) &&
      (m.x === undefined || (typeof m.x === 'number' && Number.isFinite(m.x))) &&
      (m.y === undefined || (typeof m.y === 'number' && Number.isFinite(m.y))) &&
      (m.floor === undefined || (typeof m.floor === 'number' && Number.isFinite(m.floor)))
    );
  }
  return false;
}

function isId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 64;
}

/** An item id, which may be a crafted copy's (copies.ts): those carry their maker and material, so they run longer. */
function isItemId(v: unknown): v is string {
  return typeof v === 'string' && v.length > 0 && v.length <= 200;
}

function isAxis(v: unknown): v is number {
  return v === -1 || v === 0 || v === 1;
}
