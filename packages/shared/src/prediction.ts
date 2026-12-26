import { walkOn, type Placed } from './floors.ts';
import { PERSON_RADIUS, bodyList, creatureRadius, type Among, type HitBody } from './hit-boxes.ts';
import type { CreatureState } from './protocol.ts';
import type { Vec2 } from './movement.ts';
import type { RegionMap } from './world/map.ts';
import { SIZE_TILES, type TileSpot } from './tiles/grid.ts';

export interface PendingInput {
  seq: number;
  dx: number;
  dy: number;
}

/**
 * Client-side prediction for the local player: inputs move the player
 * immediately, and each server snapshot rewinds to the authoritative
 * position and replays the inputs the server has not applied yet. Stairs
 * are taken here exactly as the server takes them (walkOn), so the floor
 * changes on the same step on both. Creatures stop it where the last
 * snapshot showed them (hit-boxes.ts), as the server stops the player.
 */
export class Predictor {
  private pending: PendingInput[] = [];
  private seq: number;
  position: Placed;
  /** Share of full speed our statuses allow (paceOf), as the last snapshot said; the server applies the same. */
  pace = 1;
  /** Creatures in the way, where the last snapshot showed them (bodiesSeen). */
  bodies: HitBody[] = [];

  /**
   * `lastSeq` carries numbering over when the player changes region, since
   * the server ignores any input numbered at or below one it has applied.
   * `carried` are inputs predicted before the change; the server carries
   * those after `start` over too, so they are replayed here and the player
   * walks on without a jump.
   */
  constructor(private map: RegionMap, start: Vec2 & { floor?: number }, lastSeq = 0, carried: PendingInput[] = [], ack = 0) {
    this.position = { x: start.x, y: start.y, floor: start.floor ?? 0 };
    this.seq = lastSeq;
    if (carried.length) {
      this.pending = carried.slice();
      this.reconcile(ack, start);
    }
  }

  /** Walks on the same land drawn anew (the world editor's drafts), from where we stand now. */
  walkOver(map: RegionMap): void {
    this.map = map;
  }

  get lastSeq(): number {
    return this.seq;
  }

  /** Inputs sent but not yet applied by the server, oldest first. */
  get unapplied(): PendingInput[] {
    return this.pending.slice();
  }

  /** Applies one tick of input locally; returns the message to send. */
  apply(dx: number, dy: number): PendingInput {
    const input = { seq: ++this.seq, dx, dy };
    this.pending.push(input);
    this.position = walkOn(this.map, this.position, dx, dy, this.pace, this.among(this.position.floor));
    return input;
  }

  /** True while our player is between tiles: the step must finish, so an input is sent each tick even with no key held. */
  get stepping(): boolean {
    return this.position.to !== undefined;
  }

  /** Reconciles with the server's state after it applied input `ack`. */
  reconcile(ack: number, server: Vec2 & { floor?: number; to?: TileSpot }): void {
    this.pending = this.pending.filter((i) => i.seq > ack);
    let pos: Placed = { x: server.x, y: server.y, floor: server.floor ?? 0, ...(server.to ? { to: server.to } : {}) };
    for (const input of this.pending) pos = walkOn(this.map, pos, input.dx, input.dy, this.pace, this.among(pos.floor));
    this.position = pos;
  }

  /** Our player among the bodies about them, on their floor. */
  private among(floor: number): Among | undefined {
    return this.bodies.length ? { self: { r: PERSON_RADIUS, kind: 'player', floor }, bodies: bodyList(this.bodies) } : undefined;
  }

  get unacknowledged(): number {
    return this.pending.length;
  }
}

/**
 * The bodies a snapshot shows that stand in a player's way: its creatures
 * and other players (people make way). Party members do let us by; the
 * server knows the party and puts us right if we guessed wrong.
 */
export function bodiesSeen(creatures: CreatureState[] = [], players: { x: number; y: number; floor?: number; fallen?: boolean }[] = []): HitBody[] {
  return [
    ...creatures.map((c): HitBody => ({ x: c.x, y: c.y, floor: c.floor ?? 0, r: creatureRadius(c.size), kind: 'creature', width: SIZE_TILES[c.size ?? 'medium'] })),
    ...players.filter((p) => !p.fallen).map((p): HitBody => ({ x: p.x, y: p.y, floor: p.floor ?? 0, r: PERSON_RADIUS, kind: 'player' })),
  ];
}

interface Sample {
  at: number;
  x: number;
  y: number;
  /** Where the step it was taking ends, when the snapshot said. */
  to?: Vec2;
}

/** How far past the newest snapshot a walker is carried on, ms, when the next one is late. */
const CARRY_ON_MS = 75;
/** How far past the newest snapshot a walker on a known step is drawn at most, ms (Interpolator.ahead). */
export const AHEAD_MS = 250;

/**
 * Smooths another player's (or a creature's) movement: positions are kept
 * on the server's time (SnapshotClock, from each snapshot's tick) and drawn
 * between the two around the moment the clock says to draw, so an unevenly
 * arriving network does not make them speed up and slow down. When the next
 * snapshot is late they walk on for a moment in the same direction, rather
 * than stopping dead and then jumping.
 */
export class Interpolator {
  private samples: Sample[] = [];

  /** Positions taken in so far: grows by one with each new word, so the drawing can tell when one came. */
  heard = 0;

  /** A position at server time `at`, ms, and where the step it is taking ends (`to`), when known. */
  push(at: number, x: number, y: number, to?: Vec2): void {
    const last = this.samples[this.samples.length - 1];
    if (last && at <= last.at) {
      // The same tick again (or an older one): the newest word wins.
      if (at === last.at) {
        Object.assign(last, { x, y, to });
        this.heard++;
      }
      return;
    }
    this.samples.push({ at, x, y, ...(to ? { to } : {}) });
    this.heard++;
    if (this.samples.length > 20) this.samples.shift();
  }

  /**
   * Where it is at server time `t` when that is past the newest snapshot
   * (the server's present, for something near our own player): carried on
   * along the step the newest snapshot named, at the pace it was going,
   * and never past that step's end, so it neither overshoots a stop nor
   * snaps back. Not stepping, or `t` not past the newest: as `sample`.
   */
  ahead(t: number): Vec2 | null {
    const last = this.samples[this.samples.length - 1];
    const before = this.samples[this.samples.length - 2];
    if (!last || !before || !last.to || t <= last.at) return this.sample(t);
    const pace = Math.hypot(last.x - before.x, last.y - before.y) / (last.at - before.at);
    const left = Math.hypot(last.to.x - last.x, last.to.y - last.y);
    const go = pace * Math.min(t - last.at, AHEAD_MS);
    if (go >= left - 1e-9) return { x: last.to.x, y: last.to.y };
    return { x: last.x + ((last.to.x - last.x) / left) * go, y: last.y + ((last.to.y - last.y) / left) * go };
  }

  /** The server's ticks started over (SnapshotClock.arrived): keep what we have on the new timeline. */
  rebase(shift: number): void {
    for (const s of this.samples) s.at += shift;
  }

  /** Counts what we have from another corner (we walked into the next region): the same spots, `dx`, `dy` tiles over. */
  shift(dx: number, dy: number): void {
    for (const s of this.samples) {
      s.x += dx;
      s.y += dy;
      if (s.to) s.to = { x: s.to.x + dx, y: s.to.y + dy };
    }
  }

  /** Where to draw it at server time `t`, ms. */
  sample(t: number): Vec2 | null {
    if (this.samples.length === 0) return null;
    const first = this.samples[0]!;
    if (t <= first.at) return { x: first.x, y: first.y };
    for (let i = this.samples.length - 1; i > 0; i--) {
      const a = this.samples[i - 1]!;
      const b = this.samples[i]!;
      if (t >= a.at && t <= b.at) {
        const f = (t - a.at) / (b.at - a.at);
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
      }
    }
    const last = this.samples[this.samples.length - 1]!;
    const before = this.samples[this.samples.length - 2];
    if (!before) return { x: last.x, y: last.y };
    // Late: carry on as they were going, a little way only.
    const over = Math.min(t - last.at, CARRY_ON_MS);
    const f = over / (last.at - before.at);
    return { x: last.x + (last.x - before.x) * f, y: last.y + (last.y - before.y) * f };
  }
}
