import { describe, expect, it } from 'vitest';
import { ITEMS, ITEM_USE_MS, RECIPES, isTonic, itemCount, maxEnergy, maxHp, newCharacter, regionDef, type PlayerInfo, type ServerMessage, type Status } from '@co-mmo/shared';
import { Region, type Connection } from '../src/region.ts';

// Tonics beyond healing (region/drinks.ts): energy, Graced, Shielded,
// Hallowed and a cleanse, for yourself or a friend close by.

function fakeConn() {
  const messages: ServerMessage[] = [];
  const conn: Connection & { messages: ServerMessage[] } = { messages, send: (m) => messages.push(m), close() {} };
  return conn;
}

const info = (id: string, name = id): PlayerInfo => ({ id, name, color: 0xffffff, role: 'player' });
const notices = (c: { messages: ServerMessage[] }) => c.messages.flatMap((m) => (m.t === 'notice' ? [m.text] : []));

/** Mara carrying one of each tonic, hurt and tired, with Bo beside her. */
function setup() {
  const clock = { now: 1_000_000 };
  const region = new Region(regionDef('sanctum')!, undefined, () => clock.now, () => 0.5);
  const mara = fakeConn();
  const bo = fakeConn();
  const a = newCharacter();
  for (const item of ['goat-horn', 'tonic', 'memory-tonic', 'ember-draught', 'gloam-cordial', 'ashwort-purge', 'barkiron-philter', 'warding-incense', 'pilgrim-bread']) a.inventory.push({ item, qty: 2 });
  a.level = 20; // room for a 70 heal
  a.hp = 1;
  a.energy = 0;
  region.join(info('a', 'Mara'), mara, { x: 20.5, y: 20.5 }, a);
  region.join(info('b', 'Bo'), bo, { x: 21.5, y: 20.5 }, newCharacter());
  const statuses = (id: string) => (region as unknown as { s: { players: Map<string, { statuses: Status[] }> } }).s.players.get(id)!.statuses;
  const use = (item: string, target?: string) => {
    clock.now += ITEM_USE_MS;
    region.handle('a', { t: 'use', item, ...(target ? { target } : {}) });
  };
  return { region, clock, mara, bo, statuses, use };
}

describe('tonics that do more than heal', () => {
  it('are all tonics, with a recipe or a shop for each new one', () => {
    for (const id of ['memory-tonic', 'ember-draught', 'gloam-cordial', 'ashwort-purge', 'barkiron-philter', 'warding-incense', 'pilgrim-bread', 'holy-water', 'tonic']) {
      expect(isTonic(ITEMS[id]), id).toBe(true);
    }
    const made = Object.values(RECIPES).map((r) => r.result.item);
    for (const id of ['memory-tonic', 'ember-draught', 'gloam-cordial', 'ashwort-purge', 'barkiron-philter']) expect(made, id).toContain(id);
  });

  it('a Memory Tonic heals 70, less while Poisoned', () => {
    const { region, statuses, use, clock } = setup();
    use('memory-tonic');
    expect(maxHp(region.character('a')!)).toBeGreaterThan(71);
    expect(region.character('a')!.hp).toBe(71);
    region.character('a')!.hp = 1;
    statuses('a').push({ id: 'poisoned', until: clock.now + 60_000, amount: 0 });
    use('memory-tonic');
    expect(region.character('a')!.hp).toBe(1 + 49);
  });

  it('an Ember Draught gives energy, and is refused when full', () => {
    const { region, mara, use } = setup();
    use('ember-draught');
    expect(region.character('a')!.energy).toBe(Math.min(maxEnergy(region.character('a')!), 40));
    region.character('a')!.energy = maxEnergy(region.character('a')!);
    use('ember-draught');
    expect(itemCount(region.character('a')!, 'ember-draught')).toBe(1);
    expect(notices(mara)).toContain('You are already full of energy.');
  });

  it('a Gloam Cordial graces, and a second sip restarts it rather than stacking', () => {
    const { region, statuses, use } = setup();
    use('gloam-cordial');
    const first = statuses('a').filter((s) => s.id === 'graced');
    expect(first).toHaveLength(1);
    expect(first[0]!.amount).toBe(5);
    use('gloam-cordial');
    expect(statuses('a').filter((s) => s.id === 'graced')).toHaveLength(1);
    expect(region.statusesOf('a').map((s) => s.id)).toContain('graced');
  });

  it('a Barkiron Philter shields for 40', () => {
    const { region, use } = setup();
    use('barkiron-philter');
    expect(region.statusesOf('a').find((s) => s.id === 'shielded')?.amount).toBe(40);
  });

  it('a Barkiron Philter is kept while a stronger, longer shield is up', () => {
    const { region, statuses, use, clock, mara } = setup();
    statuses('a').push({ id: 'shielded', until: clock.now + 60_000, amount: 65 });
    use('barkiron-philter');
    expect(itemCount(region.character('a')!, 'barkiron-philter')).toBe(2);
    expect(notices(mara)).toContain('You are already Shielded for longer.');
  });

  it('cannot be drunk while Stunned, so a purge is no way out of a stun', () => {
    const { region, statuses, use, clock, mara } = setup();
    statuses('a').push({ id: 'stunned', until: clock.now + 60_000 });
    use('ashwort-purge');
    expect(itemCount(region.character('a')!, 'ashwort-purge')).toBe(2);
    expect(notices(mara)).toContain('You are Stunned and cannot act.');
  });

  it('a Gloam Cordial names no giver, so a Grace cast still takes', () => {
    const { statuses, use } = setup();
    use('gloam-cordial');
    expect(statuses('a').find((s) => s.id === 'graced')?.by).toBeUndefined();
  });

  it('a Gloam Cordial over a Bellkeeper\'s Grace makes it nobody\'s', () => {
    const { statuses, use, clock } = setup();
    statuses('a').push({ id: 'graced', until: clock.now + 1500, by: 'b', amount: 4 });
    use('gloam-cordial');
    const grace = statuses('a').find((s) => s.id === 'graced')!;
    expect(grace.by).toBeUndefined();
    expect(grace.amount).toBe(5);
  });

  it('an Ashwort Purge clears ailments, and is kept when there are none', () => {
    const { region, statuses, use, clock, mara } = setup();
    use('ashwort-purge');
    expect(itemCount(region.character('a')!, 'ashwort-purge')).toBe(2);
    expect(notices(mara)).toContain('You have no ailment to clear.');
    statuses('a').push({ id: 'bleeding', until: clock.now + 60_000, amount: 1 });
    use('ashwort-purge');
    expect(region.statusesOf('a').map((s) => s.id)).not.toContain('bleeding');
    expect(itemCount(region.character('a')!, 'ashwort-purge')).toBe(1);
  });

  it('Warding Incense is burned and hallows; bread is eaten', () => {
    const { region, use, mara } = setup();
    use('warding-incense');
    expect(region.statusesOf('a').map((s) => s.id)).toContain('hallowed');
    expect(notices(mara)).toContain('You burn a Warding Incense.');
    use('pilgrim-bread');
    expect(notices(mara)).toContain('You eat a Pilgrim Bread.');
  });

  it('can be given to a friend close by', () => {
    const { region, use, mara, bo } = setup();
    use('barkiron-philter', 'b');
    expect(region.statusesOf('b').find((s) => s.id === 'shielded')?.amount).toBe(40);
    expect(notices(bo)).toContain('Mara gives you a Barkiron Philter.');
    use('memory-tonic', 'b');
    expect(notices(mara)).toContain('Bo is already at full health.');
    expect(itemCount(region.character('a')!, 'memory-tonic')).toBe(2);
  });
});

describe('the belt', () => {
  it('holds stacks outside the bag, used with a belt key', () => {
    const { region, mara } = setup();
    const bag = () => region.character('a')!.inventory;
    region.handle('a', { t: 'belt', action: 'put', from: bag().findIndex((s) => s.item === 'barkiron-philter'), key: 2 });
    expect(region.character('a')!.belt[2]).toEqual({ item: 'barkiron-philter', qty: 2 });
    expect(itemCount(region.character('a')!, 'barkiron-philter')).toBe(0);
    region.handle('a', { t: 'belt', action: 'use', key: 2 });
    expect(region.statusesOf('a').find((s) => s.id === 'shielded')?.amount).toBe(40);
    expect(region.character('a')!.belt[2]).toEqual({ item: 'barkiron-philter', qty: 1 });
    region.handle('a', { t: 'belt', action: 'put', from: bag().findIndex((s) => s.item === 'goat-horn'), key: 0 });
    region.handle('a', { t: 'belt', action: 'use', key: 0 });
    expect(notices(mara)).toContain("Nothing is on your belt's Q key.");
  });

  it('a belt key and a bag click share the two-a-second cap, and Shift gives to a friend', () => {
    const { region, clock, bo } = setup();
    const bag = () => region.character('a')!.inventory;
    region.handle('a', { t: 'belt', action: 'put', from: bag().findIndex((s) => s.item === 'tonic'), key: 0 });
    clock.now += ITEM_USE_MS;
    region.handle('a', { t: 'belt', action: 'use', key: 0 });
    region.handle('a', { t: 'use', item: 'memory-tonic' });
    expect(region.character('a')!.belt[0]?.qty).toBe(1);
    expect(itemCount(region.character('a')!, 'memory-tonic')).toBe(2);
    clock.now += ITEM_USE_MS;
    region.character('b')!.hp = 1;
    region.handle('a', { t: 'belt', action: 'use', key: 0, target: 'b' });
    expect(notices(bo)).toContain('Mara gives you a Tonic.');
    expect(region.character('a')!.belt[0]).toBeNull();
  });

  it('can read a scroll from the belt', () => {
    const { region, clock } = setup();
    region.character('a')!.inventory.push({ item: 'scroll-firebolt', qty: 1 });
    const bag = () => region.character('a')!.inventory;
    region.handle('a', { t: 'belt', action: 'put', from: bag().findIndex((s) => s.item === 'scroll-firebolt'), key: 1 });
    clock.now += ITEM_USE_MS;
    region.handle('a', { t: 'belt', action: 'use', key: 1 });
    expect(region.character('a')!.belt[1]).toBeNull();
  });
});
