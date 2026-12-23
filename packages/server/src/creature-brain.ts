import { SIZE_TILES, TICK_RATE, hashString, rollKit, skillsOf, wornPower, anchorNear, awake, breakOffOf, isSafe, regenOf, collides, creatureRadius, creatureSize, findTileRoute, noticeScale, spotMiddle, stepped, tileTaken, tilesApart, type Among, type MonsterKit, type MonsterSkill, type Bodies, type CreatureDef, type CreatureMood, type RegionMap, type Status, type TileSpot, type Weather } from '@co-mmo/shared';
import { addThreat, chooseTarget } from './threat.ts';
import { canReach, goTo, keepStepping, moveAway, moveToward, stalled, standClear, wander, type Walker } from './walkers.ts';

// How creatures behave, one tick at a time: sleeping out of their hours,
// noticing players (less in the dark and the fog, more if they carry a
// light), fighting, running when hurt or timid, walking patrol rounds and
// roaming in packs. The region owns the creatures and the players; this
// decides what each creature does next. Creatures only notice and strike
// those on their own floor; one chasing someone follows them up or down
// stairs (never a ladder) while they stay within its leash. Who it fights
// is chosen by threat (threat.ts). Each walks on tiles (docs/combat.md),
// standing on a square as wide as its size, and strikes those on a tile
// beside its square; it never steps onto a tile someone holds, so only as
// many as find a free tile about a player can reach them at once.

type Spot = { x: number; y: number };

/** Creatures stroll at this speed (tiles per second) within this many tiles of home. */
const WANDER_SPEED = 1.5;
const WANDER_RADIUS = 4;
/** A chasing creature gives up this far from home and walks back. */
export const LEASH = 8;
/** A `timed` monster gives up once its chase adds up to this many seconds (each counts for more far from home). */
export const CHASE_SECONDS = 20;
/** A `lost` monster led farther than this from home stays where it ends up, and wanders there. */
export const LOST_DISTANCE = LEASH * 2;
/** After breaking off, it looks for no one for this long (ms), so it does not turn straight back to the fight. */
export const CALM_MS = 8000;
/**
 * A creature strikes those this many tiles from its square, a diagonal
 * counting as one: those on a tile touching it, side or corner. A big one
 * stands wider, so more tiles touch it. Eight fit about one player.
 */
export const CREATURE_REACH = 1;
/** Pack creatures this close to one another roam and hunt together. */
export const PACK_RADIUS = 6;
/** A frightened creature runs for at most this long before heading home. */
const FLEE_MS = 4000;
/** How far a patrol's rounds go from its spot, in tiles. */
const PATROL_RADIUS = 3;

/** At what share of its health each behaviour turns and runs; timid creatures always do. */
const FLEE_AT: Partial<Record<CreatureDef['behavior'], number>> = { wander: 0.3, pack: 0.2, timid: Infinity };

export interface Creature extends Walker {
  id: string;
  kind: string;
  def: CreatureDef;
  hp: number;
  /** The player it is fighting. */
  aggro: string | null;
  /** Who has threatened it while it fights, by player id (threat.ts); cleared when it gives up. */
  threat: Record<string, number>;
  returning: boolean;
  /** How long it has chased, in seconds, each counting for more the farther it is from home (a `timed` break-off). */
  chased?: number;
  /** Where it lived before it got lost (a `lost` break-off): it comes back there after it falls. */
  lostFrom?: { x: number; y: number; floor: number };
  /** What it wears and carries, rolled when it appears (monster-gear.ts): its body holds what it carried. */
  kit: MonsterKit;
  /** A buff skill: more on each blow until a time (epoch ms). */
  empowered?: { amount: number; until: number };
  /** How many times it has come back after falling: a new roll of its gear each time. */
  spawns?: number;
  /** Epoch ms when each of its skills (by place in `def.skills`) can be used again. */
  skillReady?: number[];
  /** Epoch ms until which it notices no one, having just broken off a chase (a blow still provokes it). */
  calmUntil?: number;
  lastAttack: number;
  /** Epoch ms when a defeated creature comes back; null while alive. */
  respawnAt: number | null;
  /** The player it is running from, until `fleeUntil`. */
  fleeing: string | null;
  fleeUntil: number;
  /** Out of its hours and resting at home. */
  asleep: boolean;
  /** A patrol's rounds about its spot, and which corner it walks to next. */
  route?: Spot[];
  leg: number;
  /** Running statuses (region/statuses.ts) and when a new stun can take again. */
  statuses: Status[];
  stunImmuneUntil?: number;
  /** Share of its speed its statuses allow this tick (paceOf); full when missing. */
  pace?: number;
  /** The camp it stands in (camps.ts): its camp mates, of any kind, join a fight it is in. */
  camp?: string;
  /** Its kind as made, before the Owner's monster strength (region/monster-strength.ts); `def` when missing. */
  plain?: CreatureDef;
}

/** A player as creatures see them. */
export interface Prey {
  id: string;
  x: number;
  y: number;
  floor: number;
  alive: boolean;
  /** Carrying something that burns or glows, so easy to see in the dark. */
  lit: boolean;
}

/** What a creature's world holds this tick. */
export interface Habitat {
  map: RegionMap;
  now: number;
  tick: number;
  random: () => number;
  /** Where the day is (sky.ts dayPhase) and the region's weather. */
  phase: number;
  weather: Weather;
  players: Prey[];
  /** Every creature in the region, the thinking one too. */
  creatures: Creature[];
  /** The creature strikes this player (the region deals the damage). */
  hurt(c: Creature, playerId: string): void;
  /** The creature uses one of its skills on this player (monster-skills.ts); false when it had nothing to do. */
  skill?(c: Creature, skill: MonsterSkill, playerId: string): boolean;
  /** Everyone standing in the region (hit-boxes.ts), so creatures walk round each other and the players; none, and they pass through. */
  bodies?: Bodies;
  /** How long and far monsters chase, times the plain reach and time (the Owner's chase length, combat-rules.ts); 1 when missing. */
  chase?: number;
}

/**
 * The dice its gear is rolled with each time it appears: its own, from its
 * id, how many times it has come back and the land's seed, so what monsters
 * carry never shifts the dice every fight in the land rolls.
 */
export function kitDice(id: string, spawns: number, seed: number): () => number {
  let s = (hashString(`${id}:${spawns}:${seed}`) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Its plain blow: its own damage, plus its worn weapon's (combat decisions, step 7) and any buff running at `now`. */
export function damageOf(c: Pick<Creature, 'def' | 'kit' | 'empowered'>, now = 0): number {
  const buff = c.empowered && c.empowered.until > now ? c.empowered.amount : 0;
  return c.def.damage + wornPower(c.kit.worn).attack + buff;
}

/** Its Armor (against physical hits) and Ward (against arcane ones): its own, plus what it wears. */
export function defenceOf(c: Pick<Creature, 'def' | 'kit'>, type: 'physical' | 'arcane'): number {
  const worn = wornPower(c.kit.worn);
  return type === 'arcane' ? (c.def.ward ?? 0) + worn.ward : (c.def.armor ?? 0) + worn.armor;
}

/** A new live creature of a kind, at its home spot. */
export function makeCreature(id: string, kind: string, def: CreatureDef, x: number, y: number, random: () => number, floor = 0, seed = 0): Creature {
  return {
    id, kind, def, x, y, floor, width: SIZE_TILES[creatureSize(kind)], home: { x, y, floor }, hp: def.hp, target: null, rest: Math.floor(random() * TICK_RATE * 3),
    aggro: null, threat: {}, returning: false, lastAttack: 0, respawnAt: null, fleeing: null, fleeUntil: 0, asleep: false, leg: 0, statuses: [],
    kit: rollKit(kind, def, kitDice(id, 0, seed)),
    spawns: 0,
  };
}

/** Creature behaviour for one tick: respawn, sleep, notice, fight, run, walk home or roam. */
export function think(c: Creature, h: Habitat): void {
  if (c.respawnAt !== null) {
    if (h.now < c.respawnAt) return;
    if (c.lostFrom) {
      c.home = c.lostFrom;
      delete c.lostFrom;
    }
    // It comes back with new gear: what it carries is rolled again.
    c.spawns = (c.spawns ?? 0) + 1;
    Object.assign(c, { kit: rollKit(c.kind, c.def, kitDice(c.id, c.spawns, h.map.seed)), skillReady: [], respawnAt: null, statuses: [], hp: c.def.hp, x: c.home.x, y: c.home.y, floor: c.home.floor, target: null, returning: false, aggro: null, threat: {}, fleeing: null, asleep: false });
    delete c.to;
    return;
  }
  rest(c);
  const before = { x: c.x, y: c.y };
  act(c, h);
  // Whatever it chose, a step it began is finished.
  keepStepping(h.map, c, before, speedOf(c));
}

/** Each monster heals at its own rate, always: in a fight or out of it (combat decisions, step 6), resting too. */
export function rest(c: Creature): void {
  if (c.hp < c.def.hp) c.hp = Math.min(c.def.hp, c.hp + regenOf(c.def) / TICK_RATE);
}

/** What it does this tick, once alive. */
function act(c: Creature, h: Habitat): void {
  // Put on one spot with others, or someone came to stand on it: step clear first.
  const among = amid(c, h);
  if (among) standClear(h.map, c, WANDER_SPEED, among, h.random);
  const up = awake(c.def.active, h.phase);
  if (up && !c.aggro && !c.fleeing && !c.returning && h.now >= (c.calmUntil ?? 0)) notice(c, h);
  if (c.fleeing) return run(c, h);
  if (c.aggro) return fight(c, h);
  if (c.returning) {
    // Home again: no instant full heal, only its own healing rate.
    if (goTo(h.map, c, c.home, speedOf(c), false, amid(c, h)) || (c.floor === c.home.floor && h.tick % (TICK_RATE * 5) === 0)) c.returning = false;
    return;
  }
  if (!up) return sleep(c, h);
  c.asleep = false;
  if (c.def.behavior === 'patrol') return patrol(c, h);
  if (c.def.behavior === 'pack') {
    const leader = packLeader(c, h.creatures);
    if (leader !== c) return wander(h.map, c, WANDER_SPEED * (c.pace ?? 1) * 1.2, 2.5, h.random, leader, amid(c, h));
  }
  wander(h.map, c, WANDER_SPEED * (c.pace ?? 1), WANDER_RADIUS, h.random, c.home, amid(c, h));
}

/** The creature's body among everyone else's this tick, when the region keeps bodies. */
function amid(c: Creature, h: Habitat): Among | undefined {
  return h.bodies && { self: { r: creatureRadius(creatureSize(c.kind)), kind: 'creature', floor: c.floor, of: c }, bodies: h.bodies };
}

/** How many tiles wide it stands. */
function widthOf(c: Pick<Creature, 'kind' | 'width'>): number {
  return c.width ?? SIZE_TILES[creatureSize(c.kind)];
}

/** Tiles between its square and a player's, a diagonal counting as one: 1 when they touch. */
export function tilesTo(c: Pick<Creature, 'kind' | 'x' | 'y' | 'width'>, p: { x: number; y: number }): number {
  const w = widthOf(c);
  return tilesApart(anchorNear(c.x, c.y, w), w, anchorNear(p.x, p.y), 1);
}

/** How fast it moves when in a hurry, as its statuses allow (Slowed, Rooted). */
function speedOf(c: Creature): number {
  return c.def.speed * (c.pace ?? 1);
}

/**
 * Someone struck, healed against or taunted it: it wakes and fights, or runs
 * if it is timid or badly hurt; a pack joins in. One already fighting keeps
 * its target until threat (threat.ts) turns it.
 */
export function provoke(c: Creature, playerId: string, h: Pick<Habitat, 'creatures' | 'now'>): void {
  c.asleep = false;
  addThreat(c, playerId, 0);
  if (shouldFlee(c)) return flee(c, playerId, h.now);
  if (c.aggro) return;
  c.aggro = playerId;
  c.chased = 0;
  c.returning = false;
  c.target = null;
  rally(c, playerId, h.creatures, h.now);
}

/** Stops fighting or running and walks home, forgetting who threatened it. */
export function giveUp(c: Creature): void {
  c.aggro = null;
  c.threat = {};
  c.fleeing = null;
  c.returning = true;
  c.target = null;
  c.chased = 0;
}

/** Breaks off a chase one way, then notices no one for a while. */
function calm(c: Creature, now: number, way: (c: Creature) => void): void {
  way(c);
  c.calmUntil = now + CALM_MS;
}

/** Led too far (a `lost` break-off): it forgets the fight and makes its home where it stands. */
function getLost(c: Creature): void {
  giveUp(c);
  c.returning = false;
  c.lostFrom ??= { ...c.home };
  c.home = { x: c.x, y: c.y, floor: c.floor };
  delete c.route;
}

/**
 * A player fell or left: off its list. It turns to whoever has the most
 * threat of those still standing, or gives up when nobody is.
 */
export function forget(c: Creature, playerId: string, standing: (id: string) => boolean, now: number): void {
  delete c.threat[playerId];
  if (c.fleeing === playerId) return giveUp(c);
  if (c.aggro !== playerId) return;
  c.aggro = null;
  c.aggro = chooseTarget(c, standing, now);
  if (!c.aggro) giveUp(c);
}

/** What players see it doing, when it is more than going about its business. */
export function mood(c: Creature): CreatureMood | undefined {
  if (c.fleeing) return 'fleeing';
  if (c.asleep) return 'asleep';
  return undefined;
}

/** Looks for someone within its notice range, as far as the hour, the weather and their light allow. */
function notice(c: Creature, h: Habitat): void {
  const def = c.def;
  if (def.behavior === 'wander' || def.notice <= 0) return;
  const from = def.behavior === 'guard' ? c.home : c;
  for (const p of h.players) {
    if (!p.alive || p.floor !== c.floor || Math.hypot(p.x - from.x, p.y - from.y) > def.notice * noticeScale(def.active, h.phase, h.weather, p.lit)) continue;
    if (def.behavior === 'timid') return flee(c, p.id, h.now);
    c.aggro = p.id;
    c.chased = 0;
    addThreat(c, p.id, 0);
    c.asleep = false;
    rally(c, p.id, h.creatures, h.now);
    return;
  }
}

function fight(c: Creature, h: Habitat): void {
  const standing = (id: string) => h.players.some((x) => x.id === id && x.alive);
  c.aggro = chooseTarget(c, standing, h.now);
  const p = h.players.find((x) => x.id === c.aggro);
  if (!p) return giveUp(c);
  // Each kind breaks off its own way (combat decisions, step 6).
  const away = Math.hypot(c.x - c.home.x, c.y - c.home.y);
  const way = breakOffOf(c.def);
  const [long, leash] = [h.chase ?? 1, LEASH * (h.chase ?? 1)];
  let hold = false;
  if (way === 'timed') {
    c.chased = (c.chased ?? 0) + (1 + away / leash) / TICK_RATE;
    if (c.chased > CHASE_SECONDS * long) return calm(c, h.now, giveUp);
  } else if (way === 'lost') {
    if (away > LOST_DISTANCE * long) return calm(c, h.now, getLost);
  } else {
    // At the edge of its reach it keeps watch, striking whoever comes close; it gives up once they are well beyond.
    if (Math.hypot(p.x - c.home.x, p.y - c.home.y) > leash + Math.max(c.def.notice, 2) * 2) return calm(c, h.now, giveUp);
    hold = away >= leash && Math.hypot(p.x - c.home.x, p.y - c.home.y) > away;
  }
  if (shouldFlee(c)) return flee(c, p.id, h.now);
  // Never into a safe area: it stops at the edge (safe-areas.ts).
  if (!hold) {
    const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
    hold = isSafe(h.map, c.x + (p.x - c.x) / d, c.y + (p.y - c.y) / d);
  }
  // Gone up or down: after them by the stairs, or give up if only a ladder leads there.
  if (p.floor !== c.floor) {
    if (!canReach(h.map, c, p)) return giveUp(c);
    goTo(h.map, c, p, speedOf(c), false, amid(c, h));
    return;
  }
  if (tilesTo(c, p) > CREATURE_REACH && !hold) close(c, p, h);
  if (h.now - c.lastAttack < c.def.cooldown * 1000) return;
  // On each beat a skill that is ready and reaches goes first; else its plain blow, up close.
  const skilled = useSkill(c, p, h);
  if (!skilled && tilesTo(c, p) > CREATURE_REACH) return;
  c.lastAttack = h.now;
  if (!skilled) h.hurt(c, p.id);
}

/** Skills a monster uses on itself or its kin, wherever its target stands. */
const SELF_EFFECTS = new Set(['heal', 'shield', 'buff', 'stance', 'cleanse', 'taunt', 'summon']);

/**
 * Uses the first of its skills that is ready and reaches its target (and
 * has something to do: a heal needs someone hurt). True when one was used.
 */
function useSkill(c: Creature, p: Prey, h: Habitat): boolean {
  const skills = skillsOf(c.kind, c.def);
  if (!skills.length || !h.skill) return false;
  c.skillReady ??= [];
  for (let i = 0; i < skills.length; i++) {
    const s = skills[i]!;
    if ((c.skillReady[i] ?? 0) > h.now) continue;
    if (!SELF_EFFECTS.has(s.effect) && tilesTo(c, p) > s.range) continue;
    if (!h.skill(c, s, p.id)) continue;
    c.skillReady[i] = h.now + s.cooldown * 1000;
    return true;
  }
  return false;
}

/** Squares a creature searches for a way to a free tile beside its prey, each tick it closes. */
const CLOSE_LIMIT = 300;

/**
 * Closes in on a player: the shortest way to a free square touching them,
 * round walls and round anyone already about them, so a crowd fans out to
 * the free sides instead of waiting behind. With no free side within reach
 * of its search, it walks straight at them and waits its turn.
 */
function close(c: Creature, p: Prey, h: Habitat): void {
  const among = amid(c, h);
  const width = widthOf(c);
  if (!c.to) {
    const prey = anchorNear(p.x, p.y);
    const from = anchorNear(c.x, c.y, width);
    const free = (t: TileSpot) => !tileTaken(among, t, c.floor, width);
    const search = (arrived: (t: TileSpot) => boolean) => findTileRoute(h.map, { from, toward: prey, width, floor: c.floor, limit: CLOSE_LIMIT, arrived, free });
    // A pack hunts together: one goes round to the far side of a packmate already at the prey, to flank them.
    const across = flankSpot(c, p, prey, h);
    const route = (across && free(across) ? search((t) => t.tx === across.tx && t.ty === across.ty) : undefined)
      ?? search((t) => tilesApart(t, width, prey, 1) === CREATURE_REACH);
    const first = route?.[0];
    if (first) {
      const m = spotMiddle(stepped(from, first), width);
      moveToward(h.map, c, m.x, m.y, speedOf(c), among);
      return;
    }
  }
  moveToward(h.map, c, p.x, p.y, speedOf(c), among);
}

/**
 * For a pack creature closing in: the tile across the prey from a packmate
 * already beside them, where it would flank them; none for other creatures,
 * big ones, or when no packmate stands beside the prey yet.
 */
function flankSpot(c: Creature, p: Prey, prey: TileSpot, h: Habitat): TileSpot | undefined {
  if (c.def.behavior !== 'pack' || widthOf(c) !== 1) return undefined;
  for (const k of h.creatures) {
    if (k === c || k.kind !== c.kind || k.aggro !== p.id || k.respawnAt !== null || k.floor !== c.floor || widthOf(k) !== 1) continue;
    const at = anchorNear(k.x, k.y);
    if (tilesApart(at, 1, prey, 1) !== 1) continue;
    const spot = { tx: prey.tx * 2 - at.tx, ty: prey.ty * 2 - at.ty };
    return spot.tx >= 0 && spot.ty >= 0 && spot.tx < h.map.width && spot.ty < h.map.height ? spot : undefined;
  }
  return undefined;
}

/** Runs from whoever frightened it until it is safe, then heads home. */
function run(c: Creature, h: Habitat): void {
  const p = h.players.find((x) => x.id === c.fleeing);
  const safe = !p || !p.alive || p.floor !== c.floor || Math.hypot(p.x - c.x, p.y - c.y) > c.def.notice + 6;
  if (safe || h.now > c.fleeUntil || Math.hypot(c.x - c.home.x, c.y - c.home.y) > LEASH * 1.5) return giveUp(c);
  moveAway(h.map, c, p.x, p.y, speedOf(c) * 1.1, amid(c, h));
}

/** Out of its hours: walks home and sleeps there. */
function sleep(c: Creature, h: Habitat): void {
  c.target = null;
  const away = c.floor !== c.home.floor || Math.hypot(c.x - c.home.x, c.y - c.home.y) > 0.5;
  // One that cannot find its way home (no stairs back) sleeps where it is.
  if (away && canReach(h.map, c, c.home) && !goTo(h.map, c, c.home, WANDER_SPEED * (c.pace ?? 1), false, amid(c, h))) return;
  c.asleep = true;
}

/** Walks rounds about its spot, corner to corner, pausing at each. */
function patrol(c: Creature, h: Habitat): void {
  c.route ??= rounds(c, h);
  if (c.route.length < 2) return wander(h.map, c, WANDER_SPEED * (c.pace ?? 1), WANDER_RADIUS, h.random, c.home, amid(c, h));
  if (c.rest-- > 0) return;
  const to = c.route[c.leg % c.route.length]!;
  const before = { x: c.x, y: c.y };
  // A creature that cannot get round the corner (something stands in the way) tries the next one.
  if (moveToward(h.map, c, to.x, to.y, WANDER_SPEED * (c.pace ?? 1), amid(c, h)) || stalled(before, c, to)) {
    c.leg = (c.leg + 1) % c.route.length;
    c.rest = Math.floor(TICK_RATE / 2);
  }
}

/** Four corners about its spot that it can stand on, turned a little differently for each creature. */
function rounds(c: Creature, h: Habitat): Spot[] {
  const turn = h.random() * Math.PI / 2;
  const corners: Spot[] = [];
  for (let i = 0; i < 4; i++) {
    const a = turn + (i * Math.PI) / 2;
    const s = { x: c.home.x + Math.cos(a) * PATROL_RADIUS, y: c.home.y + Math.sin(a) * PATROL_RADIUS };
    if (s.x > 0.5 && s.y > 0.5 && s.x < h.map.width - 0.5 && s.y < h.map.height - 0.5 && !collides(h.map, s.x, s.y, c.floor)) corners.push(s);
  }
  return corners;
}

function shouldFlee(c: Creature): boolean {
  const at = FLEE_AT[c.def.behavior] ?? 0;
  return c.hp > 0 && c.hp / c.def.hp <= at;
}

function flee(c: Creature, playerId: string, now: number): void {
  Object.assign(c, { fleeing: playerId, fleeUntil: now + FLEE_MS, aggro: null, returning: false, target: null, asleep: false });
}

/**
 * Others join the hunt: a pack's own kind close by, and a camp's awake mates
 * of any kind (camps.ts), timid ones of which run instead.
 */
function rally(c: Creature, playerId: string, creatures: Creature[], now: number): void {
  const pack = c.def.behavior === 'pack';
  for (const k of creatures) {
    if (k === c || k.floor !== c.floor || k.respawnAt !== null || k.aggro || k.fleeing) continue;
    const mate = (c.camp && k.camp === c.camp && !k.asleep) || (pack && k.kind === c.kind && Math.hypot(k.x - c.x, k.y - c.y) <= PACK_RADIUS);
    if (!mate) continue;
    if (k.def.behavior === 'timid') {
      flee(k, playerId, now);
      continue;
    }
    Object.assign(k, { aggro: playerId, chased: 0, asleep: false, returning: false, target: null });
    addThreat(k, playerId, 0);
  }
}

/** The pack member the others roam after: the first of its kind whose home is near this one's. */
function packLeader(c: Creature, creatures: Creature[]): Creature {
  for (const k of creatures) {
    if (k.kind !== c.kind || k.respawnAt !== null || k.home.floor !== c.home.floor) continue;
    if (Math.hypot(k.home.x - c.home.x, k.home.y - c.home.y) <= PACK_RADIUS) return k;
  }
  return c;
}
