import {
  CREATURES,
  rollKit,
  type CombatRules,
  tunedCreature,
  type CreatureTune,
  TICK_RATE,
  VIEW_RADIUS,
  collides,
  gainXp,
  generateRegion,
  outsideSide,
  climbWords,
  canSeeAcrossFloors,
  storeyAt,
  walkOn,
  anchorNear,
  faceAfterTick,
  wayTaken,
  Tile,
  type Character,
  type ClientMessage,
  type InventorySlot,
  type NpcPlacement,
  type PlayerInfo,
  type RegionDef,
  type RegionInfo,
  type RegionMap,
  type ServerMessage,
  type SkyConfig,
  type GaugeId,
  type Status,
  type StatusId,
  paceOf,
  type Weather,
  DEFAULT_SKY,
  floorName,
  dayPhase,
  weatherAt,
  skyWords,
  type ReplayHeader,
  type EntityInspection,
  giveHomeTools,
  ITEMS,
  nearStashChest,
  STASH_AWAY,
  PILE_KIND,
} from '@co-mmo/shared';
import { TradeDesk } from './trades.ts';
import { applyOp, type CharacterOp, type OpResult } from './character-ops.ts';
import { makeCreature, mood, type Creature } from './creature-brain.ts';
import { restrengthen, withStrength } from './region/monster-strength.ts';
import { bornAs, linkLeaders } from './region/champions.ts';
import { makeTownsperson, type Townsperson } from './townsfolk.ts';
import { findSpots } from './walkers.ts';
import { Bodies } from './region/bodies.ts';
import { Chat } from './region/chat.ts';
import { TickProfiler } from './region/profiler.ts';
import { Combat } from './region/combat.ts';
import { CombatLogger, combatLogger } from './region/combat-logger.ts';
import { Fallen } from './region/fallen.ts';
import { Deaths } from './region/deaths.ts';
import { Paths } from './region/paths/index.ts';
import { Gauges } from './region/gauges.ts';
import { inspectEntity } from './region/inspect.ts';
import { BagOrder } from './region/bag-order.ts';
import { Kit } from './region/kit.ts';
import { Gathering } from './region/gathering.ts';
import { Making } from './region/making.ts';
import { Minds } from './region/minds.ts';
import { Crowd, spreadHomes } from './region/crowd.ts';
import { Beyond, nearEdge, looksOver } from './region/beyond.ts';
import { STEADY, type SnapshotTuning } from './region/far.ts';
import { Quests } from './region/quests.ts';
import { RegionState, type Body, type PlayerState, type SavedBody } from './region/state.ts';
import { afflictCreature, afflictPlayer, type StatusFrom } from './region/statuses.ts';
import { captureState, restoreState } from './region/replay-state.ts';
import { SkyNews } from './region/sky-news.ts';
import { freeWedged, leavingBy, nearestOpen, regenerate } from './region/upkeep.ts';
import { MAX_SNAPSHOT_EVERY, sendSnapshots, shownWhere } from './region/snapshots.ts';
import { QUIT_FIGHT_MS, type Carry, type Cell, type Connection, type Departure, type Ghosts, type Leaving, type RegionHooks, type RegionRecorderInterface } from './region/types.ts';

export { QUIT_FIGHT_MS, TILE_NAMES } from './region/types.ts';
export type { Carry, Cell, Connection, Departure, Ghosts, Leaving, RegionHooks, RegionRecorderInterface } from './region/types.ts';

export { findSpots, nearestTile } from './walkers.ts';

/** Inputs a player may queue; extra inputs are dropped (anti speed-hack). */
const MAX_QUEUED_INPUTS = 10;
/** Inputs applied per player per tick; lets a lagging client catch up a little. */
const MAX_INPUTS_PER_TICK = 2;
export { snapshotEvery } from './region/snapshots.ts';


/**
 * One region of the world, simulated authoritatively. A region knows nothing
 * about sockets or storage: it talks to players through `Connection`, so it
 * can run in tests, and later in its own process per region.
 */
export class Region {
  readonly map: RegionMap;
  /** Where it runs, as the world sees it (a Region object always runs in the process that holds it). */
  readonly host = 'gateway';
  /** Who and what is here; every system below shares it. */
  private readonly s: RegionState;
  private readonly combat: Combat;
  private readonly minds: Minds;
  private readonly gauges: Gauges;
  private readonly kit: Kit;
  private readonly bagOrder: BagOrder;
  private readonly gathering: Gathering;
  private readonly making: Making;
  private readonly quests: Quests;
  private readonly looting: Bodies;
  private readonly talk: Chat;
  private readonly fallen: Fallen;
  private readonly deaths: Deaths;
  private readonly paths: Paths;
  /** Who stands where this tick (hit-boxes.ts): nobody walks into anyone. */
  private readonly crowd: Crowd;
  /** What the cells beside this one show near the border, by their index. */
  private readonly ghosts = new Map<number, Ghosts>();
  /** What the regions around this one show near their edges (region/beyond.ts). */
  private readonly beyond = new Beyond();
  /** What players hear about the sky changing (region/sky-news.ts). */
  private readonly skyNews = new SkyNews(this, () => this.s);
  /** How pressed the process running this region is (0 to 2, see LoadMeter.strain); snapshots slow down to match. */
  strain = 0;
  /** How snapshots are thinned out (region/far.ts): set by the world from the game's network choices. */
  tuning: SnapshotTuning = STEADY;

  /** The Owner's combat rules (God's View, Combat page): the world sets them each tick. */
  set combatRules(rules: CombatRules) {
    const was = this.s.combatRules.monsterStrength;
    this.s.combatRules = rules;
    if (rules.monsterStrength !== was) restrengthen(this.s.creatures, rules.monsterStrength);
  }
  /** Whether someone in a land around this one may see over its edges: the world says so each tick. */
  set seenFromAcross(seen: boolean) {
    this.s.seenFromAcross = seen;
  }
  /** True while someone here stands near enough to an edge to see over it. */
  looksOver(): boolean {
    return looksOver(this.s.players.values(), this.map.width);
  }
  /** Set only by setCombatLogger (tests and recording). */
  logger: CombatLogger = combatLogger;
  /** Measures the simulation phases of each tick. */
  readonly profiler = new TickProfiler();

  private readonly hooks: RegionHooks;
  private readonly trades: TradeDesk;
  private recorder?: RegionRecorderInterface;

  constructor(
    readonly def: RegionDef,
    hooks?: RegionHooks,
    private readonly now: () => number = Date.now,
    private random: () => number = Math.random,
    /** Set when this is one cell of a split region. */
    readonly cell?: Cell,
  ) {
    // A region on its own is a world of one.
    this.hooks = hooks ?? { worldChat: (m) => this.broadcast(m), online: () => this.s.players.size };
    this.map = generateRegion(def);
    this.s = new RegionState(this.map, this.hooks, this.now, this.random);
    this.looting = new Bodies(this.s);
    this.gathering = new Gathering(this.s);
    this.quests = new Quests(this.s, this.looting, () => this.sky().phase, (p) => this.gathering.start(p));
    this.gauges = new Gauges(this.s);
    this.fallen = new Fallen(this.s);
    this.deaths = new Deaths(this.s);
    this.paths = new Paths(this.s, this.gauges, () => this.combat);
    this.combat = new Combat(this.s, this.quests, this.gauges, this.fallen, this.paths);
    this.combat.logger = this.logger;
    this.crowd = new Crowd(this.s, (p) => p.character.hp <= 0 || this.fallen.is(p) || this.paths.hidden(p, this.now()));
    this.minds = new Minds(this.s, this.gauges, this.combat, this.paths, this.crowd, this.cell);
    this.minds.logger = this.logger;
    this.kit = new Kit(this.s);
    this.making = new Making(this.s, this.kit);
    this.bagOrder = new BagOrder(this.s, (p, index, qty) => this.looting.drop(p, index, qty));
    this.talk = new Chat(this.s);
    this.s.creatures = this.map.creatures.flatMap((c, i) => (this.inCell(c.x) ? this.makeCreature(`${def.id}-${c.kind}-${i}`, c.kind, c.x, c.y, c.floor, c) : []));
    linkLeaders(this.s.creatures);
    spreadHomes(this.map, this.s.creatures);
    this.s.townsfolk = this.map.npcs.filter((n) => this.inCell(n.x)).map((n) => makeTownsperson(n, this.map, this.random));
    this.trades = new TradeDesk({
      character: (id) => this.s.players.get(id)?.character,
      nameOf: (id) => this.s.players.get(id)?.info.name,
      findByName: (name) => [...this.s.players.values()].find((p) => p.info.name.toLowerCase() === name.toLowerCase())?.info.id,
      distance: (a, b) => {
        const pa = this.s.players.get(a);
        const pb = this.s.players.get(b);
        return pa && pb && pa.floor === pb.floor ? Math.hypot(pa.x - pb.x, pa.y - pb.y) : Infinity;
      },
      send: (id, m) => this.send(id, m),
      changed: (id) => {
        const p = this.s.players.get(id);
        if (p) p.dirty = true;
      },
      received: (id, items) => {
        const p = this.s.players.get(id);
        if (p) this.s.owned(p, items, 'given');
      },
      now: this.now,
    });
  }

  /** Its name between servers: the region's id, or its cell's key. */
  get key(): string {
    return this.cell?.key ?? this.def.id;
  }

  /** True when x lies in this cell's strip (always, for a region that is not split). */
  inCell(x: number): boolean {
    return !this.cell || (x >= this.cell.x0 && x < this.cell.x1);
  }

  /** A live monster of a kind at its home, as the world editor tuned its spawn (level, ways, hours, patrol path) when it did. */
  private makeCreature(id: string, kind: string, x: number, y: number, floor = 0, tune?: CreatureTune & { camp?: string; leads?: boolean }): Creature[] {
    const cdef = CREATURES[kind];
    if (!cdef) return [];
    // Now and then an Elder, and always one leading a far camp (region/champions.ts).
    const born = bornAs(id, this.map.seed, tunedCreature(cdef, tune), !!tune?.leads);
    const c = withStrength(makeCreature(id, kind, born.def, x, y, this.random, floor, this.map.seed), born.def, this.s.combatRules.monsterStrength);
    if (born.rank) c.rank = born.rank;
    if (tune?.route?.length) c.route = tune.route.map((s) => ({ ...s }));
    if (tune?.camp) c.camp = tune.camp;
    return [c];
  }

  /** How the sky turns over this land. */
  get skyConfig(): SkyConfig {
    return this.hooks.sky?.() ?? DEFAULT_SKY;
  }

  /** Where the day is and the weather here now. */
  sky(now = this.now()): { phase: number; weather: Weather } {
    const config = this.skyConfig;
    // A land the world editor gave weather of its own keeps it.
    return { phase: dayPhase(now, config), weather: this.map.weather ?? weatherAt(this.def.id, this.def.biome, now, config) };
  }

  // --- Wished content ----------------------------------------------------------

  /** Places a wished creature kind at these spots; `n` keeps a spot's number when a cell gets only some of them. */
  addCreatures(kind: string, spots: { x: number; y: number; n?: number }[]): void {
    spots.forEach((s, i) => this.s.creatures.push(...this.makeCreature(`${kind}-${s.n ?? i}`, kind, s.x, s.y)));
    spreadHomes(this.map, this.s.creatures);
  }

  /** Places a wished NPC, who strolls about that spot. */
  /** Lays player bodies the store kept back where they fell (combat decisions, step 3). */
  addPlayerBodies(saved: SavedBody[]): void {
    this.deaths.restore(saved);
  }

  addNpc(npc: NpcPlacement): void {
    this.s.townsfolk = this.s.townsfolk.filter((n) => n.id !== npc.id);
    this.s.townsfolk.push(makeTownsperson({ ...npc }, this.map, this.random));
  }

  /** Takes away everything a wish placed here. */
  removeWish(id: string): void {
    for (const p of this.s.players.values()) {
      if (this.s.creatures.some((c) => c.kind === id && c.aggro === p.info.id)) p.lastHurt = this.now();
    }
    this.s.creatures = this.s.creatures.filter((c) => c.kind !== id);
    this.s.bodies = this.s.bodies.filter((b) => b.kind !== id);
    this.s.townsfolk = this.s.townsfolk.filter((n) => n.id !== id);
  }

  /** Walkable spots around a point, for placing wished things (see findSpots). */
  findSpots(x: number, y: number, count: number, min = 1.5, max = 4): { x: number; y: number }[] {
    return findSpots(this.map, x, y, count, min, max);
  }

  /** Short lines about what is near a player, for the God's context. */
  nearby(id: string): string[] {
    const p = this.s.players.get(id);
    if (!p) return [];
    const lines: string[] = [];
    const near = (o: { x: number; y: number; floor: number }, r: number) => canSeeAcrossFloors(this.map, p, o) && Math.hypot(o.x - p.x, o.y - p.y) <= r;
    if (p.floor) lines.push(`They are on ${floorName(p.floor)}.`);
    for (const other of this.s.players.values()) if (other !== p && near(other, 10)) lines.push(`${other.info.name} (player)`);
    for (const n of this.s.townsfolk) if (n.floor === p.floor && near(n, 10)) lines.push(`${n.name} (NPC${n.asleep ? ', asleep' : ''})`);
    const kinds = new Map<string, number>();
    for (const c of this.s.creatures) if (c.respawnAt === null && near(c, 10)) kinds.set(c.def.name, (kinds.get(c.def.name) ?? 0) + 1);
    for (const [name, n] of kinds) lines.push(`${n} ${name}${n > 1 ? 's' : ''}`);
    const { phase, weather } = this.sky();
    lines.push(`The sky: ${skyWords(phase, weather)}`);
    return lines;
  }

  /** Changes a player's character outside the tick (Favor spent on a wish, a wished item given). */
  updateCharacter(id: string, change: (c: Character) => void): void {
    const p = this.s.players.get(id);
    if (!p) return;
    change(p.character);
    p.dirty = true;
    this.s.flush(p);
  }

  /** A change from outside the simulation, as data (see character-ops.ts); XP comes with its level-up messages. */
  change(id: string, op: CharacterOp): OpResult {
    const p = this.s.players.get(id);
    if (!p) return { ok: false };
    // The stash opens only by a stash chest; a Fallen player cannot reach it.
    if ((op.op === 'stashNear' || op.op === 'stashIn' || op.op === 'stashOut') && (p.fallenUntil !== undefined || !nearStashChest(this.map.landmarks, p.x, p.y, p.floor))) return { ok: false, why: STASH_AWAY };
    const result = applyOp(p.character, op);
    if (op.op === 'xp') this.s.levelUps(p, result.levels ?? 0);
    if (result.ok) {
      p.dirty = true;
      this.s.flush(p);
    }
    return result;
  }

  /** True when a tile of this kind lies within `radius` tiles of the player. */
  nearTile(id: string, tile: Tile, radius: number): boolean {
    const p = this.s.players.get(id);
    return Boolean(p && this.s.nearestTile(p.x, p.y, [tile], radius, p.floor));
  }

  /** XP from a scripted rule, with the usual level-up messages. */
  grantXp(id: string, amount: number): void {
    const p = this.s.players.get(id);
    if (!p) return;
    this.s.levelUps(p, gainXp(p.character, amount));
    p.dirty = true;
    this.s.flush(p);
  }

  /**
   * Raises a Fallen player where they lie with `share` of their health and
   * no Weakened (Peal of Waking, Great Bell of Waking); `by` is who rang
   * them back. Returns false when they were not Fallen.
   */
  raise(id: string, share: number, by?: string): boolean {
    const p = this.s.players.get(id);
    if (!p) return false;
    const raised = this.fallen.raise(p, share, by ? this.s.players.get(by) : undefined);
    this.s.flush(p);
    return raised;
  }

  /** True while a player lies Fallen, for tests and tools. */
  isFallen(id: string): boolean {
    const p = this.s.players.get(id);
    return !!p && this.fallen.is(p);
  }

  /** A line in one player's log. */
  tell(id: string, text: string): void {
    const p = this.s.players.get(id);
    if (p) this.s.notice(p, text);
  }

  /** A system line for everyone in the region. */
  announce(text: string): void {
    this.s.broadcastSystem(text);
  }

  /** Sends one player a message. */
  send(id: string, message: ServerMessage): void {
    this.s.players.get(id)?.conn.send(message);
  }

  get info(): RegionInfo {
    return { id: this.def.id, name: this.def.name, def: this.def };
  }

  /**
   * The world grew or shrank beside this region: re-lay its roads to the new
   * exits (the rest of the land stays as it was, being generated from the
   * same seed), and show everyone here the new neighbours.
   */
  setExits(exits: RegionDef['exits']): void {
    this.def.exits = exits;
    const fresh = generateRegion(this.def);
    this.map.tiles.set(fresh.tiles);
    this.map.entries = fresh.entries;
    for (const p of this.s.players.values()) {
      // A road may now run where someone stood; the new land never traps anyone.
      if (collides(this.map, p.x, p.y, p.floor)) Object.assign(p, this.map.spawn, { floor: 0 });
      this.welcome(p);
    }
  }

  /** Sends everyone here a fresh welcome: the land around changed. */
  welcomeAll(): void {
    for (const p of this.s.players.values()) this.welcome(p);
  }

  private welcome(p: PlayerState): void {
    const now = this.now();
    const sky = { config: this.skyConfig, now, weather: this.sky(now).weather };
    p.conn.send({ t: 'welcome', you: p.info, region: this.info, neighbours: this.hooks.neighbours?.() ?? [], x: p.x, y: p.y, ...(p.floor ? { floor: p.floor } : {}), ack: p.ack, tickRate: TICK_RATE, character: p.character, sky });
  }

  get online(): number {
    return this.s.players.size;
  }

  playerIds(): string[] {
    return [...this.s.players.keys()];
  }

  has(id: string): boolean {
    return this.s.players.has(id);
  }

  nameOf(id: string): string | undefined {
    return this.s.players.get(id)?.info.name;
  }

  position(id: string): { x: number; y: number; floor?: number } | undefined {
    const p = this.s.players.get(id);
    return p && { x: p.x, y: p.y, ...(p.floor ? { floor: p.floor } : {}) };
  }

  character(id: string): Character | undefined {
    return this.s.players.get(id)?.character;
  }

  /** Live creature ids, for tests and tools. */
  creatureIds(): string[] {
    return this.s.creatures.filter((c) => c.respawnAt === null).map((c) => c.id);
  }

  /** Bodies lying here now, for tests and tools. */
  bodyList(): { id: string; kind: string; x: number; y: number; finders: string[]; loot: InventorySlot[] }[] {
    return this.s.bodies.map((b) => ({ id: b.id, kind: b.kind, x: b.x, y: b.y, finders: [...b.finders], loot: b.loot.map((s) => ({ ...s })) }));
  }

  /** Where an NPC stands now, for tests and tools. */
  npc(id: string): { x: number; y: number; home: { x: number; y: number }; asleep: boolean } | undefined {
    const n = this.s.townsfolk.find((t) => t.id === id);
    return n && { x: n.x, y: n.y, home: { ...n.home }, asleep: n.asleep };
  }

  creature(id: string): { kind: string; x: number; y: number; hp: number; alive: boolean } | undefined {
    const c = this.s.creatures.find((k) => k.id === id);
    return c && { kind: c.kind, x: c.x, y: c.y, hp: c.hp, alive: c.respawnAt === null };
  }

  /** What a creature is up to, for tests and tools. */
  creatureMood(id: string): { mood?: string; aggro: string | null } | undefined {
    const c = this.s.creatures.find((k) => k.id === id);
    return c && { mood: mood(c), aggro: c.aggro };
  }

  /** Who a creature fights and its threat list (threat.ts), for tests and tools. */
  creatureThreat(id: string): { aggro: string | null; threat: Record<string, number> } | undefined {
    const c = this.s.creatures.find((k) => k.id === id);
    return c && { aggro: c.aggro, threat: { ...c.threat } };
  }

  /**
   * Puts a status on a player or creature here (Vigor shortens a player's
   * harmful ones); false when it did not take. For tests, tools and, later,
   * creatures' own specials.
   */
  afflict(id: string, status: StatusId, seconds?: number, from?: StatusFrom): boolean {
    const p = this.s.players.get(id);
    if (p) return afflictPlayer(this.s, p, status, seconds, from);
    const c = this.s.creatures.find((k) => k.id === id);
    return !!c && afflictCreature(this.s, c, status, seconds, from);
  }

  /** A player's signature gauge and its pips, for tests and tools. */
  gauge(id: string): { id: GaugeId; pips: number } | undefined {
    const p = this.s.players.get(id);
    const g = p && this.gauges.of(p);
    return g && { id: g.id, pips: g.pips };
  }

  /** A player's or creature's running statuses, for tests and tools. */
  statusesOf(id: string): Status[] {
    const now = this.now();
    const who = this.s.players.get(id) ?? this.s.creatures.find((k) => k.id === id);
    return who ? who.statuses.filter((x) => x.until > now) : [];
  }

  /** Player, alive creature and active status counts, for slow-tick inspection. */
  counts(): { players: number; creatures: number; activeStatuses: number } {
    const now = this.now();
    let statuses = 0;
    for (const p of this.s.players.values()) {
      if (p.statuses) for (const s of p.statuses) if (s.until > now) statuses++;
    }
    let creatures = 0;
    for (const c of this.s.creatures) {
      if (c.respawnAt === null) creatures++;
      if (c.statuses) for (const s of c.statuses) if (s.until > now) statuses++;
    }
    return { players: this.s.players.size, creatures, activeStatuses: statuses };
  }

  /** Moves a player, for tests and tools. */
  placePlayer(id: string, x: number, y: number, floor = 0): void {
    const p = this.s.players.get(id);
    if (p) Object.assign(p, { x, y, floor, to: undefined });
  }

  /** Turns a player to face a way along the grid, as pressing towards a taken tile does: for tests and the balance test. */
  facePlayer(id: string, dx: number, dy: number): void {
    const p = this.s.players.get(id);
    const len = Math.hypot(dx, dy);
    if (p && len > 0) p.facing = { dx: dx / len, dy: dy / len };
  }

  /** Moves a creature, for tests and (later) wishes. */
  placeCreature(id: string, x: number, y: number, floor = 0): void {
    const c = this.s.creatures.find((k) => k.id === id);
    if (c) Object.assign(c, { x, y, floor, home: { x, y, floor }, target: null, route: undefined, to: undefined });
  }

  /** Rolls again what a creature carries and wears, as when it appears (combat decisions, step 7): for tests and tools. */
  rearm(id: string): void {
    const c = this.s.creatures.find((k) => k.id === id);
    if (c) c.kit = rollKit(c.kind, c.def, this.random);
  }

  /** The floor a creature or NPC is on, for tests and tools. */
  floorOf(id: string): number | undefined {
    return (this.s.creatures.find((k) => k.id === id) ?? this.s.townsfolk.find((n) => n.id === id) ?? this.s.players.get(id))?.floor;
  }

  /** Internal simulation state for inspection and debug tools. */
  get state(): RegionState {
    return this.s;
  }

  /** Signature gauges system. */
  get gaugeSystem(): Gauges {
    return this.gauges;
  }

  /** Swaps or sets the combat logger for testing or recording. */
  setCombatLogger(logger: CombatLogger): void {
    this.logger = logger;
    this.combat.logger = logger;
    this.minds.logger = logger;
  }

  /** Live entity inspector for Stewards and Owner (Tool 4). */
  inspect(kind: 'player' | 'creature', id: string): EntityInspection | undefined {
    return inspectEntity(this, kind, id);
  }

  /**
   * Adds a player at the given position, or at the spawn point when it is
   * missing or no longer walkable (a wish may have changed the map).
   */
  join(info: PlayerInfo, conn: Connection, at: { x: number | null; y: number | null; floor?: number }, character: Character, announce?: string, carry?: Carry, handoff = false): void {
    const existing = this.s.players.get(info.id);
    if (existing) {
      existing.conn.close('Signed in from another window.');
      this.s.players.delete(info.id);
    }
    let { x, y } = this.map.spawn;
    let floor = 0;
    if (at.x !== null && at.y !== null && !outsideSide(this.map, at.x, at.y)) {
      // The floor they were on, while it is still there; else the ground below.
      const wanted = at.floor !== undefined ? at.floor : (carry?.floor ?? 0);
      floor = wanted && storeyAt(this.map, Math.floor(at.x), Math.floor(at.y), wanted) ? wanted : 0;
      // Something may have been built or planted where they stood (the world editor): the nearest open spot, then.
      const free = collides(this.map, at.x, at.y, floor) ? nearestOpen(this.map, at.x, at.y, floor) : { x: at.x, y: at.y };
      if (free) ({ x, y } = free);
      else floor = 0;
    }
    // A people's first tools for its home crafts come once (crafts.ts).
    const gifts = giveHomeTools(character);
    const p: PlayerState = {
      info, conn, character, x, y, inputs: [], ack: 0, chatTimes: [], lastAttack: 0, lastHurt: 0, readyAt: new Map(), dirty: false, crowd: 0, phase: Math.floor(this.random() * MAX_SNAPSHOT_EVERY), statuses: [], ...carry, floor,
    };
    this.s.players.set(info.id, p);
    this.gauges.of(p);
    if (gifts.length) p.dirty = true;
    // Walking into the next cell of the same land: nothing changes on the player's screen.
    if (handoff) return;
    this.welcome(p);
    if (gifts.length) this.s.notice(p, `Your people's tools are in your bag: ${gifts.map((id) => ITEMS[id]!.name).join(' and ')}.`);
    // Every wished region carries a credit line (design doc, World structure).
    const wild = this.def.wild;
    if (wild) this.s.notice(p, `✦ ${this.def.name} was wished into being by ${wild.wisher}. Danger ${wild.danger} of 6.`);
    // An empty announcement is a quiet arrival (the region moved to another server).
    if (announce !== '') this.s.broadcastSystem(announce ?? `${info.name} entered ${this.def.name}.`);
  }

  /** Removes a player, announcing why; returns what the world needs to move them on. */
  remove(id: string, announce?: string, quit = false): Leaving | undefined {
    const p = this.s.players.get(id);
    if (!p) return undefined;
    if (quit && this.inFight(p)) {
      p.quitting = true;
      return { info: p.info, conn: p.conn, character: p.character, x: p.x, y: p.y, carry: { ack: p.ack, inputs: [], lastAttack: p.lastAttack, lastHurt: p.lastHurt, readyAt: p.readyAt, quitting: true }, staying: true };
    }
    this.trades.leave(id);
    this.s.players.delete(id);
    this.minds.forgetPlayer(id, this.now());
    if (announce !== '') this.s.broadcastSystem(announce ?? `${p.info.name} left.`);
    const carry: Carry = { ack: p.ack, inputs: p.inputs, lastAttack: p.lastAttack, lastHurt: p.lastHurt, readyAt: p.readyAt, ...(p.floor ? { floor: p.floor } : {}), ...(p.fallenUntil !== undefined ? { fallenUntil: p.fallenUntil } : {}), statuses: p.statuses, ...(p.stunImmuneUntil ? { stunImmuneUntil: p.stunImmuneUntil } : {}), ...(p.gauge ? { gauge: p.gauge } : {}), ...(p.quitting ? { quitting: true } : {}) };
    return { info: p.info, conn: p.conn, character: p.character, x: p.x, y: p.y, carry };
  }

  /** True while something hurt the player lately, a creature is after them, or they lie Fallen. */
  private inFight(p: PlayerState): boolean {
    if (this.fallen.is(p) || this.now() - p.lastHurt < QUIT_FIGHT_MS) return true;
    return this.s.creatures.some((c) => c.respawnAt === null && c.aggro === p.info.id);
  }

  handle(id: string, message: ClientMessage): void {
    const p = this.s.players.get(id);
    if (!p) return;
    this.recorder?.recordInput(id, message);
    switch (message.t) {
      case 'input':
        if (message.seq <= p.ack) return;
        if (p.inputs.length >= MAX_QUEUED_INPUTS) return;
        p.inputs.push({ seq: message.seq, dx: message.dx, dy: message.dy });
        break;
      case 'chat':
        this.talk.chat(p, message.channel, message.text, message.to);
        break;
      case 'attack':
        if (message.target !== undefined) p.targetId = message.target;
        this.combat.attack(p, message.target);
        break;
      case 'interact':
        this.quests.interact(p);
        break;
      case 'loot':
        this.looting.take(p, message);
        break;
      case 'accept':
        this.quests.accept(p, message.quest);
        break;
      case 'use':
        this.kit.useItem(p, message.item, message.target);
        break;
      case 'equip':
        this.kit.wear(p, message.item, message.slot);
        break;
      case 'bag':
        this.bagOrder.handle(p, message);
        break;
      case 'choosePath':
        this.quests.choosePath(p, message.npc, message.path);
        break;
      case 'askNpc':
        this.quests.ask(p, message.npc, message.topic);
        break;
      case 'spendPoint':
        this.kit.placePoint(p, message.stat);
        break;
      case 'ability':
        if (message.target !== undefined) p.targetId = message.target;
        this.combat.useAbility(p, message.ability, message.target);
        break;
      case 'hotbar':
        this.kit.arrangeHotbar(p, message.slots);
        break;
      case 'belt':
        this.kit.belt(p, message);
        break;
      case 'craft':
        if (message.stop) this.making.stop(p, p.making ? 'You stop making things.' : undefined);
        else this.making.start(p, message.recipe!, message.lean, message.count);
        break;
      case 'shop':
        this.kit.shop(p, message);
        break;
      case 'trade':
        this.trades.handle(id, message);
        break;
      case 'wake':
        this.fallen.wake(p);
        break;
    }
    this.s.flush(p);
  }

  /** Delivers a message to everyone in this region. */
  broadcast(message: ServerMessage): void {
    this.s.broadcast(message);
  }

  /**
   * Advances the simulation one tick and sends each player a snapshot.
   * Returns players who walked off an open edge or fell, for the world to move.
   */
  tick(): Departure[] {
    this.profiler.startTick();
    const phase = <T>(name: string, fn: () => T): T => this.profiler.measure(name, fn);
    this.s.tickCount++;
    const now = this.now();

    const across = [...this.ghosts.values(), ...this.beyond.all(this.s.tickCount)];
    phase('crowd', () => this.crowd.gather(across));

    const departures = phase('inputs', () => {
      const list: Departure[] = [];
      for (const p of this.s.players.values()) {
        this.unstick(p);
        const batch = p.inputs.splice(0, MAX_INPUTS_PER_TICK);
        for (const input of batch) {
          // The Fallen lie still where they fell; their steps are counted but not taken.
          if (this.fallen.is(p)) {
            p.ack = input.seq;
            continue;
          }
          // Slowed walk slower; the Rooted and Stunned stay put (the browser predicts the same pace).
          // Players walk on tiles: creatures and other players stand in the way, party members let them by, people make way (hit-boxes.ts).
          // The tile they stand on, or are stepping onto: a step begun from it may leave a fight.
          const from = p.to ?? anchorNear(p.x, p.y);
          const next = walkOn(this.map, p, input.dx, input.dy, paceOf(p, now), this.crowd.forPlayer(p));
          if (next.x !== p.x || next.y !== p.y) this.gauges.moved(p);
          // They turn as a step begins and not again until it is done (tiles/facing.ts).
          p.facing = faceAfterTick(p.facing, from, p.to, next.to, input.dx, input.dy);
          const way = wayTaken(this.map, p.floor, next);
          if (way) this.s.notice(p, climbWords(way, p.floor));
          p.x = next.x;
          p.y = next.y;
          p.floor = next.floor;
          p.to = next.to;
          p.ack = input.seq;
          const onto = next.to ?? anchorNear(next.x, next.y);
          if (onto.tx !== from.tx || onto.ty !== from.ty) this.minds.leaving(p, from, onto, now);
        }
        const out = leavingBy(this.map, this.cell, p);
        if (out) list.push(out);
        regenerate(p, now);
      }
      return list;
    });

    let skyPhase = 0;
    let weather: Weather = 'clear';
    phase('sky', () => {
      const sky = this.sky(now);
      skyPhase = sky.phase;
      weather = sky.weather;
      this.skyNews.tick(now, weather);
    });

    phase('combat', () => this.combat.tick(now));
    phase('gathering', () => this.gathering.tick(now));
    phase('making', () => this.making.tick(now));
    phase('minds_think', () => this.minds.think(now, skyPhase, weather));

    phase('bodies', () => {
      // A player's body or a pile goes as soon as nothing is left on it.
      this.s.bodies = this.s.bodies.filter((b) => {
        const keep = now < b.until && !((b.owner || b.kind === PILE_KIND) && !b.loot.length);
        if (!keep) this.s.bodyChanged(b, true);
        return keep;
      });
      this.s.doubles = this.s.doubles.filter((d) => now < d.until);
      // A loot window closes when its body fades or its looter walks away.
      for (const p of this.s.players.values()) if (p.looting && !this.looting.lootable(p, p.looting)) this.looting.closeLoot(p);
    });

    phase('minds_live', () => this.minds.live(skyPhase));

    // Stepping into or out of a safe area is said plainly (region/pvp.ts).
    phase('safe', () => this.combat.pvp.tick());

    phase('quitting', () => {
      // Those who quit mid-fight leave once it is over (a Fallen one wakes at the shrine first).
      for (const p of this.s.players.values()) {
        if (p.quitting && !this.inFight(p) && !departures.some((d) => d.id === p.info.id)) departures.push({ id: p.info.id, quit: true });
      }
    });

    phase('fallen', () => {
      // The Fallen lie where they fell until a friend raises them or they wake at the shrine.
      for (const id of this.fallen.tick(now)) {
        // Waking at the shrine has a price; being raised by a friend does not.
        const p = this.s.players.get(id);
        if (p) this.deaths.die(p);
        const i = departures.findIndex((d) => d.id === id);
        if (i >= 0) departures.splice(i, 1);
        departures.push({ id, died: true });
      }
    });

    phase('snapshots', () => sendSnapshots(this.s, this.map, across, {
      now, online: this.hooks.online(), strain: this.strain, tuning: this.tuning, fallenLeft: (p) => this.fallen.secondsLeft(p, now),
    }));

    this.recorder?.recordTick(this.s.tickCount, now, departures);
    return departures;
  }

  /**
   * A player standing inside something solid (a tree, a wall) cannot take a
   * single step, since every step still touches it. However they got there
   * (the land changed under them, an old save, a blink), they are moved to
   * the nearest open spot at once instead of being left stuck.
   */
  private unstick(p: PlayerState): void {
    if (freeWedged(this.map, p)) this.s.notice(p, 'You were wedged somewhere you could not move, so the world nudged you free.');
  }

  /** What players in the cells beside this one may see of it: everything within view of a border. */
  edge(): Ghosts {
    const cell = this.cell;
    if (!cell) return { players: [], creatures: [], bodies: [], npcs: [] };
    return this.shown((x) => (cell.index > 0 && x < cell.x0 + VIEW_RADIUS) || (cell.index < cell.count - 1 && x >= cell.x1 - VIEW_RADIUS));
  }

  /** What players in the regions around this one may see of it: everything within view of its edges (region/beyond.ts). */
  border(): Ghosts {
    const size = this.map.width;
    return this.shown((x, y) => nearEdge(x, y, size));
  }

  /** Everything standing where `seen` says, as players elsewhere see it. */
  private shown(seen: (x: number, y: number) => boolean): Ghosts {
    return shownWhere(this.s, this.now(), seen);
  }

  /** What the cell at `from` shows near the border, until it next says. */
  seeAcross(from: number, ghosts: Ghosts): void {
    this.ghosts.set(from, ghosts);
  }

  /** What the region (or cell) `from` beside this one shows near its edge, counted from this region's corner (region/beyond.ts). */
  seeBeyond(from: string, ghosts: Ghosts): void {
    this.beyond.set(from, ghosts, this.s.tickCount);
  }

  // --- Replay recording and headless restore -----------------------------------

  setRandom(random: () => number): void {
    this.random = random;
    this.s.random = random;
  }

  setRecorder(recorder?: RegionRecorderInterface): void {
    this.recorder = recorder;
  }

  getRecorder(): RegionRecorderInterface | undefined {
    return this.recorder;
  }

  currentTime(): number {
    return this.now();
  }

  currentTick(): number {
    return this.s.tickCount;
  }

  allPlayers(): PlayerState[] {
    return [...this.s.players.values()];
  }

  allCreatures(): Creature[] {
    return this.s.creatures;
  }

  allBodies(): Body[] {
    return this.s.bodies;
  }

  allTownsfolk(): Townsperson[] {
    return this.s.townsfolk;
  }

  /** Captures an initial state snapshot of the region for replay traces. */
  captureInitialState(): ReplayHeader['initialState'] {
    return captureState(this.s);
  }

  /** Restores the region's simulation state from a replay snapshot. */
  restoreInitialState(initialState: ReplayHeader['initialState'], startTick = 0): void {
    restoreState(this.s, initialState, startTick);
  }
}
