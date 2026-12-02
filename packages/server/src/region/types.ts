// The shapes a region shares with the world, region servers and its own systems (region.ts).
import { Tile, type AcquiredHow, type BodyState, type Character, type ChatMessage, type ClientMessage, type CreatorCredit, type CreatureState, type EntityState, type NpcState, type PlayerInfo, type RegionDef, type ServerMessage, type Side, type SkyConfig, type Status } from '@co-mmo/shared';
import type { GaugeState } from './gauges.ts';
import type { SavedBody } from './state.ts';

export interface Connection {
  send(message: ServerMessage): void;
  close(reason: string): void;
  /** A snapshot already written as text by a region server, passed on as it is (region-link.ts, Outgoing). */
  sendSnapshot?(text: string, tick: number): void;
}

/** What a region needs from the world around it. */
export interface RegionHooks {
  /** Delivers a World-channel message to every region. */
  worldChat(message: ServerMessage): void;
  /** Players online across the whole world. */
  online(): number;
  /** Someone enjoyed a wished thing (fought, used, wore, crafted, learned or talked to it): its wisher earns Creator XP. */
  creator?(thingId: string, playerId: string, credit: CreatorCredit): void;
  /** Something a scripted rule may answer happened (an item used, E pressed, a creature defeated). */
  event?(type: 'use' | 'interact' | 'defeat', playerId: string, data: Record<string, string | number>): void;
  /** Delivers party and whisper chat, which can cross regions; returns why it could not. */
  route?(message: ChatMessage, to?: string): string | void;
  /** Everyone in a player's party, themself included. */
  party?(playerId: string): string[];
  /** Something worth a line in the "While you were away" feed. */
  journal?(text: string, playerId: string): void;
  /** A piece of gear came to a new owner, for its history (combat decisions, step 2). */
  owner?(item: string, name: string, how: AcquiredHow): void;
  /** A player's body was laid, taken from, or faded (`gone`): saved so it outlasts a restart (combat decisions, step 3). */
  playerBody?(body: SavedBody, gone?: boolean): void;
  /** A word for a player wherever they are, or nowhere when they are offline. */
  tellAnywhere?(playerId: string, text: string): void;
  /** The regions beyond this one's open edges, for players to see beside it. */
  neighbours?(): RegionDef[];
  /** Delivers a Region-channel line to every cell of a region that was split (see Cell). */
  regionChat?(message: ServerMessage): void;
  /** How the sky turns (the same on every server); the usual day and weather when missing. */
  sky?(): SkyConfig;
}

/**
 * One cell of a crowded region split into strips side by side (design doc,
 * Scaling without a cap). A cell runs the whole land but only the people,
 * creatures and NPCs within its strip; players walk from cell to cell, and
 * each sees across the border what the next cell shows it (see Ghosts).
 */
export interface Cell {
  /** The cell's name between servers: the region's id, ~ and its index. */
  key: string;
  index: number;
  count: number;
  /** The strip it runs: x0 <= x < x1, in tiles. */
  x0: number;
  x1: number;
}

/** What a cell shows of itself near a border, for players in the cell beside it to see. */
export interface Ghosts {
  players: EntityState[];
  creatures: CreatureState[];
  bodies: BodyState[];
  npcs: NpcState[];
}

/** Tile kinds scripted rules can ask about, by name. */
export const TILE_NAMES: Record<string, Tile> = { ground: Tile.Ground, path: Tile.Path, water: Tile.Water, tree: Tile.Tree, rock: Tile.Rock, floor: Tile.Floor, wall: Tile.Wall, door: Tile.Door, bridge: Tile.Bridge };

export type Departure =
  | { id: string; side: Side; died?: undefined; cell?: undefined }
  | { id: string; died: true; side?: undefined; cell?: undefined }
  /** Walked over a border into the next cell of a split region. */
  | { id: string; cell: number; side?: undefined; died?: undefined }
  /** Quit mid-fight, and the fight is over: out of the world now (QUIT_FIGHT_MS). */
  | { id: string; quit: true; side?: undefined; died?: undefined; cell?: undefined };

/** Interface for recording inputs and ticks on a Region. */
export interface RegionRecorderInterface {
  recordInput(playerId: string, message: ClientMessage): void;
  recordTick(tick: number, clock: number, departures: Departure[]): void;
}

export interface Leaving {
  info: PlayerInfo;
  conn: Connection;
  character: Character;
  x: number;
  y: number;
  /** What carries over into the next region, so walking on feels like one more step. */
  carry: Carry;
  /** Set when they asked to leave mid-fight: they are still here, and leave once it is over. */
  staying?: true;
}

/**
 * A player who quits while something is attacking them stays in the world,
 * defenceless, until nothing has hurt them for this long (combat decisions,
 * step 3): quitting is no escape from a fight.
 */
export const QUIT_FIGHT_MS = 15_000;

/**
 * A player's movement and timers as they cross into the next region: the
 * last input applied and those still waiting carry over, so no step the
 * player took is lost or replayed and their own prediction stays in step.
 */
export interface Carry {
  ack: number;
  inputs: { seq: number; dx: number; dy: number }[];
  lastAttack: number;
  lastHurt: number;
  readyAt: Map<string, number>;
  /** The floor they were on (floors.ts), so moving the region elsewhere keeps them upstairs. */
  floor?: number;
  /** While Fallen: when they wake at the shrine, so moving the region keeps their time. */
  fallenUntil?: number;
  /** Running statuses and stun immunity, which go with them. */
  statuses?: Status[];
  stunImmuneUntil?: number;
  /** Their signature gauge, which goes with them too. */
  gauge?: GaugeState;
  /** They quit mid-fight and stay in the world until it is over (QUIT_FIGHT_MS). */
  quitting?: boolean;
}
