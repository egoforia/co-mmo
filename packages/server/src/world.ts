import {
  DEFAULT_COMBAT_RULES,
  type CombatRules,
  CREATOR_LEVEL_FAVOR,
  CREATOR_REPEAT_MS,
  CREATOR_XP,
  TICK_RATE,
  WEAKENED_MS,
  generateRegion,
  wisherOf,
  WORLD_REGIONS,
  ARCH_TESTBED_REGION,
  arrivalPoint,
  cellBeyond,
  openSides,
  linkRegions,
  nearestOpenSide,
  collides,
  outsideSide,
  type RegionDef,
  type Side,
  maxHp,
  type Character,
  type ChatMessage,
  type CreatorCredit,
  type ClientMessage,
  type TeleportMessage,
  type ContentEntry,
  type NpcPlacement,
  type PartyActionMessage,
  type PartyMessage,
  type PlayerInfo,
  type ServerMessage,
  type EntityInspection,
  DEFAULT_SKY,
  dayPhase,
  weatherAt,
  type SkyConfig,
  type Weather,
  type WorldEdit,
  type AcquiredHow,
} from '@co-mmo/shared';
import { Parties } from './parties.ts';
import { Region, type Cell, type Connection, type Departure, type Ghosts, type Leaving } from './region.ts';
import type { SavedBody } from './region/state.ts';
import { SplitRegion, cellsFor, placementsFor } from './split-region.ts';
import { across } from './region/beyond.ts';
import { STEADY, type SnapshotTuning } from './region/far.ts';
import type { CharacterOp, OpResult } from './character-ops.ts';
import type { DepartureData, LeavingData, Placement, RegionHandle, WorldState } from './region-link.ts';

/**
 * Where regions run. Without one every region runs in this process; the
 * region servers' coordinator gives one that puts them on region servers.
 */
export interface Hosting {
  /** Sets a region up on a host of the hosting's choosing, or undefined to run it here. */
  host(def: RegionDef, placements: Placement[], world: World, cell?: Cell): RegionHandle | undefined;
  /** The world changed in a way every region server must hear of (regions, who is online, parties). */
  changed?(state: WorldState): void;
  /** Wished things came into being or went away: region servers must know them before they are placed. */
  content?(entries: ContentEntry[]): void;
}

/** A region splits into cells once more than this many players are in it (design doc, Scaling without a cap). */
export const CELL_PLAYERS = 50;
/** A split region joins up again once it has stayed this much quieter for this long. */
const MERGE_SHARE = 0.75;
const MERGE_AFTER_MS = 30_000;

export interface SavedPlace {
  regionId: string;
  x: number | null;
  y: number | null;
  /** The floor they were on (floors.ts), when not the ground. */
  floor?: number;
}

/** Where a player is and who they are, for saving. */
export interface Place {
  id: string;
  regionId: string;
  x: number;
  y: number;
  floor?: number;
  character: Character;
}

/**
 * All regions, and the moves between them. Each region runs in this process
 * or on a region server (design doc, Scaling without a cap); the world
 * routes to it either way, and moves players between regions wherever they run.
 */
export class World {
  readonly regions = new Map<string, RegionHandle>();
  /** Wished things placed in each region, so a region set up again elsewhere gets them back. */
  private readonly placements = new Map<string, Placement[]>();
  /** Players on their way between regions (or regions between hosts); their inputs wait. */
  private readonly moving = new Set<string>();
  /** Moves still under way, so closing can wait for them. */
  readonly pending = new Set<Promise<unknown>>();
  /** Where new and moved regions run; unset, everything runs here. */
  hosting?: Hosting;
  private readonly where = new Map<string, string>();
  readonly parties: Parties;
  /** Names of party members who are offline, so the party list can still show them. */
  private readonly names = new Map<string, string>();
  /** Who last whispered to each player, for replying. */
  private readonly lastWhisper = new Map<string, string>();
  /** When a player last earned someone Creator XP for a thing, per kind of enjoyment. */
  private readonly credited = new Map<string, number>();
  /** Players see what stands just over a region edge (region/beyond.ts; NET_SEE_ACROSS=off turns it off). */
  seeAcross = true;
  /** How regions thin their snapshots out (region/far.ts), from the game's network choices; as before when unset. */
  tuning: SnapshotTuning = STEADY;
  /** The Owner's combat rules (God's View, Combat page), for every region here and on region servers. */
  private combat: CombatRules = DEFAULT_COMBAT_RULES;
  /** Players per cell before a region splits; a tuning value. */
  cellPlayers = CELL_PLAYERS;
  /** Regions being split or joined up right now. */
  private readonly resizing = new Set<string>();
  /** Since when each split region has been quiet enough to join up again. */
  private readonly quietSince = new Map<string, number>();
  private ticks = 0;
  /** Regions (or cells) running here that showed their edges last tick. */
  private readonly bordered = new Set<string>();
  /** Lands being laid out again after an edit, one after another per land. */
  private readonly reshaping = new Map<string, Promise<void>>();

  constructor(
    private readonly now: () => number = Date.now,
    private readonly random: () => number = Math.random,
    /** How the sky turns over every region (God's View's Sky tab, else DAY_MINUTES, WEATHER_MINUTES, WEATHER in .env); setSky changes it. */
    private skyConfig: SkyConfig = DEFAULT_SKY,
    /** The world editor's changes to a land, saved in the store; laid over it every time it is set up. */
    private readonly edits: (regionId: string) => WorldEdit[] = () => [],
  ) {
    this.parties = new Parties(now);
    // Each world keeps its own copies: wished regions change the exits.
    const launch = WORLD_REGIONS.map((def) => structuredClone(def));
    const links = linkRegions(launch);
    for (const def of launch) {
      def.exits = links.get(def.id) ?? {};
      this.regions.set(def.id, this.makeRegion(def));
    }
    // The workshop lands the game ships with, off the grid.
    const testbed = structuredClone(ARCH_TESTBED_REGION);
    this.regions.set(testbed.id, this.makeRegion(testbed));
  }

  /** Sets a region up wherever the hosting says, with what was wished into it; split into cells when asked. */
  private makeRegion(def: RegionDef, count = 1): RegionHandle {
    // Drafts stay in the editor (world-editor.ts) until published.
    const edits = this.edits(def.id).filter((e) => !e.draft);
    if (edits.length) def.edits = edits;
    else delete def.edits;
    const placements = this.placements.get(def.id) ?? [];
    const map = generateRegion(def);
    const cells = count > 1 ? cellsFor(def, map.width, count) : [];
    if (cells.length < 2) return this.hosting?.host(def, placements, this) ?? this.runHere(def, placements);
    const handles = cells.map((cell) => {
      const mine = placementsFor(placements, cell);
      return this.hosting?.host(def, mine, this, cell) ?? this.runHere(def, mine, cell);
    });
    return new SplitRegion(def, map, handles, (p) => this.track(p));
  }

  /** A region (or one cell of one) run in this process. */
  private runHere(def: RegionDef, placements: Placement[] = [], cell?: Cell): Region {
    const region: Region = new Region(def, {
      // A cell's Region channel reaches every cell of its region.
      ...(cell ? { regionChat: (m: ServerMessage) => this.regions.get(def.id)?.broadcast(m) } : {}),
      worldChat: (m) => this.broadcast(m),
      online: () => this.where.size,
      creator: (thing, playerId, credit) => this.creatorCredit(thing, playerId, credit),
      event: (type, playerId, data) => this.onEvent?.(type, playerId, data),
      route: (message, to) => this.route(message, to),
      party: (playerId) => this.parties.members(playerId),
      journal: (text, playerId) => this.onJournal?.(text, playerId),
      owner: (item, name, how) => this.onOwner?.(item, name, how),
      playerBody: (body, gone) => this.onPlayerBody?.(body, gone),
      tellAnywhere: (id, text) => this.sendTo(id, { t: 'notice', text }),
      // Every region around this one, corners too, so the world is drawn as one map.
      neighbours: () => this.neighbours(region.def),
      sky: () => this.sky,
    }, this.now, this.random, cell);
    for (const p of placements) {
      if (p.kind === 'creatures') region.addCreatures(p.id, p.spots);
      else region.addNpc(p.npc);
    }
    return region;
  }

  /**
   * Where the day is and the weather over a region now. Both follow from the
   * time and the land alone (its own weather when the world editor set one),
   * so this reads the same wherever the region runs.
   */
  skyOver(def: RegionDef): { phase: number; weather: Weather } {
    const now = this.now();
    return { phase: dayPhase(now, this.sky), weather: this.region(def.id)?.map.weather ?? weatherAt(def.id, def.biome, now, this.sky) };
  }

  /** How the sky turns over every region now. */
  get sky(): SkyConfig {
    return this.skyConfig;
  }

  /** A new way for the sky to turn, for every region here and on region servers; their players' hours move at once. */
  setSky(sky: SkyConfig): void {
    this.skyConfig = sky;
    this.stateChanged();
  }

  /** The regions around one, corners too. */
  neighbours(def: RegionDef): RegionDef[] {
    if (def.workshop) return [];
    return this.defs().filter((d) => d.id !== def.id && !d.workshop && Math.max(Math.abs(d.at.x - def.at.x), Math.abs(d.at.y - def.at.y)) === 1);
  }

  /** What every region server must know about the world: its regions, who is online, and parties. */
  state(): WorldState {
    const parties: Record<string, string[]> = {};
    for (const id of this.where.keys()) {
      const members = this.parties.members(id);
      if (members.length > 1) parties[id] = members;
    }
    return { defs: this.defs(), online: this.where.size, parties, sky: this.sky, borders: this.bordering(), tuning: this.tuning, combat: this.combat };
  }

  /** The Owner's combat rules now, and new ones for every region (God's View, Combat page). */
  get combatRules(): CombatRules {
    return this.combat;
  }

  set combatRules(rules: CombatRules) {
    this.combat = rules;
    this.stateChanged();
  }

  /** Regions with someone in a region beside them, corners too: those whose edges are worth showing. */
  private bordering(occupied = new Set(this.where.values())): string[] {
    if (!this.seeAcross) return [];
    return this.defs().filter((d) => this.neighbours(d).some((n) => occupied.has(n.id))).map((d) => d.id);
  }

  /**
   * A region (or one cell of it) showed what stands near its edges: each
   * region around it sees what lies within its sight, from its own corner.
   */
  border(key: string, ghosts: Ghosts): void {
    const region = this.regions.get(key.split('~')[0]!);
    if (!region || !this.seeAcross) return;
    for (const n of this.neighbours(region.def)) {
      this.regions.get(n.id)?.seeBeyond?.(key, across(ghosts, region.def, n, region.map.width));
    }
  }

  /** Wished things came into being or went away (wishes granted, restored or rolled back). */
  contentChanged(entries: ContentEntry[]): void {
    this.hosting?.content?.(entries);
  }

  private stateChanged(): void {
    this.hosting?.changed?.(this.state());
  }

  // --- Wished things in regions ------------------------------------------------

  /** Places a wished kind of creature in a region, here or on its region server. */
  placeCreatures(regionId: string, kind: string, spots: { x: number; y: number }[]): void {
    this.remember(regionId, { kind: 'creatures', id: kind, spots });
    this.regions.get(regionId)?.addCreatures(kind, spots);
  }

  /** Places a wished person in a region. */
  placeNpc(regionId: string, npc: NpcPlacement): void {
    this.remember(regionId, { kind: 'npc', npc });
    this.regions.get(regionId)?.addNpc(npc);
  }

  /** Every person (NPC) in the world, laid out or wished, once each: for the Art Studio's sizes. */
  people(): NpcPlacement[] {
    const found = new Map<string, NpcPlacement>();
    for (const region of this.regions.values()) for (const n of region.map.npcs) found.set(n.id, n);
    for (const list of this.placements.values()) for (const p of list) if (p.kind === 'npc') found.set(p.npc.id, p.npc);
    return [...found.values()];
  }

  /** Takes a wish's things out of every region. */
  unplace(id: string): void {
    for (const [regionId, list] of this.placements) {
      this.placements.set(regionId, list.filter((p) => (p.kind === 'creatures' ? p.id : p.npc.id) !== id));
    }
    for (const region of this.regions.values()) region.removeWish(id);
  }

  private remember(regionId: string, placement: Placement): void {
    const list = this.placements.get(regionId) ?? [];
    const key = placement.kind === 'creatures' ? placement.id : placement.npc.id;
    this.placements.set(regionId, [...list.filter((p) => (p.kind === 'creatures' ? p.id : p.npc.id) !== key || p.kind !== placement.kind), placement]);
  }

  /**
   * Sets a region up on another host (or this one again, as a restart):
   * everyone inside is taken out, the region is made afresh with what was
   * wished into it, and they are put back where they stood. `gone` names a
   * host that stopped and cannot answer, so its players are moved from what
   * they were last sent. `cells` splits it into that many cells, or joins it
   * up again (1); players see no change but the people around them.
   */
  async moveRegion(id: string, options: { gone?: string; cells?: number } = {}): Promise<void> {
    const old = this.regions.get(id);
    if (!old) return;
    const players = old.playerIds();
    for (const p of players) this.moving.add(p);
    try {
      const leaving = await takeAll(old, options.gone);
      if (this.regions.get(id) !== old) return;
      const fresh = this.makeRegion(old.def, options.cells ?? old.cells?.length ?? 1);
      this.regions.set(id, fresh);
      const handoff = options.cells !== undefined;
      for (const l of leaving) {
        fresh.join(l.info, l.conn, { x: l.x, y: l.y }, l.character, '', l.carry, handoff);
        this.where.set(l.info.id, id);
      }
    } finally {
      for (const p of players) this.moving.delete(p);
    }
  }

  /**
   * A land's edits changed: it is laid out again wherever it runs, everyone
   * in it put back where they stood (or the nearest open spot), and the
   * lands around it shown the change, since their players see across the
   * border. Edits to one land are laid one after another.
   */
  reshape(id: string): Promise<void> {
    const before = this.reshaping.get(id) ?? Promise.resolve();
    const next = before.then(async () => {
      const region = this.regions.get(id);
      if (!region) return;
      await this.moveRegion(id);
      this.stateChanged();
      for (const other of this.neighbours(region.def)) this.regions.get(other.id)?.welcomeAll();
    });
    const settled = next.catch((err) => console.error(`Laying out ${id} again failed:`, err)).finally(() => {
      if (this.reshaping.get(id) === settled) this.reshaping.delete(id);
    });
    this.reshaping.set(id, settled);
    this.track(settled);
    return next;
  }

  /** Every region's layout, launch and wished. */
  defs(): RegionDef[] {
    return [...this.regions.values()].map((r) => r.def);
  }

  /**
   * Adds a region on its square of the world grid, joined by roads to every
   * region beside it (design doc, World structure: the map grows outward).
   * Returns false when the square is taken.
   */
  addRegion(def: RegionDef): boolean {
    if (this.regions.has(def.id) || this.defs().some((d) => d.at.x === def.at.x && d.at.y === def.at.y)) return false;
    def.exits = linkRegions([...this.defs(), def]).get(def.id) ?? {};
    this.regions.set(def.id, this.makeRegion(def));
    // A workshop land stands off the grid: no roads change.
    if (!def.workshop) this.relink(def.at);
    this.stateChanged();
    return true;
  }

  /**
   * Takes a wished region out of the world (its wish was rolled back).
   * Anyone inside wakes at the shrine; the roads that led there close.
   */
  removeRegion(id: string): void {
    const region = this.regions.get(id);
    if (!region || id === this.home.def.id) return;
    const home = this.home;
    this.regions.delete(id);
    this.placements.delete(id);
    for (const playerId of region.playerIds()) {
      this.moving.add(playerId);
      this.track(settle(region.remove(playerId), (leaving) => {
        this.moving.delete(playerId);
        if (!leaving) return;
        this.where.set(playerId, home.def.id);
        home.join(leaving.info, leaving.conn, home.map.spawn, leaving.character, `${leaving.info.name} was carried back to ${home.def.name}.`);
        leaving.conn.send({ t: 'notice', text: `${region.def.name} faded from the world, and the God carried you back to the shrine.` });
        this.partyChanged(playerId);
      }));
    }
    this.relink(region.def.at);
    this.stateChanged();
  }

  /**
   * Gives every region whose neighbours changed its new roads, and shows the
   * change at `cell` to everyone in the regions around it, corners too.
   */
  private relink(cell: { x: number; y: number }): void {
    const links = linkRegions(this.defs());
    for (const region of this.regions.values()) {
      const exits = links.get(region.def.id) ?? {};
      if (JSON.stringify(exits) !== JSON.stringify(region.def.exits)) region.setExits(exits);
      else if (Math.max(Math.abs(region.def.at.x - cell.x), Math.abs(region.def.at.y - cell.y)) === 1) region.welcomeAll();
    }
  }

  /**
   * Where a region wished by this player would go: beyond the open edge of
   * their region nearest to them. Undefined when every edge has a neighbour.
   */
  openEdge(playerId: string): { region: RegionHandle; side: Side; cell: { x: number; y: number } } | undefined {
    const region = this.regionOf(playerId);
    const at = region?.position(playerId);
    if (!region || !at || region.def.workshop) return undefined;
    const side = nearestOpenSide(this.defs(), region.def, at.x, at.y, region.map.width);
    return side && { region, side, cell: cellBeyond(region.def, side) };
  }

  /** True when no region stands on this grid square. */
  cellFree(cell: { x: number; y: number }): boolean {
    return !this.defs().some((d) => d.at.x === cell.x && d.at.y === cell.y);
  }

  /**
   * The free grid square beside the world nearest to `cell`: where a wished
   * region goes when a land the game ships with now stands on its own square.
   */
  freeCellNear(cell: { x: number; y: number }): { x: number; y: number } {
    const defs = this.defs().filter((d) => !d.workshop);
    const free = defs.flatMap((d) => openSides(defs, d).map((side) => cellBeyond(d, side)));
    return free.sort((a, b) => Math.abs(a.x - cell.x) + Math.abs(a.y - cell.y) - (Math.abs(b.x - cell.x) + Math.abs(b.y - cell.y)) || a.y - b.y || a.x - b.x)[0] ?? cell;
  }

  /** Something worth a line in the "While you were away" feed (set by the app, which stores it). */
  onJournal?: (text: string, playerId: string) => void;

  /** A piece of gear came to a new owner (set by the app, which keeps its history). */
  onOwner?: (item: string, name: string, how: AcquiredHow) => void;

  /** A player's body was laid, taken from or faded (set by the app, which saves it so a restart keeps it). */
  onPlayerBody?: (body: SavedBody, gone?: boolean) => void;

  /**
   * Lays the player bodies saved before a restart back in their regions.
   * Called once at start, while every region still runs in this process;
   * a region moved to a region server later carries its bodies with it.
   */
  restoreBodies(saved: SavedBody[]): void {
    for (const def of new Set(saved.map((b) => b.region))) {
      this.local(def)?.addPlayerBodies(saved.filter((b) => b.region === def));
    }
  }

  /** Events for scripted rules: set by whoever runs them (the app, or a rule's test run). */
  onEvent?: (type: 'use' | 'interact' | 'defeat' | 'enter' | 'join', playerId: string, data: Record<string, string | number>) => void;

  /** Credits Creator XP to a player who is not online; returns Creator levels gained (set by the app, which owns storage). */
  offlineCreatorXp?: (playerId: string, amount: number) => number;

  /**
   * Someone enjoyed a thing another player wished for: its wisher earns
   * Creator XP (design doc, Characters and progression). Talking, using,
   * wearing, crafting and learning count once per player, thing and kind
   * every few minutes, so nobody farms a friend's creation.
   */
  creatorCredit(thing: string, playerId: string, credit: CreatorCredit): void {
    const wisher = wisherOf(thing);
    if (!wisher || wisher === playerId) return;
    if (credit !== 'defeat') {
      const key = `${playerId} ${thing} ${credit}`;
      const last = this.credited.get(key);
      if (last !== undefined && this.now() - last < CREATOR_REPEAT_MS) return;
      this.credited.set(key, this.now());
      if (this.credited.size > 10_000) this.credited.clear();
    }
    const amount = CREATOR_XP[credit];
    const region = this.regionOf(wisher);
    if (!region) {
      this.offlineCreatorXp?.(wisher, amount);
      return;
    }
    this.track(settle(region.change(wisher, { op: 'creatorXp', amount }), ({ levels }) => {
      if (!levels) return;
      const name = this.names.get(wisher);
      const level = region.character(wisher)?.creatorLevel;
      if (!level) return;
      region.tell(wisher, `✦ Others love what you wished into the world. You reached Creator level ${level} and earned ${levels * CREATOR_LEVEL_FAVOR} Favor.`);
      if (name) this.onJournal?.(`${name}'s creations earned them Creator level ${level}.`, wisher);
    }));
  }

  /** Sends one player a message, wherever they are. */
  sendTo(playerId: string, message: ServerMessage): void {
    this.regionOf(playerId)?.send(playerId, message);
  }

  get home(): RegionHandle {
    return this.regions.get(WORLD_REGIONS[0]!.id)!;
  }

  region(id: string): RegionHandle | undefined {
    return this.regions.get(id);
  }

  /** Inspect an entity in any region (local or remote), for Stewards and Owner. */
  async inspect(regionId: string, kind: 'player' | 'creature', id: string): Promise<EntityInspection | undefined> {
    const r = this.region(regionId) ?? this.unit(regionId);
    if (!r) return undefined;
    if (r.inspect) return r.inspect(kind, id);
    return undefined;
  }

  /** A region, or one cell of a split region, by its name between servers. */
  unit(key: string): RegionHandle | undefined {
    const region = this.regions.get(key.split('~')[0]!);
    return region?.cells ? region.cells.find((c) => c.key === key) : region?.key === key ? region : undefined;
  }

  /** Every region, with split regions as their cells: what actually runs somewhere. */
  units(): RegionHandle[] {
    return [...this.regions.values()].flatMap((r) => r.cells ?? [r]);
  }

  /** A cell on a region server showed its border: the cells beside it see it. */
  edge(key: string, ghosts: Ghosts): void {
    const region = this.regions.get(key.split('~')[0]!);
    const index = region?.cells?.findIndex((c) => c.key === key) ?? -1;
    if (region instanceof SplitRegion && index >= 0) region.edgeFrom(index, ghosts);
  }

  /** A region running in this process, for tests and tools that reach into the simulation. */
  local(id: string): Region | undefined {
    const region = this.regions.get(id);
    return region instanceof Region ? region : undefined;
  }

  regionOf(playerId: string): RegionHandle | undefined {
    const id = this.where.get(playerId);
    return id ? this.regions.get(id) : undefined;
  }

  has(playerId: string): boolean {
    return this.where.has(playerId);
  }

  join(info: PlayerInfo, conn: Connection, saved: SavedPlace, character: Character): void {
    // A second window replaces the first wherever it was, keeping its progress.
    const previous = this.regionOf(info.id);
    character = previous?.character(info.id) ?? character;
    // Back before a fight they quit was over: they take up where they stand.
    if (previous && this.quitting.delete(info.id)) {
      const at = previous.position(info.id);
      if (at) saved = { regionId: previous.def.id, x: at.x, y: at.y, ...(at.floor ? { floor: at.floor } : {}) };
    }
    if (previous && previous.def.id !== saved.regionId) {
      void settle(previous.remove(info.id, `${info.name} left.`), (left) => left?.conn.close('Signed in from another window.'));
    }
    const region = this.regions.get(saved.regionId) ?? this.home;
    this.where.set(info.id, region.def.id);
    this.names.set(info.id, info.name);
    region.join(info, conn, saved, character);
    this.partyChanged(info.id);
    this.stateChanged();
  }

  /** Takes a player out of the world; where they were comes back at once, or after their region server answers. */
  leave(playerId: string): Place | undefined | Promise<Place | undefined> {
    const region = this.regionOf(playerId);
    if (!region) return undefined;
    this.moving.delete(playerId);
    // Quitting mid-fight is no escape: the region keeps them until it is over, then says so (a `quit` departure).
    return settle(region.remove(playerId, undefined, true), (l) => {
      if (l?.staying) {
        this.quitting.add(playerId);
        return undefined;
      }
      if (this.where.get(playerId) === region.def.id) this.where.delete(playerId);
      this.partyChanged(playerId);
      this.stateChanged();
      return l && { id: playerId, regionId: region.def.id, x: l.x, y: l.y, ...(l.carry.floor ? { floor: l.carry.floor } : {}), character: l.character };
    });
  }

  /** Players who quit mid-fight and are still in the world until it is over. */
  private readonly quitting = new Set<string>();

  /** Where a player who quit mid-fight ended up, once they are out of the world (set by the app, which saves it). */
  onQuit?: (place: Place) => void;

  handle(playerId: string, message: ClientMessage): void {
    if (message.t === 'party') return this.partyAction(playerId, message);
    // On the way to another region: the step is dropped, and the player's own screen catches up from the last one applied.
    if (this.moving.has(playerId)) return;
    if (message.t === 'teleport') return this.teleport(playerId, message);
    this.regionOf(playerId)?.handle(playerId, message);
  }

  /** Finds a region by id, biome, or name (case-insensitive, exact then partial). */
  findRegion(query: string): RegionHandle | undefined {
    const q = query.trim().toLowerCase();
    if (!q) return undefined;
    const direct = this.regions.get(q);
    if (direct) return direct;

    for (const r of this.regions.values()) {
      if (r.def.id.toLowerCase() === q) return r;
      if (r.def.biome.toLowerCase() === q) return r;
      if (r.def.name.toLowerCase() === q) return r;
      if (r.def.name.toLowerCase().replace(/^the\s+/, '') === q) return r;
    }

    for (const r of this.regions.values()) {
      if (r.def.id.toLowerCase().includes(q)) return r;
      if (r.def.biome.toLowerCase().includes(q)) return r;
      if (r.def.name.toLowerCase().includes(q)) return r;
    }
    return undefined;
  }

  /** Teleports a player to a coordinate, floor, or different region/biome. */
  teleport(playerId: string, message: TeleportMessage): void {
    const fromRegion = this.regionOf(playerId);
    if (!fromRegion) return;

    let targetRegion = fromRegion;
    if (message.region) {
      const found = this.findRegion(message.region);
      if (!found) {
        const available = [...this.regions.values()].map((r) => `${r.def.name} (${r.def.id})`).join(', ');
        this.sendTo(playerId, {
          t: 'error',
          code: 'TELEPORT_FAILED',
          message: `Unknown region or biome "${message.region}". Available: ${available}`,
        });
        return;
      }
      targetRegion = found;
    }

    const hasCoords = message.x !== undefined && message.y !== undefined;
    const targetX = hasCoords ? message.x! : targetRegion.map.spawn.x;
    const targetY = hasCoords ? message.y! : targetRegion.map.spawn.y;
    const targetFloor = message.floor ?? 0;

    // Bounds check
    if (
      outsideSide(targetRegion.map, targetX, targetY) ||
      targetX < 0.5 ||
      targetY < 0.5 ||
      targetX >= targetRegion.map.width - 0.5 ||
      targetY >= targetRegion.map.height - 0.5
    ) {
      this.sendTo(playerId, {
        t: 'error',
        code: 'TELEPORT_BLOCKED',
        message: `Cannot teleport: coordinate (${targetX}, ${targetY}) is outside ${targetRegion.def.name}.`,
      });
      return;
    }

    // Collision check
    if (collides(targetRegion.map, targetX, targetY, targetFloor)) {
      const floorDesc =
        targetFloor > 0
          ? ` on Floor ${targetFloor}`
          : targetFloor < 0
            ? ` in Catacombs B${Math.abs(targetFloor)}`
            : '';
      this.sendTo(playerId, {
        t: 'error',
        code: 'TELEPORT_BLOCKED',
        message: `Cannot teleport: coordinate (${targetX}, ${targetY})${floorDesc} is blocked.`,
      });
      return;
    }

    // Execute teleport
    const name = fromRegion.nameOf(playerId) ?? 'Someone';
    const isDifferentRegion = targetRegion.def.id !== fromRegion.def.id;
    const leaveAnnounce = isDifferentRegion ? `${name} teleported to ${targetRegion.def.name}.` : '';
    const arriveAnnounce = isDifferentRegion ? `${name} arrived in ${targetRegion.def.name}.` : '';

    this.moving.add(playerId);
    this.track(
      settle(fromRegion.remove(playerId, leaveAnnounce), (moving) => {
        this.moving.delete(playerId);
        if (!moving || this.where.get(playerId) !== fromRegion.def.id) return;
        const dest = this.regions.get(targetRegion.def.id) ?? this.home;
        if (isDifferentRegion) {
          this.where.set(playerId, dest.def.id);
        }
        dest.join(
          moving.info,
          moving.conn,
          { x: targetX, y: targetY, floor: targetFloor },
          moving.character,
          arriveAnnounce,
          { ...moving.carry, inputs: [], floor: targetFloor }
        );
        if (isDifferentRegion) {
          this.onEvent?.('enter', playerId, { region: dest.def.id });
          this.creatorCredit(dest.def.id, playerId, 'visit');
          this.partyChanged(playerId);
        }
        const floorDesc =
          targetFloor > 0
            ? ` · Floor ${targetFloor}`
            : targetFloor < 0
              ? ` · Catacombs B${Math.abs(targetFloor)}`
              : '';
        this.sendTo(playerId, {
          t: 'notice',
          text: `Teleported to ${dest.def.name} at (${Math.round(targetX)}, ${Math.round(targetY)}${floorDesc}).`,
        });
      })
    );
  }

  /** A change to an online player's character, wherever they are; false when they are not online. */
  change(playerId: string, op: CharacterOp): OpResult | Promise<OpResult> {
    return this.regionOf(playerId)?.change(playerId, op) ?? { ok: false };
  }

  /** The online player with this name, if any. */
  findOnline(name: string): string | undefined {
    const lower = name.trim().replace(/^@/, '').toLowerCase();
    for (const [id] of this.where) {
      if (this.names.get(id)?.toLowerCase() === lower) return id;
    }
    return undefined;
  }

  // --- Party and whisper chat ------------------------------------------------

  /** Delivers party and whisper lines, which cross regions; returns why it could not. */
  route(message: ChatMessage, to?: string): string | void {
    const from = message.from.id;
    if (message.channel === 'party') {
      const members = this.parties.members(from);
      if (members.length <= 1) return 'You are not in a party. Invite someone with /invite and their name.';
      for (const id of members) this.sendTo(id, message);
      return;
    }
    // A whisper with no name answers whoever whispered last.
    const name = to?.trim() || this.names.get(this.lastWhisper.get(from) ?? '');
    if (!name) return 'Whisper to whom? Write /w, their name, then your message.';
    const target = this.findOnline(name);
    if (!target) return `${name} is not online right now.`;
    if (target === from) return 'Whispering to yourself? Your secret is safe.';
    const whisper: ChatMessage = { ...message, to: { id: target, name: this.names.get(target)! } };
    this.lastWhisper.set(target, from);
    this.sendTo(target, whisper);
    this.sendTo(from, whisper);
  }

  // --- Parties -----------------------------------------------------------------

  private partyAction(playerId: string, message: PartyActionMessage): void {
    const tell = (text: string) => this.sendTo(playerId, { t: 'notice', text });
    const me = this.names.get(playerId) ?? 'Someone';
    switch (message.action) {
      case 'invite': {
        const target = message.name ? this.findOnline(message.name) : undefined;
        if (!target) return tell(message.name ? `${message.name} is not online right now.` : 'Invite whom? Write /invite and their name.');
        const why = this.parties.invite(playerId, target);
        if (why) return tell(why);
        this.sendTo(target, { t: 'party-invite', from: { id: playerId, name: me } });
        return tell(`You invited ${this.names.get(target)} to your party.`);
      }
      case 'accept': {
        const result = this.parties.accept(playerId);
        if (typeof result === 'string') return tell(result);
        for (const id of result.members) {
          if (id !== playerId) this.sendTo(id, { t: 'notice', text: `${me} joined the party.` });
        }
        tell('You joined the party. Party chat and XP are shared.');
        return this.partyChanged(playerId);
      }
      case 'decline': {
        const from = this.parties.decline(playerId);
        if (from) this.sendTo(from, { t: 'notice', text: `${me} said no to your party invite.` });
        return;
      }
      case 'leave': {
        const party = this.parties.leave(playerId);
        if (!party) return tell('You are not in a party.');
        tell('You left the party.');
        this.sendTo(playerId, { t: 'party', party: null });
        for (const id of party.members) this.sendTo(id, { t: 'notice', text: `${me} left the party.` });
        if (party.members.length <= 1) {
          for (const id of party.members) this.sendTo(id, { t: 'party', party: null });
        } else {
          this.partyChanged(party.members[0]!);
        }
      }
    }
  }

  /** Tells everyone in this player's party who is in it and where. */
  private partyChanged(playerId: string): void {
    const party = this.parties.of(playerId);
    if (!party) return;
    const message: PartyMessage = {
      t: 'party',
      party: {
        leader: party.leader,
        members: party.members.map((id) => {
          const region = this.regionOf(id);
          return { id, name: this.names.get(id) ?? 'Someone', online: Boolean(region), ...(region ? { region: region.def.name } : {}) };
        }),
      },
    };
    for (const id of party.members) this.sendTo(id, message);
    this.stateChanged();
  }

  /** Ticks every region here, then moves players who walked off an open edge or fell. Regions on region servers tick there. */
  tick(strain = 0): void {
    if (this.paused && !this.stepping) return;
    for (const region of this.regions.values()) {
      if (this.pausedRegions.has(region.def.id) && !this.stepping) continue;
      for (const unit of region.cells ?? [region]) {
        if (!(unit instanceof Region)) continue;
        unit.strain = strain;
        unit.tuning = this.tuning;
        unit.combatRules = this.combat;
      }
      for (const departure of region.tick()) this.depart(region, departure);
    }
    this.showBorders();
    if (++this.ticks % TICK_RATE === 0) this.checkCrowds();
  }

  /** Regions running here show the regions around them what stands near their edges, while anyone is there to see. */
  private showBorders(): void {
    // Someone in the next land counts only while near its edge; in a land on a region server, whenever they are in it.
    const looking = new Set([...new Set(this.where.values())].filter((id) => {
      const region = this.regions.get(id);
      return !region || (region.cells ?? [region]).some((u) => !(u instanceof Region) || u.looksOver());
    }));
    const wanted = new Set(this.bordering(looking));
    for (const region of this.regions.values()) {
      for (const unit of region.cells ?? [region]) {
        // Regions on region servers send theirs themselves.
        if (!(unit instanceof Region)) continue;
        unit.seenFromAcross = wanted.has(region.def.id);
        if (unit.seenFromAcross) this.border(unit.key, unit.border());
        else if (this.bordered.delete(unit.key)) this.border(unit.key, { players: [], creatures: [], bodies: [], npcs: [] });
        if (unit.seenFromAcross) this.bordered.add(unit.key);
      }
    }
  }

  // --- Dev pause and step controls --------------------------------------------

  /** Whether the world simulation is paused in dev mode. */
  paused = false;
  private readonly pausedRegions = new Set<string>();
  private stepping = false;

  pause(regionId?: string): void {
    if (regionId) this.pausedRegions.add(regionId);
    else this.paused = true;
  }

  resume(regionId?: string): void {
    if (regionId) {
      this.pausedRegions.delete(regionId);
    } else {
      this.paused = false;
      this.pausedRegions.clear();
    }
  }

  isPaused(regionId?: string): boolean {
    return regionId ? this.pausedRegions.has(regionId) || this.paused : this.paused;
  }

  step(regionId?: string, rules?: { tick: () => void }): void {
    if (regionId) {
      const region = this.regions.get(regionId);
      if (region) {
        for (const unit of region.cells ?? [region]) {
          if (unit instanceof Region) {
            for (const departure of unit.tick()) this.depart(region, departure);
          }
        }
      }
    } else {
      this.stepping = true;
      try {
        this.tick();
        rules?.tick();
      } finally {
        this.stepping = false;
      }
    }
  }

  /**
   * Splits a region into cells when more players are in it than one cell
   * should hold, more cells as it grows, and joins it up again once it has
   * stayed quieter for a while (design doc, Scaling without a cap).
   */
  private checkCrowds(): void {
    const now = this.now();
    for (const region of this.regions.values()) {
      const id = region.def.id;
      if (this.resizing.has(id)) continue;
      const have = region.cells?.length ?? 1;
      const online = region.online;
      const most = cellsFor(region.def, region.map.width, Infinity).length;
      const grow = Math.min(most, Math.ceil(online / this.cellPlayers));
      const shrink = Math.max(1, Math.ceil(online / (this.cellPlayers * MERGE_SHARE)));
      if (grow > have) {
        this.resize(region, grow);
        continue;
      }
      if (shrink >= have) {
        this.quietSince.delete(id);
        continue;
      }
      const since = this.quietSince.get(id) ?? now;
      this.quietSince.set(id, since);
      if (now - since >= MERGE_AFTER_MS) this.resize(region, shrink);
    }
  }

  private resize(region: RegionHandle, cells: number): void {
    const id = region.def.id;
    this.resizing.add(id);
    this.quietSince.delete(id);
    console.info(cells > 1
      ? `${region.def.name} is crowded (${region.online} players): it now runs as ${cells} cells.`
      : `${region.def.name} is quieter (${region.online} players): it runs whole again.`);
    const done = this.moveRegion(id, { cells }).finally(() => this.resizing.delete(id));
    this.track(done);
  }

  /** Players a region server let go of: they walked off an edge or fell there, or crossed into the next cell. */
  departed(key: string, list: DepartureData[]): void {
    const regionId = key.split('~')[0]!;
    const region = this.regions.get(regionId);
    if (!region) return;
    // Players the server already let go of (the quicker path) move on at once, with nothing to ask.
    const unit = this.unit(key) as { release?: (id: string, left: LeavingData) => Leaving | undefined } | undefined;
    const rest: DepartureData[] = [];
    for (const d of list) {
      if (!d.left || !unit?.release) rest.push(d);
      else {
        const taken = unit.release(d.id, d.left);
        if (taken) this.depart(region, d, taken);
      }
    }
    if (region instanceof SplitRegion) return region.departed(key, rest, (d) => this.depart(region, d));
    if (key !== regionId) return;
    for (const d of rest) {
      if (!region.has(d.id)) continue;
      (region as { moved?: (id: string, x: number, y: number) => void }).moved?.(d.id, d.x, d.y);
      this.depart(region, d);
    }
  }

  /**
   * Moves a player who fell to the shrine, or who walked off an edge into
   * the region beyond. Between regions in this process it happens at once;
   * a region server is asked to let the player go first, unless it already
   * did and sent them along (`taken`, the quicker path).
   */
  private depart(region: RegionHandle, departure: Departure, taken?: Leaving): void {
    const id = departure.id;
    if (this.moving.has(id) || this.where.get(id) !== region.def.id) {
      // Already on their way somewhere else: one the server let go of goes back where they stood.
      if (taken) region.join(taken.info, taken.conn, { x: taken.x, y: taken.y, floor: taken.carry.floor }, taken.character, '', taken.carry, true);
      return;
    }
    const name = taken?.info.name ?? region.nameOf(id) ?? 'Someone';
    // Out of the region, saying why: at once when the server already let them go.
    const take = (announce: string): Leaving | undefined | Promise<Leaving | undefined> => {
      if (!taken) return region.remove(id, announce);
      region.announce(announce);
      return taken;
    };
    if ('quit' in departure) {
      this.quitting.delete(id);
      this.where.delete(id);
      this.track(settle(take(`${name} left.`), (left) => {
        if (left) this.onQuit?.({ id, regionId: region.def.id, x: left.x, y: left.y, ...(left.carry.floor ? { floor: left.carry.floor } : {}), character: left.character });
        this.partyChanged(id);
        this.stateChanged();
      }));
      return;
    }
    if (departure.died) {
      // The Fallen wake at the shrine, Weakened for a while; the region already took the price (region/deaths.ts).
      this.moving.add(id);
      this.track(settle(take(`${name} fell in ${region.def.name}.`), (fallen) => {
        this.moving.delete(id);
        if (!fallen || this.where.get(id) !== region.def.id) return;
        const home = this.home;
        fallen.character.hp = maxHp(fallen.character);
        fallen.character.weakenedUntil = this.now() + WEAKENED_MS;
        // One who quit mid-fight and fell wakes at the shrine next time they come back.
        if (this.quitting.delete(id)) {
          this.where.delete(id);
          this.onQuit?.({ id, regionId: home.def.id, x: home.map.spawn.x, y: home.map.spawn.y, character: fallen.character });
          this.partyChanged(id);
          this.stateChanged();
          return;
        }
        this.where.set(id, home.def.id);
        home.join(fallen.info, fallen.conn, home.map.spawn, fallen.character, `${name} woke at the shrine of ${home.def.name}.`);
        this.partyChanged(id);
        fallen.conn.send({ t: 'notice', text: `You woke at the shrine. You are Weakened for ${WEAKENED_MS / 1000} seconds.` });
      }));
      return;
    }
    // Crossing between cells is the split region's own business.
    if (!departure.side) return;
    const target = this.regions.get(region.def.exits[departure.side] ?? '');
    // Keep the player's place along the edge, so crossing feels like one more step.
    const at = taken ?? region.position(id);
    const arrival = target && at && arrivalPoint(target.map, departure.side, at);
    if (!target || !arrival) {
      if (taken) region.join(taken.info, taken.conn, { x: taken.x, y: taken.y, floor: taken.carry.floor }, taken.character, '', taken.carry, true);
      return;
    }
    this.moving.add(id);
    this.track(settle(take(`${name} set off for ${target.def.name}.`), (moving) => {
      this.moving.delete(id);
      if (!moving || this.where.get(id) !== region.def.id) return;
      // The region beyond may itself have moved host meanwhile.
      const beyond = this.regions.get(target.def.id) ?? this.home;
      this.where.set(id, beyond.def.id);
      beyond.join(moving.info, moving.conn, arrival, moving.character, `${name} arrived from ${region.def.name}.`, moving.carry);
      this.onEvent?.('enter', id, { region: beyond.def.id });
      // Walking into a wished region earns its wisher Creator XP.
      this.creatorCredit(beyond.def.id, id, 'visit');
      this.partyChanged(id);
    }));
  }

  /** Keeps a move under way until it settles, so closing can wait for it. */
  private track(value: unknown): void {
    if (!(value instanceof Promise)) return;
    const p = value.catch((err) => console.error('Moving a player failed:', err)).finally(() => this.pending.delete(p));
    this.pending.add(p);
  }

  /** Where every online player is, for saving. */
  places(): Place[] {
    const result: Place[] = [];
    for (const [id, regionId] of this.where) {
      const region = this.regions.get(regionId);
      const pos = region?.position(id);
      const character = region?.character(id);
      if (pos && character) result.push({ id, regionId, ...pos, character });
    }
    return result;
  }

  broadcast(message: ServerMessage): void {
    for (const region of this.regions.values()) region.broadcast(message);
  }
}

/** Runs `then` on a value now, or once it arrives when a region server has to answer first. */
export function settle<T, R>(value: T | Promise<T>, then: (value: T) => R): R | Promise<R> {
  return value instanceof Promise ? value.then(then) : then(value);
}

/** Everyone in a region, taken out quietly to be put back elsewhere. */
async function takeAll(region: RegionHandle, gone?: string): Promise<Leaving[]> {
  if (region instanceof SplitRegion) return region.takeAll(gone);
  const remote = region as { drop?: (reachable: boolean) => Promise<Leaving[]> };
  if (remote.drop) return remote.drop(region.host !== gone);
  const leaving: Leaving[] = [];
  for (const id of region.playerIds()) {
    const left = await region.remove(id, '');
    if (left) leaving.push(left);
  }
  return leaving;
}

