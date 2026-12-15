// What a browser sends the server over the game WebSocket (protocol.ts).
import type { CallingId } from '../classes.ts';
import type { RaceId } from '../races.ts';
import type { TradeOffer } from '../kit.ts';
import type { MakeCount } from '../crafting/making.ts';
import type { EquipSlot, Stats } from '../rpg.ts';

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

/** Ask the person beside you one of their questions (lore/index.ts); they answer in a `dialogue` message. */
export interface AskNpcMessage {
  t: 'askNpc';
  npc: string;
  topic: string;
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

/**
 * The belt's pouch (keys Q, R and F): put the bag's stack at `from` on key
 * `key`, take a key's stack back into the bag, or take one tonic from it
 * (for `target`, a player close by, when given).
 */
export type BeltMessage =
  | { t: 'belt'; action: 'put'; from: number; key: number }
  | { t: 'belt'; action: 'take'; key: number }
  | { t: 'belt'; action: 'use'; key: number; target?: string };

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
  | AskNpcMessage
  | AbilityMessage
  | HotbarMessage
  | BeltMessage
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
