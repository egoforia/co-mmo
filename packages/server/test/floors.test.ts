import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SKY,
  nextHour,
  TICK_RATE,
  stairsToward,
  addRamp,
  addStairs,
  addStorey,
  floorChecks,
  newCharacter,
  regionDef,
  type PlayerInfo,
  type ServerMessage,
  type SnapshotMessage,
} from '@co-mmo/shared';
import { Region, type Connection } from '../src/region.ts';

// Floors in play: Old Bramble's cottage in the Whispering Woods gets a floor
// above, up a flight of stairs, and a cellar down a ladder.

function fakeConn() {
  const messages: ServerMessage[] = [];
  const conn: Connection & { messages: ServerMessage[] } = { messages, send: (m) => messages.push(m), close() {} };
  return conn;
}

const info = (id: string): PlayerInfo => ({ id, name: id, color: 0xffffff, role: 'player' });
const DAY = DEFAULT_SKY.dayMinutes * 60_000;
/** The clock at game hour `h` of the eleventh day. */
const hour = (h: number) => nextHour(h, DAY * 10, DEFAULT_SKY);

/** The woods at an hour, the cottage with its floors, and a player standing in it. */
function cottage(h = 12) {
  const clock = { now: hour(h) };
  const region = new Region(regionDef('woods')!, undefined, () => clock.now, () => 0.5);
  const map = region.map;
  const home = map.buildings[0]!;
  addStorey(map, home, 1, home.style);
  addStorey(map, home, -1, home.style);
  const stairs = addStairs(map, { kind: 'stairs', x: 110, y: 124, width: 2, height: 1, from: 0 });
  const ladder = addStairs(map, { kind: 'ladder', x: 101, y: 130, width: 1, height: 1, from: -1 });
  const conn = fakeConn();
  region.join(info('a'), conn, { x: 110.5, y: 127.5 }, newCharacter());
  let seq = 0;
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      clock.now += 1000 / TICK_RATE;
      region.tick();
    }
  };
  const walk = (dx: number, dy: number, n: number) => {
    for (let i = 0; i < n; i++) {
      region.handle('a', { t: 'input', seq: ++seq, dx, dy });
      tick();
    }
  };
  const snapshot = () => conn.messages.filter((m): m is SnapshotMessage => m.t === 'snapshot').at(-1)!;
  return { region, map, stairs, ladder, conn, tick, walk, snapshot, clock };
}

describe('floors in a building', () => {
  it('are laid out soundly', () => {
    expect(floorChecks(cottage().map)).toEqual([]);
  });

  it('take a player up the stairs and back down, telling them where they are', () => {
    const { walk, snapshot, conn } = cottage();
    const notices = () => conn.messages.filter((m) => m.t === 'notice').map((m) => (m as { text: string }).text);
    // North up the stairs, and on north across the floor above.
    walk(0, -1, 30);
    expect(notices()).toContain('You climb the stairs to floor 1.');
    expect(snapshot().floor).toBe(1);
    expect(snapshot().y).toBeLessThan(121);
    // Back south: down again, coming off the bottom of the stairs.
    walk(0, 1, 30);
    expect(notices()).toContain('You go down the stairs to the ground floor.');
    expect(snapshot().floor).toBeUndefined();
    expect(snapshot().y).toBeGreaterThan(125);
  });

  it('keep people apart: nobody on another floor is seen, heard or spoken to', () => {
    const { region, snapshot, tick, conn, stairs } = cottage();
    tick();
    expect(snapshot().npcs.map((n) => n.id)).toContain('old-bramble');
    region.placePlayer('a', stairs.top.x, stairs.top.y, 1);
    tick();
    expect(snapshot().floor).toBe(1);
    expect(snapshot().npcs).toEqual([]);
    const before = conn.messages.length;
    region.handle('a', { t: 'interact' });
    expect(conn.messages.slice(before).some((m) => m.t === 'dialogue')).toBe(false);
  });

  it('let a creature chase a player up the stairs, but not down a ladder', () => {
    const { region, tick, stairs, ladder } = cottage();
    const [mushroom] = region.creatureIds();
    region.placeCreature(mushroom!, 110.5, 128.5);
    region.facePlayer('a', 0, 1);
    region.handle('a', { t: 'attack' });
    expect(region.creatureMood(mushroom!)?.aggro).toBe('a');
    region.placePlayer('a', stairs.top.x, stairs.top.y - 1, 1);
    tick(4 * TICK_RATE);
    expect(region.floorOf(mushroom!)).toBe(1);
    expect(region.creatureMood(mushroom!)?.aggro).toBe('a');
    // Down to the cellar by the ladder: it cannot follow, and goes home.
    region.placePlayer('a', ladder.bottom.x, ladder.bottom.y, -1);
    tick(2);
    expect(region.creatureMood(mushroom!)?.aggro).toBeNull();
    tick(10 * TICK_RATE);
    expect(region.floorOf(mushroom!)).toBe(0);
  });

  it('let people who live upstairs come down to the square at dusk', () => {
    const { region, clock, tick } = cottage(17.95);
    // Nobody stands about to stop them for a chat.
    region.remove('a');
    region.addNpc({ id: 'test-lodger', name: 'Lodger', asset: 'woods-herbalist', x: 104.5, y: 122.5, floor: 1 });
    tick();
    expect(region.floorOf('test-lodger')).toBe(1);
    clock.now = hour(18.2);
    tick(60 * TICK_RATE);
    const lodger = region.npc('test-lodger')!;
    expect(region.floorOf('test-lodger')).toBe(0);
    expect(Math.hypot(lodger.x - region.map.spawn.x, lodger.y - region.map.spawn.y)).toBeLessThan(8);
  });

  it('are kept when a player comes back, unless that floor is gone', () => {
    const { region, conn, stairs } = cottage();
    region.join(info('b'), conn, { x: stairs.top.x, y: stairs.top.y, floor: 1 }, newCharacter());
    expect(region.position('b')).toEqual({ x: stairs.top.x, y: stairs.top.y, floor: 1 });
    expect(region.remove('b')?.carry.floor).toBe(1);
    // Out in the woods there is no floor 1: they stand on the ground.
    region.join(info('b'), conn, { x: 128.5, y: 129.5, floor: 1 }, newCharacter());
    expect(region.position('b')).toEqual({ x: 128.5, y: 129.5 });
  });
});

/** The woods at an hour, the cottage with only a floor above, up a ramp 3 long rising north, and a player south of it. */
function rampHouse(h = 12) {
  const clock = { now: hour(h) };
  const region = new Region(regionDef('woods')!, undefined, () => clock.now, () => 0.5);
  const map = region.map;
  const home = map.buildings[0]!;
  addStorey(map, home, 1, home.style);
  const ramp = addRamp(map, { x: 104, y: 127, length: 3, from: 0, climbs: 'north' });
  const conn = fakeConn();
  region.join(info('a'), conn, { x: 104.5, y: 131.5 }, newCharacter());
  let seq = 0;
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      clock.now += 1000 / TICK_RATE;
      region.tick();
    }
  };
  const walk = (dx: number, dy: number, n: number) => {
    for (let i = 0; i < n; i++) {
      region.handle('a', { t: 'input', seq: ++seq, dx, dy });
      tick();
    }
  };
  return { region, map, ramp, conn, tick, walk, clock };
}

describe('a ramp in a building', () => {
  it('is laid out soundly, and takes a player up and back down', () => {
    const { map, region, walk, conn } = rampHouse();
    expect(floorChecks(map)).toEqual([]);
    const notices = () => conn.messages.filter((m) => m.t === 'notice').map((m) => (m as { text: string }).text);
    walk(0, -1, 30);
    expect(notices()).toContain('You walk up the ramp to floor 1.');
    expect(region.position('a')?.floor).toBe(1);
    walk(0, 1, 30);
    expect(notices()).toContain('You walk down the ramp to the ground floor.');
    expect(region.position('a')?.floor).toBeUndefined();
  });

  it('lets a creature chase a player up it', () => {
    const { region, tick, ramp } = rampHouse();
    const [mushroom] = region.creatureIds();
    region.placeCreature(mushroom!, 104.5, 132.5);
    region.facePlayer('a', 0, 1);
    region.handle('a', { t: 'attack' });
    expect(region.creatureMood(mushroom!)?.aggro).toBe('a');
    region.placePlayer('a', ramp.top.x, ramp.top.y - 1, 1);
    tick(5 * TICK_RATE);
    expect(region.floorOf(mushroom!)).toBe(1);
    expect(region.creatureMood(mushroom!)?.aggro).toBe('a');
  });

  it('brings people who live upstairs down to the square at dusk', () => {
    const { region, clock, tick } = rampHouse(17.95);
    region.remove('a');
    region.addNpc({ id: 'test-lodger', name: 'Lodger', asset: 'woods-herbalist', x: 110.5, y: 122.5, floor: 1 });
    tick();
    expect(region.floorOf('test-lodger')).toBe(1);
    clock.now = hour(18.2);
    tick(60 * TICK_RATE);
    const lodger = region.npc('test-lodger')!;
    expect(region.floorOf('test-lodger')).toBe(0);
    expect(Math.hypot(lodger.x - region.map.spawn.x, lodger.y - region.map.spawn.y)).toBeLessThan(8);
  });
});

describe("the ramps of Frostpeak's Crag Ridge", () => {
  const ramps = new Region(regionDef('frostpeak')!, undefined, () => hour(12), () => 0.5).map.stairways.filter((s) => s.kind === 'ramp' && s.x >= 60 && s.x <= 92);
  const down = { north: [0, 1], south: [0, -1], east: [-1, 0], west: [1, 0] } as const;

  it.each(ramps.map((r) => [`${r.upper} to ${r.lower} at ${r.x},${r.y}`, r] as const))('lets a player down from floor %s without being taken for wedged', (_, ramp) => {
    const clock = { now: hour(12) };
    const region = new Region(regionDef('frostpeak')!, undefined, () => clock.now, () => 0.5);
    const conn = fakeConn();
    region.join(info('a'), conn, { x: ramp.bottom.x, y: ramp.bottom.y }, newCharacter());
    region.placePlayer('a', ramp.top.x, ramp.top.y, ramp.upper);
    const [dx, dy] = down[ramp.climbs!];
    for (let i = 0; i < 40; i++) {
      region.handle('a', { t: 'input', seq: i + 1, dx, dy });
      clock.now += 1000 / TICK_RATE;
      region.tick();
    }
    const notices = conn.messages.filter((m) => m.t === 'notice').map((m) => (m as { text: string }).text);
    expect(notices.filter((t) => t.includes('wedged'))).toEqual([]);
    expect(region.position('a')?.floor ?? 0).toBe(ramp.lower);
  });

  it('let a creature chase a player down, over a head with no floor under it', () => {
    const clock = { now: hour(12) };
    const region = new Region(regionDef('frostpeak')!, undefined, () => clock.now, () => 0.5);
    const ramp = ramps.find((r) => r.lower === 2)!;
    region.join(info('a'), fakeConn(), { x: ramp.bottom.x, y: ramp.bottom.y }, newCharacter());
    region.placePlayer('a', ramp.top.x, ramp.top.y - 1, 3);
    const [hunter] = region.creatureIds();
    region.placeCreature(hunter!, ramp.top.x, ramp.top.y - 2, 3);
    region.facePlayer('a', 0, -1);
    region.handle('a', { t: 'attack' });
    expect(region.creatureMood(hunter!)?.aggro).toBe('a');
    region.placePlayer('a', ramp.bottom.x, ramp.bottom.y + 2, 2);
    for (let i = 0; i < 6 * TICK_RATE; i++) {
      clock.now += 1000 / TICK_RATE;
      region.tick();
    }
    expect(region.floorOf(hunter!)).toBe(2);
  });

  it("are not climbed by the Eyrie's people on their way home", () => {
    const { map } = new Region(regionDef('frostpeak')!, undefined, () => hour(12), () => 0.5);
    const home = { x: 42.5, y: 87.5, floor: 6 };
    const first = stairsToward(map, { x: 76, y: 112.5, floor: 0 }, home, true, Infinity)!;
    expect(first.kind).not.toBe('ramp');
    expect(first.x).toBeLessThan(60);
    // From the peak there is a way to the Eyrie: back down to the ground first.
    expect(stairsToward(map, { x: 75.5, y: 80.5, floor: 3 }, home, true, Infinity)).toMatchObject({ kind: 'ramp', lower: 2 });
  });
});

describe("the Smugglers' Sea Cave", () => {
  it('takes a player up from the cave mouth, and keeps the hoard guards below their ladder', () => {
    const clock = { now: hour(12) };
    const region = new Region(regionDef('shore')!, undefined, () => clock.now, () => 0.5);
    const up = region.map.stairways.find((s) => s.lower === 0)!;
    const conn = fakeConn();
    region.join(info('a'), conn, { x: up.bottom.x, y: up.bottom.y }, newCharacter());
    const guards = region.creatureIds().filter((id) => region.floorOf(id) === -2);
    expect(guards.length).toBeGreaterThan(0);
    for (let i = 0; i < 20; i++) {
      region.handle('a', { t: 'input', seq: i + 1, dx: 0, dy: -1 });
      clock.now += 1000 / TICK_RATE;
      region.tick();
    }
    expect(region.position('a')?.floor).toBe(1);
    expect(conn.messages.some((m) => m.t === 'notice' && (m as { text: string }).text === "You climb the stairs to the Smugglers' Loft, floor 1.")).toBe(true);
    for (let i = 0; i < 30 * TICK_RATE; i++) {
      clock.now += 1000 / TICK_RATE;
      region.tick();
    }
    for (const id of guards) expect(region.floorOf(id)).toBe(-2);
  });
});
