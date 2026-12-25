// How the server shows the world to a player: who they are, the region, the sky and each snapshot (protocol.ts).
import type { RaceId } from '../races.ts';
import type { RegionDef } from '../world.ts';
import type { SkyConfig, Weather } from '../sky.ts';
import type { Character } from '../rpg.ts';
import type { StatusId, StatusView } from '../rpg/statuses.ts';
import type { CreatureSizeTier } from '../walk.ts';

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
  /** A champion or a camp's leader (champions.ts): drawn a little bigger. */
  champion?: true;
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

/** A person of the town (an NPC), where they are strolling now; `size` once one is chosen for them (creature-size.ts npcSize), else as painted. */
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
