import { DEFAULT_COMBAT_RULES, type CombatRules,
  ABILITIES,
  coreSkillsAt,
  keyWords,
  wisherOf,
  ITEMS,
  copyBase,
  makesCopies,
  type AcquiredHow,
  VIEW_RADIUS,
  Tile,
  type Character,
  type TileSpot,
  type CreatorCredit,
  type CreatureDef,
  type InventorySlot,
  type PlayerInfo,
  type RaceId,
  type RegionMap,
  type ServerMessage,
  type Status,
} from '@co-mmo/shared';
import type { Connection, RegionHooks } from './types.ts';
import type { Creature } from '../creature-brain.ts';
import type { GaugeState } from './gauges.ts';
import { levelWords } from './paths/words.ts';
import type { Townsperson } from '../townsfolk.ts';
import { nearestTile } from '../walkers.ts';
import type { HeldAction } from './held-actions.ts';
import type { MakingState } from './making.ts';

export type { Creature } from '../creature-brain.ts';
export type { Townsperson } from '../townsfolk.ts';

// What every system of a region shares: who and what is in it, and how to
// tell players about it. The Region owns one RegionState and hands it to
// each system (combat, creature minds, the kit, quests, bodies, chat).

/** A player in the region, as the simulation holds them. */
export interface PlayerState {
  info: PlayerInfo;
  conn: Connection;
  character: Character;
  x: number;
  y: number;
  /** The floor they are on (floors.ts): 0 the ground. */
  floor: number;
  /** The tile they are stepping onto, while they step (tiles/walker.ts). */
  to?: TileSpot;
  /** Gathering at a spot (region/gathering.ts): which, since and until when, and the tool in hand. */
  gathering?: { spot: string; started: number; until: number; tool: string };
  /** Making a recipe, one item after another (region/making.ts). */
  making?: MakingState;
  inputs: { seq: number; dx: number; dy: number }[];
  ack: number;
  chatTimes: number[];
  lastAttack: number;
  /** An attack, or a skill, that came a little before it was ready, done when it is (region/held-actions.ts). */
  heldAttack?: HeldAction;
  heldAbility?: HeldAction;
  /** Epoch ms of their last item use, for the cap of two a second (ITEM_USE_MS). */
  lastUse?: number;
  /** When the player last sorted their bag, to keep sorting to the item-use pace. */
  lastSort?: number;
  lastHurt: number;
  /** When each ability can be used again, epoch ms. */
  readyAt: Map<string, number>;
  /** Character changed this tick; send it once the tick ends. */
  dirty: boolean;
  /** People and creatures in view at the last snapshot. */
  crowd: number;
  /** Spreads players' snapshots over the ticks when they are not sent every tick. */
  phase: number;
  /** The body whose loot window is open, if any. */
  looting?: string;
  /** While Fallen at 0 HP (region/fallen.ts): when they wake at the shrine, epoch ms. */
  fallenUntil?: number;
  /** Whether they stood in a safe area last tick, to tell them when that changes (region/pvp.ts). */
  safe?: boolean;
  /** Quit mid-fight: still here, with no one at the keys, until the fight is over (region.ts, QUIT_FIGHT_MS). */
  quitting?: boolean;
  /** Running statuses (region/statuses.ts) and when a new stun can take again. */
  statuses: Status[];
  stunImmuneUntil?: number;
  /** The way they last walked, one step long: blinks and cones go this way when no creature is chosen. */
  facing?: { dx: number; dy: number };
  /** The stance they hold (effects/stance.ts), until used again or out of Energy. */
  stance?: { ability: string; amount: number };
  /** Their Calling's signature gauge (region/gauges.ts), once they have one. */
  gauge?: GaugeState;
  /** The creature or player they currently target, if any. */
  targetId?: string | null;
  /** Until when nothing can Slow or Root them (a Duelist's Dune Tempest, region/paths/duelist.ts). */
  steadfastUntil?: number;
}

/** A trap a player set (effects/trap.ts): it springs on the first creature to step close. */
export interface Trap {
  owner: string;
  ability: string;
  x: number;
  y: number;
  floor: number;
  radius: number;
  amount: number;
  /** Epoch ms when it crumbles unsprung. */
  until: number;
}

/** A summoned helper (effects/summon.ts): it stays by its owner and strikes what is near. */
export interface Helper {
  owner: string;
  ability: string;
  amount: number;
  radius: number;
  until: number;
  /** Epoch ms of its next strike. */
  nextAt: number;
}

/** Hallowed ground (a Bellkeeper's Sanctuary, region/skills/bellkeeper.ts): it heals and guards the party inside each second. */
export interface Zone {
  owner: string;
  ability: string;
  x: number;
  y: number;
  floor: number;
  radius: number;
  /** Health restored to each one inside, each second. */
  amount: number;
  until: number;
  /** Epoch ms of its next heal. */
  nextAt: number;
}

/** The double of sand a Mirage leaves where its Duelist stood (paths/duelist.ts), seen until they come out of hiding. */
export interface SandDouble {
  owner: string;
  x: number;
  y: number;
  floor: number;
  until: number;
}

/** Whose body a player's body is (combat decisions, step 3). */
export interface BodyOwner {
  id: string;
  name: string;
  race?: RaceId;
}

/** A player's body as the store keeps it, so it outlasts a restart. */
export interface SavedBody {
  id: string;
  region: string;
  x: number;
  y: number;
  floor: number;
  until: number;
  owner: BodyOwner;
  loot: InventorySlot[];
}

/** A defeated creature's body, or a player's: what it dropped waits there for anyone to take. */
export interface Body {
  id: string;
  kind: string;
  /** Its name and picture: the creature's, or for a player's body "body of <name>" and no picture (the client draws the player). */
  def: Pick<CreatureDef, 'name' | 'art'>;
  /** Set on a player's body: whose it was. They hear who takes their things. */
  owner?: BodyOwner;
  x: number;
  y: number;
  floor: number;
  /** Epoch ms when it fades away. */
  until: number;
  /** Who won it: the one who struck the last blow and party members who shared the fight. They hear what others take. */
  finders: string[];
  loot: InventorySlot[];
}

/** The people, creatures, NPCs and bodies in one region (or cell), and how to reach its players. */
export class RegionState {
  readonly players = new Map<string, PlayerState>();
  creatures: Creature[] = [];
  /** Bodies of defeated creatures, until they fade. */
  bodies: Body[] = [];
  bodyCount = 0;
  /** Traps set and helpers summoned by players here. */
  traps: Trap[] = [];
  helpers: Helper[] = [];
  /** Sand doubles left by Mirage: only seen, never struck. */
  doubles: SandDouble[] = [];
  /** Hallowed ground laid by players here. */
  zones: Zone[] = [];
  /** The tiles cones, lines and areas covered just now, shown for a moment with the tile marker. */
  shapes: { owner: string; tiles: TileSpot[]; floor: number; until: number }[] = [];
  /** The map's NPCs (the same objects as `map.npcs`, so it stays current) and those wishes added. */
  townsfolk: Townsperson[] = [];
  tickCount = 0;
  /** Someone in a land around this one may see over its edges (region/resting.ts); the world says so each tick. */
  seenFromAcross = true;
  /** The Owner's combat rules (God's View, Combat page), as the world last sent them. */
  combatRules: CombatRules = DEFAULT_COMBAT_RULES;

  constructor(
    readonly map: RegionMap,
    readonly hooks: RegionHooks,
    readonly now: () => number,
    public random: () => number,
  ) {}

  /** Delivers a message to everyone in this region. */
  broadcast(message: ServerMessage): void {
    for (const p of this.players.values()) p.conn.send(message);
  }

  /** Sends one player a message. */
  send(id: string, message: ServerMessage): void {
    this.players.get(id)?.conn.send(message);
  }

  /** A line in one player's log. */
  tell(id: string, text: string): void {
    const p = this.players.get(id);
    if (p) this.notice(p, text);
  }

  /** Someone enjoyed a wished thing; its wisher earns Creator XP (the world decides how much). */
  credit(thing: string, p: PlayerState, credit: CreatorCredit): void {
    // A crafted copy of a wished thing counts as the thing.
    const id = copyBase(thing);
    if (wisherOf(id)) this.hooks.creator?.(id, p.info.id, credit);
  }

  /** Tells a player something, here or wherever they are. */
  tellAnywhere(id: string, text: string): void {
    if (this.players.has(id)) this.tell(id, text);
    else this.hooks.tellAnywhere?.(id, text);
  }

  /** Saves a player's body as it is now, or that it is gone; creatures' bodies are not kept. */
  bodyChanged(b: Body, gone = false): void {
    if (!b.owner) return;
    this.hooks.playerBody?.({ id: b.id, region: this.map.def.id, x: b.x, y: b.y, floor: b.floor, until: b.until, owner: { ...b.owner }, loot: b.loot.map((s) => ({ ...s })) }, gone);
  }

  /** Records that pieces of gear came to a player, for each piece's owner history; other items are skipped. */
  owned(p: PlayerState, items: readonly string[], how: AcquiredHow): void {
    for (const item of items) if (makesCopies(ITEMS[item])) this.hooks.owner?.(item, p.info.name, how);
  }

  /** Records the gear that came into a player's bag since it held `before` (its item ids then) as theirs. */
  ownedSince(p: PlayerState, before: ReadonlySet<string>, how: AcquiredHow): void {
    this.owned(p, p.character.inventory.map((s) => s.item).filter((id) => !before.has(id)), how);
  }

  /** Tells the player, the region and the feed about levels gained. */
  levelUps(p: PlayerState, levels: number): void {
    if (!levels) return;
    this.notice(p, `You reached level ${p.character.level}! Every stat rose by ${levels}.`);
    // The Calling's core skills of the levels just reached (gainXp has taught them).
    const { calling, level } = p.character;
    for (let l = level - levels + 1; calling && l <= level; l++) {
      for (const id of coreSkillsAt(calling, l)) {
        if (p.character.abilities.includes(id)) this.notice(p, `You learned ${ABILITIES[id]!.name}. ${keyWords(p.character, id)}`);
      }
    }
    for (const line of levelWords(p.character, p.character.level - levels, p.character.level)) this.notice(p, line);
    this.broadcastSystem(`${p.info.name} reached level ${p.character.level}.`);
    this.hooks.journal?.(`${p.info.name} reached level ${p.character.level}.`, p.info.id);
  }

  /** The nearest tile of these kinds within a radius, on a floor (see nearestTile). */
  nearestTile(x: number, y: number, kinds: Tile[], radius: number, floor = 0): { tile: Tile; x: number; y: number } | undefined {
    return nearestTile(this.map, x, y, kinds, radius, floor);
  }

  /** Sends a player's character if it changed. */
  flush(p: PlayerState): void {
    if (!p.dirty) return;
    p.dirty = false;
    p.conn.send({ t: 'character', character: p.character });
  }

  /** A line in one player's log. */
  notice(p: PlayerState, text: string): void {
    p.conn.send({ t: 'notice', text });
  }

  /** Delivers a message to everyone within view of a point. */
  broadcastNear(at: { x: number; y: number }, message: ServerMessage): void {
    for (const p of this.players.values()) {
      if (Math.abs(p.x - at.x) <= VIEW_RADIUS && Math.abs(p.y - at.y) <= VIEW_RADIUS) p.conn.send(message);
    }
  }

  /** A system line for everyone in the region. */
  broadcastSystem(text: string): void {
    this.broadcast({ t: 'system', text, at: this.now() });
  }
}
