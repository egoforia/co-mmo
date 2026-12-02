import { expect } from 'vitest';
import {
  QUESTS,
  TICK_SECONDS,
  TRIAL_QUESTS,
  addItem,
  choosePath,
  collides,
  completeQuest,
  gainXp,
  regionDef,
  startCharacter,
  xpToNext,
  type CallingId,
  type Character,
  type PlayerInfo,
  type ServerMessage,
} from '@co-mmo/shared';
import { Region, type Connection } from '../src/region.ts';

// Shared by the Path tests (paths.test.ts, path-capstones.test.ts): a hero on
// a Path, alone in the Whispering Woods with creatures too tough to fall.

/** A character of this Calling at `level`, trial done and Path chosen (when given). */
export function hero(calling: CallingId, level: number, path?: string): Character {
  const c = startCharacter('ursine', calling);
  while (c.level < level) gainXp(c, xpToNext(c.level));
  const id = TRIAL_QUESTS[calling];
  const goal = QUESTS[id]!.goal;
  const state = { id, count: goal.kind === 'defeat' ? goal.count : 0, done: false };
  c.quests.push(state);
  if (goal.kind === 'gather') for (const i of goal.items) addItem(c, i.item, i.qty);
  completeQuest(c, state);
  if (path) expect(choosePath(c, path)).toBeUndefined();
  c.energy = 200;
  return c;
}

/** A connection that keeps every message sent to it. */
export function fakeConn() {
  const messages: ServerMessage[] = [];
  const conn: Connection & { messages: ServerMessage[] } = { messages, send: (m) => messages.push(m), close() {} };
  return conn;
}

/** A plain player's details. */
export const info = (id: string, name = id): PlayerInfo => ({ id, name, color: 0xffffff, role: 'player' });
/** The messages of one kind a connection was sent. */
export const of = <T extends ServerMessage['t']>(c: { messages: ServerMessage[] }, t: T) =>
  c.messages.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t);
/** The notices a connection was sent, as text. */
export const notices = (c: { messages: ServerMessage[] }) => of(c, 'notice').map((m) => m.text);

/**
 * Mara in the Whispering Woods on open ground with room to the east, one
 * creature to fight and the rest sent far off.
 */
export function setup(character: Character, region = new Region(regionDef('woods')!, undefined, () => clock.now, () => 0.5), clock = { now: 1_000_000 }) {
  const conn = fakeConn();
  region.join(info('a', 'Mara'), conn, { x: null, y: null }, character);
  const at = openStretch(region);
  region.placePlayer('a', at.x, at.y);
  const [foe, ...others] = region.creatureIds();
  for (const id of others) region.placeCreature(id, at.x + 40, at.y + 40);
  // Creatures tough enough that a level-10 hero's blows show what they do without ending the fight.
  for (const c of (region as unknown as { s: { creatures: { hp: number; def: { hp: number } }[] } }).s.creatures) {
    c.def = { ...c.def, hp: 10_000 };
    c.hp = 10_000;
  }
  const tick = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds / TICK_SECONDS); i++) {
      clock.now += TICK_SECONDS * 1000;
      region.tick();
    }
  };
  const use = (id: string, target?: string) => region.handle('a', { t: 'ability', ability: id, ...(target ? { target } : {}) });
  return { region, clock, conn, foe: foe!, others, at, tick, use, me: () => region.character('a')! };
}

function openStretch(region: Region): { x: number; y: number } {
  const start = region.position('a')!;
  for (let r = 0; r < 30; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = Math.floor(start.x) + dx + 0.5;
        const y = Math.floor(start.y) + dy + 0.5;
        let clear = true;
        for (let s = -1; s <= 9 && clear; s += 0.25) clear = !collides(region.map, x + s, y) && !collides(region.map, x + s, y - 1) && !collides(region.map, x + s, y + 1);
        if (clear) return { x, y };
      }
    }
  }
  throw new Error('no open ground');
}

/** A creature's health now. */
export const hp = (region: Region, id: string) => region.creature(id)!.hp;
/** The ids of the statuses on a player or creature. */
export const statusIds = (region: Region, id: string) => region.statusesOf(id).map((s) => s.id);
