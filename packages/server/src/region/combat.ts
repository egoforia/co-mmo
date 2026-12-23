import {
  GOLD,
  FLANK_BONUS,
  SIZE_TILES,
  flanks,
  anchorNear,
  clearLine,
  creatureSize,
  facesSquare,
  nearestOf,
  tilesApart,
  tilesFor,
  type TileSpot,
  ABILITIES,
  MARK_BONUS,
  abilityAmount,
  absorb,
  afterArmor,
  canAct,
  statusOf,
  BODY_SECONDS,
  VIEW_RADIUS,
  attackCooldown,
  attackPower,
  attackReach,
  cooldownFactor,
  critChance,
  CRIT_MULTIPLIER,
  discover,
  gainXp,
  partyXp,
  staggerChance,
  wieldedFamily,
  wieldsTrained,
  WOVEN_FACTOR,
  type StatusId,
} from '@co-mmo/shared';
import { defenceOf, provoke } from '../creature-brain.ts';
import { addThreat } from '../threat.ts';
import type { CombatLogger } from './combat-logger.ts';
import { EFFECTS, endStance, helpersAct, holdStances, springTraps, type Blow, type Cast, type EffectKit } from './effects/index.ts';
import type { Fallen } from './fallen.ts';
import type { Gauges } from './gauges.ts';
import { PATH_RULES, type Paths } from './paths/index.ts';
import { SKILL_RULES, tendSanctuaries } from './skills/index.ts';
import type { Quests } from './quests.ts';
import { Pvp } from './pvp.ts';
import { doHeld, holdEarly } from './held-actions.ts';
import type { Creature, PlayerState, RegionState } from './state.ts';
import { tickStatuses } from './statuses.ts';

export interface AttackTraceInfo {
  actionKind?: 'attack' | 'ability' | 'status';
  actionId?: string;
  variance?: number;
  stagger?: { chance: number; rolled: number; staggered: boolean };
  crit?: { chance: number; rolled: number; crit: boolean; multiplier: number };
  base?: number;
  power?: number;
  wovenFactor?: number;
  gaugeFactor?: number;
}

/**
 * Players fighting creatures: plain attacks, abilities, and what a defeat
 * pays (XP shared with the party nearby, gold, a body with its loot).
 * Each ability effect is a small function in effects/; this gives them the
 * moves they share (EffectKit) and ticks statuses, traps, helpers and stances.
 */
export class Combat implements EffectKit {
  logger?: CombatLogger;
  private activeCast?: Cast;
  private lastCrit?: { chance: number; rolled: number; crit: boolean; multiplier: number };

  constructor(
    readonly s: RegionState,
    private readonly quests: Quests,
    readonly gauges: Gauges,
    private readonly fallen: Fallen,
    readonly paths: Paths,
  ) {
    this.pvp = new Pvp(s, paths);
  }

  /** Players fighting players (region/pvp.ts). */
  readonly pvp: Pvp;

  rivalInReach(p: PlayerState, range: number, id?: string, ahead = false): PlayerState | undefined {
    return this.pvp.rivalInReach(p, range, id, ahead);
  }

  rivalsNear(p: PlayerState, at: { x: number; y: number }, range: number): PlayerState[] {
    return this.pvp.rivalsNear(p, at, range);
  }

  hurtPlayer(p: PlayerState, v: PlayerState, raw: number, how: Blow): void {
    this.pvp.hurt(p, v, raw, how);
  }

  /** Raises a Fallen player where they lie (Peal of Waking). */
  raise(p: PlayerState, share: number, by: PlayerState): boolean {
    return this.fallen.raise(p, share, by);
  }

  /**
   * A plain attack (Space) on the chosen creature, or the nearest when it is
   * out of the weapon's reach, once it is ready: bows, wands and the like fire across the room.
   * A melee blow lands only on what stands on the tiles straight ahead of the
   * way the player faces (tiles/facing.ts, egoforia 2026-11-24). A trained
   * greatsword also hits the next creature ahead, a censer everything
   * close to its target, and a heavy weapon may stagger what it hits.
   */
  attack(p: PlayerState, targetId?: string, at = this.s.now()): void {
    const now = this.s.now();
    const ch = p.character;
    if (ch.hp <= 0 || !canAct(p, now)) return;
    // A swing that came a little early is done when it is ready, not lost (held-actions.ts); `at` is then when it was ready.
    if (holdEarly(this.s, this, p, 'heldAttack', at, p.lastAttack + attackCooldown(ch) * 1000, targetId)) return;
    const reach = attackReach(ch);
    const family = wieldedFamily(ch);
    // A blow goes the way they face, so a turn pressed just before it counts: steps sent first are taken first, and the blow waits for them on this tick (doHeld).
    if (!family.ranged && p.inputs.length > 0) {
      p.heldAttack = { at, ...(targetId !== undefined ? { target: targetId } : {}) };
      return;
    }
    p.heldAttack = undefined;
    p.lastAttack = at;
    // A melee blow strikes the tiles ahead of the way they face (spears, greatswords and censers reach a second); shots go any way.
    const ahead = !family.ranged;
    // Another player is struck only when chosen as the target (region/pvp.ts).
    const rival = targetId && this.s.players.has(targetId) ? this.pvp.rivalInReach(p, reach, targetId, ahead) : undefined;
    if (targetId && this.s.players.has(targetId) && !rival) {
      const v = this.s.players.get(targetId)!;
      const why = this.pvp.why(p, v);
      if (why && v !== p) this.s.notice(p, why);
    }
    if (rival) {
      const plain = attackPower(ch) * (0.9 + this.s.random() * 0.2);
      const hit = this.critical(p, plain);
      this.pvp.hurt(p, rival, hit, { type: family.damageType, ranged: family.ranged, ...(hit > plain ? { crit: true } : {}) });
      this.gauges.landed(p);
      return;
    }
    const target = (targetId && this.creatureInReach(p, reach, targetId, ahead)) || this.creatureInReach(p, reach, undefined, ahead);
    if (!target) return;
    const trained = wieldsTrained(ch);
    const hits = [target];
    if (trained && family.targets) {
      for (const c of this.creaturesNear(p, p, reach)) if (hits.length < family.targets && !hits.includes(c) && (!ahead || this.ahead(p, c, reach))) hits.push(c);
    }
    if (trained && family.splash) {
      for (const c of this.creaturesNear(p, target, family.splash)) if (!hits.includes(c)) hits.push(c);
    }
    const power = attackPower(ch);
    const stagger = staggerChance(ch);
    for (const c of hits) {
      const staggerRoll = this.s.random();
      const isStagger = Boolean(stagger && staggerRoll < stagger);
      if (isStagger) this.stagger(c);
      const variance = 0.9 + this.s.random() * 0.2;
      const plain = power * variance;
      const hit = this.critical(p, plain);
      this.strike(p, c, hit, { type: family.damageType, ranged: family.ranged, ...(hit > plain ? { crit: true } : {}) }, {
        actionKind: 'attack',
        actionId: 'attack',
        variance,
        stagger: stagger ? { chance: stagger, rolled: staggerRoll, staggered: isStagger } : undefined,
        base: power,
        power,
      });
      this.gauges.landed(p);
    }
  }

  /**
   * Live creatures on the player's floor within `range` of a point, nearest
   * first: an area is a square of tiles (docs/combat.md), so a creature is in
   * it when any tile of its square is.
   */
  creaturesNear(p: PlayerState, at: { x: number; y: number }, range: number): Creature[] {
    const from = anchorNear(at.x, at.y);
    const tiles = tilesFor(range);
    const apart = (c: Creature) => tilesApart(from, 1, squareOf(c).anchor, squareOf(c).width);
    return this.s.creatures
      .filter((c) => c.respawnAt === null && c.floor === p.floor && apart(c) <= tiles)
      .sort((a, b) => apart(a) - apart(b) || Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
  }

  /**
   * True when the player striking stands on a tile touching the creature and
   * another player on their feet stands on the far side of it
   * (tiles/tactics.ts): flanked, it takes FLANK_BONUS more.
   */
  private flanked(p: PlayerState, c: Creature): boolean {
    const { anchor, width } = squareOf(c);
    const me = anchorNear(p.x, p.y);
    if (tilesApart(anchor, width, me, 1) !== 1) return false;
    for (const o of this.s.players.values()) {
      if (o === p || o.floor !== c.floor || o.character.hp <= 0) continue;
      if (flanks(anchor, width, me, anchorNear(o.x, o.y))) return true;
    }
    return false;
  }

  /** A heavy blow cancels the creature's next attack: it waits a whole rest from now. */
  private stagger(c: Creature): void {
    const rest = c.def.cooldown * 1000;
    c.lastAttack = Math.max(c.lastAttack, this.s.now() - rest) + rest;
  }

  /**
   * The nearest live creature within reach, or the one asked for if it is in
   * reach, counted in tiles from the player's tile to the nearest tile of its
   * square (a big creature is reached at its edge). Past the touching tiles a
   * blow or a shot needs a clear line (tiles/sight.ts): trees, rocks and walls
   * stop it, and bodies too when the Combat page says so. A melee blow
   * (`ahead`) reaches only the tiles straight ahead of the way the player faces.
   */
  creatureInReach(p: PlayerState, range: number, id?: string, ahead = false): Creature | undefined {
    const tiles = tilesFor(range);
    const from = anchorNear(p.x, p.y);
    let target: Creature | undefined;
    let best = Infinity;
    for (const c of this.s.creatures) {
      if (c.respawnAt !== null || c.floor !== p.floor || (id && c.id !== id)) continue;
      const { anchor, width } = squareOf(c);
      const d = tilesApart(from, 1, anchor, width);
      if (d > tiles) continue;
      const far = Math.hypot(c.x - p.x, c.y - p.y);
      if (d * 1000 + far >= best) continue;
      // One standing on the player's own tile (put there, never walked) is struck whichever way they face.
      if (ahead && d > 0 && !facesSquare(from, p.facing, anchor, width, tiles)) continue;
      if (d > 1 && !this.inSight(p, from, c, nearestOf(anchor, width, from))) continue;
      best = d * 1000 + far;
      target = c;
    }
    return target;
  }

  /** True when the creature stands on one of the tiles straight ahead of the way the player faces, within `range`. */
  private ahead(p: PlayerState, c: Creature, range: number): boolean {
    const { anchor, width } = squareOf(c);
    const from = anchorNear(p.x, p.y);
    return tilesApart(from, 1, anchor, width) === 0 || facesSquare(from, p.facing, anchor, width, tilesFor(range));
  }

  /**
   * True when a shot from the player's tile reaches a tile of the creature:
   * the land lets it through, and, when bodies stop shots, nobody else
   * stands on a tile in between.
   */
  private inSight(p: PlayerState, from: TileSpot, target: Creature, to: TileSpot): boolean {
    const blocked = this.s.combatRules.bodiesBlockShots ? this.heldTiles(p, target) : undefined;
    return clearLine(this.s.map, from, to, p.floor, blocked && ((t) => blocked.has(`${t.tx},${t.ty}`)));
  }

  /** The tiles bodies other than the shooter and the target stand on, on the shooter's floor. */
  private heldTiles(p: PlayerState, target: Creature): Set<string> {
    const held = new Set<string>();
    const hold = (anchor: TileSpot, width: number) => {
      for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) held.add(`${anchor.tx + x},${anchor.ty + y}`);
    };
    for (const c of this.s.creatures) {
      if (c === target || c.respawnAt !== null || c.floor !== p.floor) continue;
      const sq = squareOf(c);
      hold(sq.anchor, sq.width);
    }
    for (const o of this.s.players.values()) {
      if (o === p || o.floor !== p.floor || o.character.hp <= 0) continue;
      hold(anchorNear(o.x, o.y), 1);
    }
    for (const n of this.s.townsfolk) if ((n.floor ?? 0) === p.floor) hold(anchorNear(n.x, n.y), 1);
    return held;
  }

  /** Party members on their feet within `radius` of the player (and the player, first). */
  partyNear(p: PlayerState, radius: number): PlayerState[] {
    const party = this.s.hooks.party?.(p.info.id) ?? [p.info.id];
    const near = party
      .map((id) => this.s.players.get(id))
      .filter((m): m is PlayerState => !!m && m !== p && m.character.hp > 0 && m.floor === p.floor && Math.hypot(m.x - p.x, m.y - p.y) <= radius);
    return [p, ...near];
  }

  /** A hit made critical by chance (Agility and Focus raise it) does half again as much. */
  critical(p: PlayerState, amount: number): number {
    // A Duelist's next hit out of a Mirage is critical whatever the dice say.
    if (this.paths.critical(p)) {
      this.lastCrit = { chance: 1, rolled: 0, crit: true, multiplier: CRIT_MULTIPLIER };
      return amount * CRIT_MULTIPLIER;
    }
    const chance = critChance(p.character) + this.gauges.critBonus(p);
    const rolled = this.s.random();
    const isCrit = rolled < chance;
    this.lastCrit = { chance, rolled, crit: isCrit, multiplier: CRIT_MULTIPLIER };
    return isCrit ? amount * CRIT_MULTIPLIER : amount;
  }

  /**
   * Damages a creature (halved while Weakened, more if it is Marked by the
   * player or their party): its shield takes the hit first, then its Armor
   * softens physical hits and its Ward arcane ones, unless the blow pierces.
   * The damage is threat from the player (times the ability's `threat`).
   * A defeat pays the rewards.
   */
  strike(p: PlayerState, target: Creature, raw: number, how: Blow, traceInfo?: AttackTraceInfo): void {
    const now = this.s.now();
    const weakened = now < p.character.weakenedUntil ? 0.5 : 1;
    const mark = statusOf(target, 'marked', now);
    const marked = mark?.by && (mark.by === p.info.id || (this.s.hooks.party?.(p.info.id) ?? []).includes(mark.by)) ? 1 + MARK_BONUS : 1;
    const pathBonus = this.paths.dealtTo(p, target, now);
    const flanked = this.flanked(p, target) ? 1 + FLANK_BONUS : 1;
    const rawBeforeAbsorb = raw * weakened * marked * pathBonus * flanked;
    const afterAbsorb = absorb(target, rawBeforeAbsorb, now);
    const shieldAbsorb = rawBeforeAbsorb - afterAbsorb;
    const defence = how.pierce ? 0 : defenceOf(target, how.type === 'arcane' ? 'arcane' : 'physical');
    // A monster's stance skill spares it a share of every blow.
    const amount = afterArmor(afterAbsorb, defence ?? 0) * (1 - (statusOf(target, 'guarded', now)?.amount ?? 0) / 100);
    target.hp = Math.max(0, target.hp - amount);
    const defeated = target.hp === 0;
    const { ability, ranged, type } = how;
    this.s.broadcastNear(target, { t: 'hit', by: p.info.id, target: target.id, amount, defeated, damage: type, ...(ability ? { ability } : {}), ...(ranged ? { ranged } : {}) });

    const threatMultiplier = (ability && ABILITIES[ability]?.threat) || 1;
    const threatAdded = amount * threatMultiplier;
    const currentThreat = target.threat[p.info.id] ?? 0;

    if (this.logger?.active) {
      const cast = this.activeCast;
      const crit = traceInfo?.crit ?? this.lastCrit;
      const actionKind = traceInfo?.actionKind ?? (cast ? 'ability' : ability ? 'ability' : 'attack');
      const actionId = traceInfo?.actionId ?? cast?.id ?? ability ?? 'attack';
      const actionName = actionId === 'attack' ? 'Attack' : (ABILITIES[actionId]?.name ?? actionId);
      const baseVal = traceInfo?.base ?? cast?.a.base ?? raw;
      const powerVal = traceInfo?.power ?? (cast ? abilityAmount(p.character, cast.a) : raw);
      const varianceVal = traceInfo?.variance ?? cast?.variance ?? 1;

      this.logger.record({
        id: `hit-${++this.s.bodyCount}-${now}`,
        at: now,
        tick: this.s.tickCount,
        region: this.s.map.def.id,
        attacker: {
          id: p.info.id,
          name: p.info.name,
          kind: 'player',
          calling: p.character.calling,
        },
        target: {
          id: target.id,
          name: target.def.name,
          kind: 'creature',
        },
        action: {
          id: actionId,
          name: actionName,
          kind: actionKind,
        },
        damageType: type,
        pierce: Boolean(how.pierce),
        rolls: {
          variance: varianceVal,
          crit,
          stagger: traceInfo?.stagger,
        },
        factors: {
          base: baseVal,
          power: powerVal,
          raw,
          weakenedFactor: weakened,
          markedFactor: marked,
          ...(flanked > 1 ? { flankFactor: flanked } : {}),
          wovenFactor: cast?.woven ? WOVEN_FACTOR : traceInfo?.wovenFactor,
          gaugeFactor: traceInfo?.gaugeFactor,
        },
        mitigation: {
          shieldAbsorb,
          defenseStat: defence ?? 0,
          afterDefense: amount,
        },
        finalAmount: amount,
        defeated,
        threat: {
          added: threatAdded,
          newTotal: currentThreat + threatAdded,
        },
      });
    }
    this.lastCrit = undefined;
    this.paths.landed(p, target, amount, how, now);
    if (!defeated) addThreat(target, p.info.id, threatAdded);
    // One felled by the first blow still brings its mates.
    provoke(target, p.info.id, { creatures: this.s.creatures, now });
    if (!defeated) return;
    target.respawnAt = now + target.def.respawnSeconds * 1000;
    target.aggro = null;
    target.threat = {};
    target.statuses = [];
    this.reward(p, target);
  }

  /**
   * Uses an ability (keys 1 to 6): its effect (effects/), or the Calling
   * skill's own rule (skills/), checks it can be used, then Energy and the
   * rest are paid and it runs. Skills that add gauge pips add them after.
   * Using a stance that is already held leaves it, at no cost.
   */
  useAbility(p: PlayerState, id: string, targetId?: string): void {
    const a = ABILITIES[id];
    const ch = p.character;
    if (!a || !ch.abilities.includes(id) || ch.hp <= 0) return;
    const now = this.s.now();
    if (!canAct(p, now)) return this.s.notice(p, 'You are Stunned and cannot act.');
    if (a.effect === 'stance' && p.stance?.ability === id) return endStance(this, p);
    // A Path skill used again while what it made is out ends it, like leaving a stance (the spirit hawk).
    const ended = PATH_RULES[id]?.again?.(this, p, id);
    if (ended) return this.s.notice(p, ended);
    if (holdEarly(this.s, this, p, 'heldAbility', now, p.readyAt.get(id) ?? 0, targetId, id)) return;
    // A blow (strike) goes the way they face: it waits for steps and turns sent before it, as a plain attack does.
    if (a.effect === 'strike' && p.inputs.length > 0) {
      p.heldAbility = { at: now, ability: id, ...(targetId !== undefined ? { target: targetId } : {}) };
      return;
    }
    if (ch.energy < a.energy) return this.s.notice(p, `Not enough Energy for ${a.name}.`);
    const effect = EFFECTS[a.effect];
    // A Calling skill or Path skill may check and do more than its effect's data says (skills/, paths/).
    const rule = SKILL_RULES[id] ?? PATH_RULES[id];
    const cast: Cast = { p, id, a, now, amount: 0, ...(targetId ? { targetId } : {}) };
    const refused = rule?.ready ? rule.ready(this, cast, effect) : effect.ready?.(this, cast);
    if (refused) return this.s.notice(p, refused);
    ch.energy -= a.energy;
    // Wit shortens the rest; the client shows the rest it is told.
    const rest = Math.round(a.cooldown * cooldownFactor(ch) * 10) / 10;
    p.readyAt.set(id, now + rest * 1000);
    p.conn.send({ t: 'cooldown', ability: id, seconds: rest });
    p.dirty = true;
    // The gauge may lift it: a finisher grows with the pips it spends, a Woven spell doubles.
    const spend = this.gauges.cast(p, a);
    const variance = 0.9 + this.s.random() * 0.2;
    cast.variance = variance;
    const scaledBase = this.paths.castAmount(p, a, abilityAmount(ch, a));
    cast.amount = scaledBase * variance * spend.factor;
    if (spend.woven) cast.woven = true;
    if (spend.spent) cast.spent = spend.spent;
    this.activeCast = cast;
    try {
      if (rule?.run) rule.run(this, cast, effect);
      else effect.run(this, cast);
    } finally {
      this.activeCast = undefined;
    }
    this.gauges.spend(p, spend);
    // Riposte and Sidestep add Momentum (a taunt counts what it turned, effects/marks.ts).
    if (a.gain && a.effect !== 'taunt') this.gauges.add(p, a.gain);
    this.paths.afterCast(p, a, spend);
    this.s.credit(id, p, 'use');
  }

  /** Each tick: kept swings come due, statuses wear off and hurt, traps spring, helpers strike, Sanctuaries heal, stances drain Energy and gauges move. */
  tick(now: number): void {
    doHeld(this.s.players.values(), now, this);
    tickStatuses(this.s, now, (by, c, amount, id) => this.strike(by, c, amount, statusBlow(id), { actionKind: 'status', actionId: id }));
    springTraps(this, now);
    helpersAct(this, now);
    tendSanctuaries(this, now);
    holdStances(this);
    this.paths.tick(now);
    this.gauges.tick(now);
  }

  private reward(p: PlayerState, c: Creature): void {
    const ch = p.character;
    // Party members close by share the XP and the quest progress.
    const party = this.s.hooks.party?.(p.info.id) ?? [p.info.id];
    const sharers = party
      .map((id) => this.s.players.get(id))
      .filter((m): m is PlayerState => !!m && (m === p || (m.character.hp > 0 && Math.abs(m.x - c.x) <= VIEW_RADIUS && Math.abs(m.y - c.y) <= VIEW_RADIUS)));
    const xp = partyXp(c.def.xp, sharers.length);
    const gained: string[] = [sharers.length > 1 ? `+${xp} XP (shared)` : `+${xp} XP`];
    const [lo, hi] = c.def.gold;
    const gold = lo + Math.floor(this.s.random() * (hi - lo + 1));
    // What it carried stays on its body for anyone to take (E), its gold too: rolled when it appeared from its loot as set in God's View and by wishes, its worn gear among it.
    this.s.bodies.push({
      id: `body-${++this.s.bodyCount}`, kind: c.kind, def: c.def, x: c.x, y: c.y, floor: c.floor,
      until: this.s.now() + BODY_SECONDS * 1000, finders: sharers.map((m) => m.info.id), loot: [...(gold > 0 ? [{ item: GOLD, qty: gold }] : []), ...c.kit.carried.map((s) => ({ ...s }))],
    });
    discover(ch, c.kind);
    this.s.hooks.event?.('defeat', p.info.id, { creature: c.kind });
    this.s.credit(c.kind, p, 'defeat');
    this.s.notice(p, `Defeated ${c.def.name}: ${gained.join(', ')}. Press E beside its body to search it.`);
    for (const m of sharers) {
      if (m !== p) {
        discover(m.character, c.kind);
        this.s.notice(m, `${p.info.name} defeated ${c.def.name}: +${xp} XP (shared).`);
      }
      this.quests.countDefeat(m, c.kind);
      this.s.levelUps(m, gainXp(m.character, xp));
      m.dirty = true;
    }
  }
}

/** A damage status's tick: Burning is arcane; Bleeding and Poison go past armour. */
function statusBlow(id: StatusId): Blow {
  return id === 'burning' ? { type: 'arcane' } : { type: 'physical', pierce: true };
}

/** The square of tiles a creature stands on. */
function squareOf(c: Creature): { anchor: TileSpot; width: number } {
  const width = c.width ?? SIZE_TILES[creatureSize(c.kind)];
  return { anchor: anchorNear(c.x, c.y, width), width };
}
