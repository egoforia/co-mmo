// What each player is sent every tick: people, creatures, bodies, NPCs and marks in view, thinned for crowds (region.ts).
import { VIEW_RADIUS, canSeeAcrossFloors, statusIds, statusViews, type BodyState, type CreatureState, type EntityState, type NpcState, type RegionMap, type StatusView } from '@co-mmo/shared';
import { mood } from '../creature-brain.ts';
import { bodyView, creatureView, npcView, playerView } from '../region-views.ts';
import { STEADY, crowdOf, thinOut, type SnapshotTuning } from './far.ts';
import type { PlayerState, RegionState } from './state.ts';
import type { Ghosts } from './types.ts';
import { worldMarks } from './world-marks.ts';
import { unseen } from '../creature-brain/roles.ts';

/** Snapshots come every tick until `crowdFrom` people and creatures are in view (SnapshotTuning), then less often at these multiples of it (see snapshotEvery). */
const CROWD_STEPS = [1, 2, 3.75];
/** The slowest snapshots: every this many ticks. */
export const MAX_SNAPSHOT_EVERY = 4;

/**
 * How many ticks apart a player's snapshots go out (design doc, Scaling
 * without a cap: update rates drop gracefully rather than refusing logins).
 * A crowd in view makes each snapshot big; a busy process (strain 1 or 2)
 * has less time to make them. Players' own steps are predicted on their
 * screen and others are smoothed, so fewer snapshots look smoother, just a
 * little less precise.
 */
export function snapshotEvery(crowd: number, strain = 0, crowdFrom = STEADY.crowdFrom): number {
  const forCrowd = 1 + CROWD_STEPS.filter((n) => crowd > n * crowdFrom).length;
  return Math.min(MAX_SNAPSHOT_EVERY, forCrowd + strain);
}

/** What a tick's snapshots need beyond the region's state. */
export interface SnapshotOptions {
  now: number;
  /** Players online across the whole world. */
  online: number;
  /** How pressed the process is (see snapshotEvery). */
  strain: number;
  tuning: SnapshotTuning;
  /** Seconds until a Fallen player wakes at the shrine; undefined when standing. */
  fallenLeft(p: PlayerState): number | undefined;
}

/** Sends each player due a snapshot what they can see, here and across borders (`across`). */
export function sendSnapshots(s: RegionState, map: RegionMap, across: Ghosts[], o: SnapshotOptions): void {
  const now = o.now;
  const all = [...s.players.values()];
  const online = o.online;
  const allMarks = worldMarks(s, now);
  for (const p of all) {
    const every = snapshotEvery(p.crowd, o.strain, o.tuning.crowdFrom);
    if (every > 1 && (s.tickCount + p.phase) % every !== 0) {
      s.flush(p);
      continue;
    }
    // What is on their own floor, or across open outdoor balconies/terraces.
    const near = (o: { x: number; y: number; floor?: number }) => canSeeAcrossFloors(map, p, o) && Math.abs(o.x - p.x) <= VIEW_RADIUS && Math.abs(o.y - p.y) <= VIEW_RADIUS;
    const players: EntityState[] = [];
    for (const other of all) {
      if (other === p || !near(other)) continue;
      players.push(playerView(other, statusIds(other, now, other.character.weakenedUntil)));
    }
    const creatures: CreatureState[] = [];
    for (const c of s.creatures) {
      // An ambusher lying in wait is not seen (creature-brain/roles.ts).
      if (c.respawnAt !== null || unseen(c) || !near(c)) continue;
      creatures.push(creatureView(c, mood(c), statusIds(c, now)));
    }
    const bodies: BodyState[] = [];
    for (const b of s.bodies) {
      if (!near(b)) continue;
      bodies.push(bodyView(b, b.loot.length > 0));
    }
    // NPCs are seen only on the player's own floor, never across open terraces.
    const npcNear = (o: { x: number; y: number; floor?: number }) => (o.floor ?? 0) === p.floor && near(o);
    const npcs: NpcState[] = [];
    for (const n of s.townsfolk) {
      if (npcNear(n)) npcs.push(npcView(n));
    }
    // What the cells beside this one show across the border, and the regions around this one across theirs.
    for (const g of across) {
      // Someone halfway over an edge is shown where they now are, once.
      for (const e of g.players) if (!s.players.has(e.id) && near(e)) players.push(e);
      for (const e of g.creatures) if (near(e)) creatures.push(e);
      for (const e of g.bodies) if (near(e)) bodies.push(e);
      for (const e of g.npcs) if (npcNear(e)) npcs.push(e);
    }
    // Far things every other snapshot (region/far.ts), unless crowds already make every snapshot rarer.
    const farEvery = every > 1 ? 1 : o.tuning.farEvery;
    const view = thinOut({ players, creatures, bodies, npcs }, p, s.tickCount + p.phase, farEvery);
    p.crowd = crowdOf(view, farEvery);
    const marks = allMarks.filter(near);
    // The character first: a level gained this tick raises health past the old maximum.
    s.flush(p);
    p.conn.send({
      t: 'snapshot', tick: s.tickCount, ack: p.ack, x: p.x, y: p.y, ...(p.floor ? { floor: p.floor } : {}), ...(p.to ? { to: p.to } : {}), hp: Math.ceil(p.character.hp), energy: Math.floor(p.character.energy), ...fallenFor(o.fallenLeft(p)), ...statusesFor(p, now),
      players: view.players, creatures: view.creatures, bodies: view.bodies, npcs: view.npcs, ...(view.kept.length ? { kept: view.kept } : {}), ...(marks.length ? { marks } : {}), online,
    });
  }
}

/** Everything standing where `seen` says, as players elsewhere see it. */
export function shownWhere(s: RegionState, now: number, seen: (x: number, y: number) => boolean): Ghosts {
  const g: Ghosts = { players: [], creatures: [], bodies: [], npcs: [] };
  for (const p of s.players.values()) {
    if (!seen(p.x, p.y)) continue;
    g.players.push(playerView(p, statusIds(p, now, p.character.weakenedUntil)));
  }
  for (const c of s.creatures) {
    if (c.respawnAt === null && !unseen(c) && seen(c.x, c.y)) g.creatures.push(creatureView(c, mood(c), statusIds(c, now)));
  }
  // Bodies are searched where they lie; from elsewhere they are only seen.
  for (const b of s.bodies) if (seen(b.x, b.y)) g.bodies.push(bodyView(b, false));
  for (const n of s.townsfolk) if (seen(n.x, n.y)) g.npcs.push(npcView(n));
  return g;
}

/** The snapshot's own statuses, sent only when there are some. */
function statusesFor(p: PlayerState, now: number): { statuses?: StatusView[] } {
  const statuses = statusViews(p, now, p.character.weakenedUntil);
  return statuses.length ? { statuses } : {};
}

/** The snapshot's Fallen countdown, sent only while it runs. */
function fallenFor(seconds: number | undefined): { fallen?: number } {
  return seconds === undefined ? {} : { fallen: seconds };
}
