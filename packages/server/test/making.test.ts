import { describe, expect, it } from 'vitest';
import { CRAFT_MS, addItem, itemCount, newCharacter, regionDef, type PlayerInfo, type ServerMessage } from '@co-mmo/shared';
import { Region, type Connection } from '../src/region.ts';

function fakeConn() {
  const messages: ServerMessage[] = [];
  const conn: Connection & { messages: ServerMessage[] } = { messages, send: (m) => messages.push(m), close() {} };
  return conn;
}

const info = (id: string): PlayerInfo => ({ id, name: id, color: 0xffffff, role: 'player' });
const making = (c: { messages: ServerMessage[] }) => c.messages.filter((m) => m.t === 'making').at(-1);
const notices = (c: { messages: ServerMessage[] }) => c.messages.filter((m) => m.t === 'notice').map((m) => (m as { text: string }).text);

/** A player in the woods with a sickle and enough caps for `tonics` Tonics. */
function maker(tonics: number) {
  const clock = { now: 1_000_000 };
  const region = new Region(regionDef('woods')!, undefined, () => clock.now, () => 0.5);
  const conn = fakeConn();
  const c = newCharacter();
  addItem(c, 'tool-herbalism-1');
  addItem(c, 'mushroom-cap', tonics * 2);
  region.join(info('a'), conn, { x: null, y: null }, c);
  const tonic = () => itemCount(region.character('a')!, 'tonic');
  const wait = (ms: number) => {
    clock.now += ms;
    region.tick();
  };
  return { region, clock, conn, tonic, wait };
}

describe('making things takes time', () => {
  it('makes one item every five seconds, as many as asked', () => {
    const { region, conn, tonic, wait } = maker(4);
    region.handle('a', { t: 'craft', recipe: 'tonic', count: 3 });
    expect(making(conn)).toEqual({ t: 'making', recipe: 'tonic', tool: 'tool-herbalism-1', ms: CRAFT_MS, done: 0, total: 3 });
    wait(CRAFT_MS - 100);
    expect(tonic()).toBe(0);
    wait(100);
    expect(tonic()).toBe(1);
    expect(making(conn)).toMatchObject({ t: 'making', done: 1, total: 3 });
    wait(CRAFT_MS);
    wait(CRAFT_MS);
    expect(tonic()).toBe(3);
    expect(making(conn)).toEqual({ t: 'making' });
    wait(CRAFT_MS);
    expect(tonic()).toBe(3);
  });

  it('makes all you can with no cap, then says what ran out', () => {
    const { region, conn, tonic, wait } = maker(3);
    region.handle('a', { t: 'craft', recipe: 'tonic', count: 'all' });
    for (let i = 0; i < 5; i++) wait(CRAFT_MS);
    expect(tonic()).toBe(3);
    expect(notices(conn).at(-1)).toMatch(/^You made 3\. You need more Mushroom Cap/);
    expect(making(conn)).toEqual({ t: 'making' });
  });

  it('stops on Stop, a walk away or a hit, keeping what was made', () => {
    const { region, conn, tonic, wait } = maker(5);
    region.handle('a', { t: 'craft', recipe: 'tonic', count: 'all' });
    wait(CRAFT_MS);
    region.handle('a', { t: 'craft', stop: true });
    wait(CRAFT_MS);
    expect(tonic()).toBe(1);
    expect(notices(conn).at(-1)).toBe('You stop making things.');

    region.handle('a', { t: 'craft', recipe: 'tonic', count: 'all' });
    const me = region.character('a')!;
    const at = region.position('a')!;
    region.placePlayer('a', at.x + 3, at.y);
    wait(CRAFT_MS);
    expect(tonic()).toBe(1);
    expect(notices(conn).at(-1)).toBe('You stop making Tonic.');
    expect(me.inventory.length).toBeGreaterThan(0);
  });

  it('says why at once when not even one can be made', () => {
    const { region, conn } = maker(0);
    region.handle('a', { t: 'craft', recipe: 'tonic', count: 5 });
    expect(notices(conn).at(-1)).toMatch(/You need more Mushroom Cap/);
    expect(conn.messages.some((m) => m.t === 'making')).toBe(false);
  });
});
