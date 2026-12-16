// Everything else the server sends a player over the game WebSocket (protocol.ts).
import type { ContentEntry, WishCard } from '../content.ts';
import type { ShopDef, TradeOffer } from '../kit.ts';
import type { DraftView } from '../workshop.ts';
import type { MakeCount } from '../crafting/making.ts';
import type { Character, InventorySlot } from '../rpg.ts';
import type { DamageType } from '../weapons.ts';
import type { GaugeId } from '../rpg/gauges.ts';
import type { PathChoice } from '../trials.ts';
import type { ChatChannel, HistoryMessage } from './client.ts';
import type { SkyMessage, SnapshotMessage, WelcomeMessage } from './views.ts';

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
  /** What they say: a greeting, a quest's thanks or waiting words, a mentor's words. */
  text: string;
  /** What they are up to at this hour (routines.ts), shown apart from what they say. */
  doing?: string;
  /** A quest the NPC is offering, to accept or decline: its title, reward and the offer in their words. */
  offer?: { quest: string; title: string; reward: string; words: string };
  /** The NPC keeps a shop or teaches: the prices come from SHOPS. */
  shop?: boolean;
  /** The shop of someone given one in the world editor, which SHOPS does not know. */
  wares?: ShopDef;
  /** A Path mentor after the trial: the Paths the player may choose (trials.ts). */
  paths?: PathChoice[];
  /** Who they are and where they belong, under their name ("Night-blooming saguaro sage · The Oasis, Mirage Desert"). */
  role?: string;
  /** What the player can ask them now (lore/index.ts). */
  topics?: TopicView[];
  /** The question this message answers, when it answers one. */
  asked?: string;
  /** A line about what the answer was: a telling of a tale, and who knows more. */
  note?: string;
}

/** One question in the talk window. */
export interface TopicView {
  id: string;
  ask: string;
  /** Heard before: shown muted, still there to hear again. */
  heard?: boolean;
  /** A piece of a tale: its title, and how many of its tellings the player has heard. */
  tale?: { title: string; heard: number; of: number };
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
