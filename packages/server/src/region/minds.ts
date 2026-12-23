import { EVASIVE_DODGE, ITEMS, TALK_RANGE, absorb, isSafe, afterArmor, armor, ward, blocking, canAct, dodgeChance, heldItem, offHandItem, paceOf, spotMiddle, statusOf, type TileSpot, type Weather } from '@co-mmo/shared';
import { CREATURE_REACH, damageOf, forget, think, tilesTo, type Creature, type Habitat, type Prey } from '../creature-brain.ts';
import { live, type Townsperson } from '../townsfolk.ts';
import { useMonsterSkill, type SkillWorld } from './monster-skills.ts';
import { rest, rests, type Watchers } from './resting.ts';
import type { Cell } from './types.ts';
import type { Combat } from './combat.ts';
import type { CombatLogger } from './combat-logger.ts';
import type { Crowd } from './crowd.ts';
import type { Gauges } from './gauges.ts';
import type { Paths } from './paths/index.ts';
import type { PlayerState, RegionState } from './state.ts';

/** One blow a creature deals: how hard, of what kind, and whether up close (only then can a Poised Duelist turn it aside). */
export interface MonsterBlow {
  amount: number;
  type: 'physical' | 'arcane';
  close: boolean;
}

/**
 * Runs the region's creatures and NPCs each tick. How they behave lives in
 * creature-brain.ts and townsfolk.ts; this system shows them the region
 * (its players, the hour, the weather) and deals the blows creatures strike.
 */
export class Minds {
  logger?: CombatLogger;

  constructor(
    private readonly s: RegionState,
    private readonly gauges: Gauges,
    private readonly combat: Pick<Combat, 'strike'>,
    private readonly paths: Paths,
    /** Everyone standing in the region this tick, so nobody walks into anyone (hit-boxes.ts). */
    private readonly crowd?: Crowd,
    /** The strip this region runs, when it is one cell of a split region. */
    private readonly cell?: Cell,
  ) {}

  /**
   * Every creature takes its turn: respawn, sleep, notice, fight, run, walk
   * home or roam. A Stunned one loses its turn; Slowed and Rooted ones move
   * slower or not at all. Calm ones nobody is near rest (resting.ts).
   */
  think(now: number, phase: number, weather: Weather): void {
    const habitat = this.habitat(now, phase, weather);
    const watchers: Watchers = { spots: habitat.players, map: this.s.map, cell: this.cell, fromAcross: this.s.seenFromAcross };
    for (const c of this.s.creatures) {
      c.resting = rests(c, watchers);
      if (c.resting) {
        rest(c);
        continue;
      }
      if (c.respawnAt === null && !canAct(c, now)) continue;
      c.pace = paceOf(c, now);
      think(c, habitat);
    }
  }

  /** NPCs go about their day, but wait while someone is close enough to talk. */
  live(phase: number): void {
    for (const n of this.s.townsfolk) live(n, { map: this.s.map, random: this.s.random, phase, listening: this.listening(n), bodies: this.crowd?.bodies });
  }

  /** The land as its creatures find it this tick. */
  private habitat(now: number, phase: number, weather: Weather): Habitat {
    const players: Prey[] = [];
    for (const p of this.s.players.values()) {
      const lit = [heldItem(p.character), offHandItem(p.character)].some((item) => item && ITEMS[item]?.light);
      // The Hidden (Mirage, Sunfall Dance) are as good as gone to creatures.
      players.push({ id: p.info.id, x: p.x, y: p.y, floor: p.floor, alive: p.character.hp > 0 && !this.paths.hidden(p, now) && !isSafe(this.s.map, p.x, p.y), lit });
    }
    return {
      map: this.s.map, now, tick: this.s.tickCount, random: this.s.random, phase, weather, players, creatures: this.s.creatures, bodies: this.crowd?.bodies, chase: this.s.combatRules.chaseLength,
      hurt: (c, id, far) => {
        const p = this.s.players.get(id);
        if (p) this.hurt(p, c, now, far ? { amount: damageOf(c, now), type: 'physical', close: false } : undefined);
      },
      skill: (c, skill, id) => {
        const p = this.s.players.get(id);
        return !!p && useMonsterSkill(this.skillWorld, c, skill, p, now);
      },
    };
  }

  /** The region as monsters' skills reach it. */
  private get skillWorld(): SkillWorld {
    return { s: this.s, hurt: (p, c, now, blow) => this.hurt(p, c, now, blow), hidden: (p, now) => this.paths.hidden(p, now) };
  }

  /** True while someone stands close enough to talk to this person, so they wait. */
  private listening(n: Townsperson): boolean {
    for (const p of this.s.players.values()) {
      if (p.character.hp > 0 && p.floor === n.floor && Math.hypot(p.x - n.x, p.y - n.y) <= TALK_RANGE) return true;
    }
    return false;
  }

  /**
   * The player stepped off a tile beside creatures fighting them to one out
   * of their reach: each that can act (not Stunned) takes one free swing as
   * they go (docs/combat.md, Leaving a fight). A blink or a jump is no step,
   * so it slips away clean.
   */
  leaving(p: PlayerState, from: TileSpot, to: TileSpot, now: number): void {
    for (const c of this.s.creatures) {
      if (c.aggro !== p.info.id || c.respawnAt !== null || c.floor !== p.floor || !canAct(c, now)) continue;
      if (tilesTo(c, spotMiddle(from)) > CREATURE_REACH || tilesTo(c, spotMiddle(to)) <= CREATURE_REACH) continue;
      this.s.notice(p, `The ${c.def.name} strikes at you as you turn away.`);
      this.hurt(p, c, now);
    }
  }

  /**
   * A creature's blow lands on a player: its plain bite unless `blow` says
   * otherwise (a skill, monster-skills.ts). An arcane blow cannot be dodged,
   * blocked or turned aside, and Ward softens it instead of Armor.
   */
  hurt(p: PlayerState, c: Creature, now: number, blow: MonsterBlow = { amount: damageOf(c, now), type: 'physical', close: true }): void {
    // A creature's bite is physical: Agility may dodge it (more while
    // Evasive), a Poised Duelist turns it aside and strikes back, a shield
    // may block some of it, Armour (gear and Vigor) softens the rest, being
    // Guarded spares a share, and a Shield takes it before health. Path
    // skills change it too (paths/index.ts): nothing reaches the Hidden, a
    // Knelled creature hits softer, Rooted Stand adds Armor, and the
    // Unyielding keep their last point of health.
    if (this.paths.hidden(p, now)) return;
    const arcane = blow.type === 'arcane';
    const dodgeChanceVal = arcane ? 0 : dodgeChance(p.character) + (statusOf(p, 'evasive', now) ? EVASIVE_DODGE : 0);
    const dodgeRoll = arcane ? 1 : this.s.random();
    const dodged = dodgeRoll < dodgeChanceVal;
    if (dodged) {
      if (this.logger?.active) {
        this.logger.record({
          id: `hit-${++this.s.bodyCount}-${now}`,
          at: now,
          tick: this.s.tickCount,
          region: this.s.map.def.id,
          attacker: { id: c.id, name: c.def.name, kind: 'creature' },
          target: { id: p.info.id, name: p.info.name, kind: 'player' },
          action: { id: 'attack', name: 'Attack', kind: 'attack' },
          damageType: 'physical',
          pierce: false,
          rolls: {
            variance: 1,
            dodge: { chance: dodgeChanceVal, rolled: dodgeRoll, dodged: true },
          },
          factors: { base: c.def.damage, power: blow.amount, raw: 0 },
          mitigation: { shieldAbsorb: 0, defenseStat: armor(p.character), afterDefense: 0 },
          finalAmount: 0,
          defeated: false,
        });
      }
      return;
    }
    const poised = blow.close && !arcane ? statusOf(p, 'poised', now) : undefined;
    if (poised) {
      p.statuses.splice(p.statuses.indexOf(poised), 1);
      this.s.notice(p, `You turn the ${c.def.name}'s blow aside and strike back.`);
      this.combat.strike(p, c, poised.amount ?? 0, { type: 'physical', ability: 'riposte' });
      return;
    }
    const varianceRoll = 0.8 + this.s.random() * 0.4;
    let raw = blow.amount * varianceRoll * this.paths.dealtBy(c, now);
    const baseRaw = raw;
    const shield = arcane ? { chance: 0, amount: 0 } : blocking(p.character);
    const blockRoll = arcane ? 1 : this.s.random();
    const blocked = Boolean(shield.chance && blockRoll < shield.chance);
    if (blocked) raw = Math.max(0, raw - shield.amount);
    const guard = statusOf(p, 'guarded', now);
    // Hold the Line: each blow on a Guarded ally steadies the Warden who guards them.
    if (guard?.by && guard.by !== p.info.id) {
      const warden = this.s.players.get(guard.by);
      if (warden) this.gauges.add(warden, 1, 'resolve');
    }
    const targetArmor = arcane ? ward(p.character) : armor(p.character) + this.paths.extraArmor(p);
    // A Duelist in full flow is hard to catch square: each Momentum pip turns a share aside.
    const afterArmorVal = afterArmor(raw, targetArmor) * (1 - (guard?.amount ?? 0) / 100) * (1 - this.gauges.guard(p));
    const absorbed = absorb(p, afterArmorVal, now);
    const amount = this.paths.floor(p, absorbed, now);
    const shieldAbsorb = afterArmorVal - absorbed;
    p.character.hp = Math.max(0, p.character.hp - amount);
    p.lastHurt = now;
    // Steady Breath: now and then a hit leaves a Ranger's Focus be.
    if (!this.paths.steady(p, now)) this.gauges.struck(p);
    this.paths.struck(p, c, amount, now);
    const defeated = p.character.hp === 0;
    this.s.broadcastNear(p, { t: 'hit', by: c.id, target: p.info.id, amount, defeated, ...(arcane ? { damage: 'arcane' as const } : {}), ...(blow.close ? {} : { ranged: true }) });

    if (this.logger?.active) {
      this.logger.record({
        id: `hit-${++this.s.bodyCount}-${now}`,
        at: now,
        tick: this.s.tickCount,
        region: this.s.map.def.id,
        attacker: { id: c.id, name: c.def.name, kind: 'creature' },
        target: { id: p.info.id, name: p.info.name, kind: 'player' },
        action: { id: 'attack', name: 'Attack', kind: 'attack' },
        damageType: blow.type,
        pierce: false,
        rolls: {
          variance: varianceRoll,
          dodge: { chance: dodgeChanceVal, rolled: dodgeRoll, dodged: false },
          block: shield.chance ? { chance: shield.chance, rolled: blockRoll, blocked, amount: blocked ? shield.amount : 0 } : undefined,
        },
        factors: {
          base: c.def.damage,
          power: blow.amount,
          raw: baseRaw,
        },
        mitigation: {
          shieldAbsorb,
          defenseStat: targetArmor,
          afterDefense: afterArmorVal,
        },
        finalAmount: amount,
        defeated,
      });
    }

    // Fallen: every creature after them turns to whoever else threatened it, or goes home.
    if (defeated) this.forgetPlayer(p.info.id, now);
  }

  /** A player fell or left: off every creature's threat list. */
  forgetPlayer(id: string, now: number): void {
    const standing = (other: string) => (this.s.players.get(other)?.character.hp ?? 0) > 0 && other !== id;
    for (const c of this.s.creatures) if (c.threat[id] !== undefined || c.aggro === id || c.fleeing === id) forget(c, id, standing, now);
  }
}
