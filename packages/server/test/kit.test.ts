import { describe, expect, it } from 'vitest';
import {
  ABILITIES,
  cooldownFactor,
  CREATOR_LEVEL_FAVOR,
  CREATOR_XP,
  ITEMS,
  EDIT_KINDS,
  addItem,
  copyBase,
  copyId,
  itemCount,
  CRAFT_MS,
  newCharacter,
  regionDef,
  stampEdit,
  type PlayerInfo,
  type ServerMessage,
  goldOf,
  setGold,
  DEFAULT_SKY,
  nextHour,
} from '@co-mmo/shared';
import { Region, type Connection } from '../src/region.ts';
import { Store } from '../src/store.ts';
import { account, app, joined, start, wish } from './helpers.ts';

/** Mid-morning, as these fights were tuned in: the hour a 1,000,000 ms clock stood at under the old one-hour day. */
const MORNING = nextHour(6.67, 1_000_000, DEFAULT_SKY);

function fakeConn() {
  const messages: ServerMessage[] = [];
  const conn: Connection & { messages: ServerMessage[] } = { messages, send: (m) => messages.push(m), close() {} };
  return conn;
}

const info = (id: string, name = id): PlayerInfo => ({ id, name, color: 0xffffff, role: 'player' });
const of = <T extends ServerMessage['t']>(c: { messages: ServerMessage[] }, t: T) =>
  c.messages.filter((m): m is Extract<ServerMessage, { t: T }> => m.t === t);
const notices = (c: { messages: ServerMessage[] }) => of(c, 'notice').map((m) => m.text);

function setup(id: string) {
  const clock = { now: MORNING };
  const region = new Region(regionDef(id)!, undefined, () => clock.now, () => 0.5);
  // Tests fight beside the arrival square: no safe areas here (safe-areas.ts has its own tests).
  region.map.safe = [];
  return { region, clock };
}

/** Stands a player right beside an NPC. */
function besideNpc(region: Region, player: string, npc: string): void {
  const n = region.npc(npc)!;
  region.placePlayer(player, n.x + 0.5, n.y);
}

describe('shops and trainers', () => {
  it('Marina sells and buys, but only while you stand with her', () => {
    const { region } = setup('shore');
    const conn = fakeConn();
    const c = newCharacter();
    setGold(c, 30);
    addItem(c, 'crab-shell', 4);
    region.join(info('a', 'Mara'), conn, { x: null, y: null }, c);
    region.placePlayer('a', 10, 10);
    region.handle('a', { t: 'shop', action: 'buy', npc: 'marina', id: 'wooden-sword' });
    expect(notices(conn).at(-1)).toMatch(/Walk up to Marina/);

    besideNpc(region, 'a', 'marina');
    region.handle('a', { t: 'interact' });
    expect(of(conn, 'dialogue').at(-1)).toMatchObject({ shop: true });
    region.handle('a', { t: 'shop', action: 'buy', npc: 'marina', id: 'wooden-sword' });
    region.handle('a', { t: 'shop', action: 'sell', npc: 'marina', id: 'crab-shell', qty: 4 });
    const ch = region.character('a')!;
    // What a shop sells is its own copy, made by the shopkeeper at standard quality.
    const swords = ch.inventory.filter((s) => copyBase(s.item) === 'wooden-sword');
    expect(swords).toHaveLength(1);
    expect(ITEMS[swords[0]!.item]!.copy).toMatchObject({ of: 'wooden-sword', quality: 100, maker: { kind: 'npc' } });
    expect(itemCount(ch, 'crab-shell')).toBe(0);
    expect(goldOf(ch)).toBe(30 - 15 + 4 * 2);
    expect(goldOf(of(conn, 'character').at(-1)!.character)).toBe(goldOf(ch));
  });

  it('Sister Amala teaches Mend, which heals for Energy and then rests', () => {
    const { region, clock } = setup('sanctum');
    const conn = fakeConn();
    const c = newCharacter();
    setGold(c, 15);
    region.join(info('a', 'Mara'), conn, { x: null, y: null }, c);
    besideNpc(region, 'a', 'sister-amala');
    region.handle('a', { t: 'shop', action: 'learn', npc: 'sister-amala', id: 'mend' });
    const ch = region.character('a')!;
    expect(ch.abilities).toEqual(['mend']);
    ch.hp = 5;
    const energy = ch.energy;
    region.handle('a', { t: 'ability', ability: 'mend' });
    expect(ch.hp).toBeGreaterThan(5);
    expect(ch.energy).toBe(energy - ABILITIES.mend!.energy);
    expect(of(conn, 'cooldown').at(-1)).toMatchObject({ ability: 'mend', seconds: Math.round(ABILITIES.mend!.cooldown * cooldownFactor(ch) * 10) / 10 });
    const healed = ch.hp;
    ch.hp = 5;
    region.handle('a', { t: 'ability', ability: 'mend' });
    expect(ch.hp).toBe(5);
    clock.now += ABILITIES.mend!.cooldown * 1000;
    region.handle('a', { t: 'ability', ability: 'mend' });
    expect(ch.hp).toBe(healed);
  });
});

describe('abilities and gear in combat', () => {
  it('Firebolt hits a creature five steps away and needs Energy', () => {
    const { region, clock } = setup('woods');
    const conn = fakeConn();
    const c = newCharacter();
    c.abilities.push('firebolt');
    region.join(info('a'), conn, { x: null, y: null }, c);
    const id = region.creatureIds().find((k) => k.includes('walking-mushroom'))!;
    const me = region.position('a')!;
    region.placeCreature(id, me.x + 4, me.y);
    const hp = region.creature(id)!.hp;
    region.handle('a', { t: 'ability', ability: 'firebolt' });
    expect(region.creature(id)!.hp).toBeLessThan(hp);
    expect(of(conn, 'hit').at(-1)).toMatchObject({ target: id, ability: 'firebolt' });
    region.character('a')!.energy = 0;
    clock.now += ABILITIES.firebolt!.cooldown * 1000;
    region.handle('a', { t: 'ability', ability: 'firebolt' });
    expect(notices(conn).at(-1)).toMatch(/Not enough Energy/);
  });

  it('an ability you have not learned does nothing', () => {
    const { region } = setup('woods');
    const conn = fakeConn();
    region.join(info('a'), conn, { x: null, y: null }, newCharacter());
    region.handle('a', { t: 'ability', ability: 'firebolt' });
    expect(of(conn, 'hit')).toHaveLength(0);
  });

  it('armour softens creature blows', () => {
    const hits = (gear: boolean) => {
      const { region, clock } = setup('desert');
      const conn = fakeConn();
      const c = newCharacter();
      if (gear) {
        addItem(c, 'shell-mail');
        region.join(info('a'), conn, { x: null, y: null }, c);
        region.handle('a', { t: 'equip', item: 'shell-mail' });
      } else {
        region.join(info('a'), conn, { x: null, y: null }, c);
      }
      const id = region.creatureIds().find((k) => k.includes('sun-scarab'))!;
      const me = region.position('a')!;
      region.placeCreature(id, me.x + 1, me.y);
      for (let i = 0; i < 40 && !of(conn, 'hit').some((h) => h.target === 'a'); i++) {
        region.tick();
        clock.now += 100;
      }
      return of(conn, 'hit').find((h) => h.target === 'a')!.amount;
    };
    expect(hits(true)).toBeLessThan(hits(false));
  });
});

describe('crafting on the server', () => {
  it('makes a Tonic from mushroom caps', () => {
    const { region, clock } = setup('woods');
    const conn = fakeConn();
    const c = newCharacter();
    addItem(c, 'mushroom-cap', 4);
    region.join(info('a'), conn, { x: null, y: null }, c);
    region.handle('a', { t: 'craft', recipe: 'tonic' });
    expect(notices(conn).at(-1)).toMatch(/need a sickle/);
    addItem(region.character('a')!, 'tool-herbalism-1');
    region.handle('a', { t: 'craft', recipe: 'tonic' });
    // Making takes CRAFT_MS (region/making.ts).
    clock.now += CRAFT_MS;
    region.tick();
    expect(itemCount(region.character('a')!, 'tonic')).toBe(1);
    expect(notices(conn).at(-1)).toMatch(/You made a Tonic/);
    expect(region.character('a')!.crafts?.herbalism?.xp).toBeGreaterThan(0);
  });

  it('binds a unique piece to whoever first wears it', () => {
    const { region } = setup('sanctum');
    const conn = fakeConn();
    const c = newCharacter();
    const bow = copyId({ of: 'demonhorn-bow', quality: 110, maker: { kind: 'player', name: 'Ilya' } }, 'abc');
    addItem(c, bow);
    region.join(info('a', 'Mara'), conn, { x: null, y: null }, c);
    region.handle('a', { t: 'equip', item: bow });
    expect(notices(conn).at(-1)).toMatch(/You put on the Demonhorn Bow\. It binds to you\./);
    expect(ITEMS[region.character('a')!.equipment.weapon!]).toMatchObject({ bound: true });
  });

  it('gives a people its home tools once, and masters name you one of theirs', () => {
    const { region } = setup('woods');
    const conn = fakeConn();
    const c = newCharacter();
    c.race = 'cervid';
    region.join(info('a', 'Mara'), conn, { x: null, y: null }, c);
    expect(notices(conn).at(-1)).toMatch(/tools are in your bag: Axe and Sickle|tools are in your bag: Sickle and Axe/);
    const ch = region.character('a')!;
    expect(itemCount(ch, 'tool-herbalism-1')).toBe(1);
    besideNpc(region, 'a', 'old-bramble');
    region.handle('a', { t: 'shop', action: 'master', npc: 'old-bramble', id: 'smithing' });
    expect(notices(conn).at(-1)).toMatch(/cannot make you a master/);
    region.handle('a', { t: 'shop', action: 'master', npc: 'old-bramble', id: 'herbalism' });
    expect(notices(conn).at(-1)).toMatch(/names you a master of Herbalism/);
    expect(ch.masteries).toEqual(['herbalism']);
  });
});

describe('trading between players', () => {
  function two() {
    const { region } = setup('sanctum');
    const a = fakeConn();
    const b = fakeConn();
    const ca = newCharacter();
    addItem(ca, 'crab-shell', 3);
    const cb = newCharacter();
    setGold(cb, 20);
    region.join(info('a', 'Mara'), a, { x: null, y: null }, ca);
    region.join(info('b', 'Ilya'), b, { x: null, y: null }, cb);
    return { region, a, b };
  }

  it('swaps only when both agree to what is on the table', () => {
    const { region, a, b } = two();
    region.handle('a', { t: 'trade', action: 'request', name: 'ilya' });
    expect(of(b, 'trade-request').at(-1)).toMatchObject({ from: { id: 'a', name: 'Mara' } });
    region.handle('b', { t: 'trade', action: 'accept' });
    expect(of(a, 'trade').at(-1)!.trade).toMatchObject({ with: { name: 'Ilya' } });
    region.handle('a', { t: 'trade', action: 'offer', offer: { items: [{ item: 'crab-shell', qty: 3 }], gold: 0 } });
    region.handle('b', { t: 'trade', action: 'offer', offer: { items: [], gold: 12 } });
    region.handle('a', { t: 'trade', action: 'confirm' });
    // A change after agreeing clears both agreements.
    region.handle('b', { t: 'trade', action: 'offer', offer: { items: [], gold: 10 } });
    expect(of(a, 'trade').at(-1)!.trade).toMatchObject({ myConfirm: false, theirConfirm: false });
    region.handle('b', { t: 'trade', action: 'confirm' });
    expect(itemCount(region.character('b')!, 'crab-shell')).toBe(0);
    region.handle('a', { t: 'trade', action: 'confirm' });
    expect(itemCount(region.character('b')!, 'crab-shell')).toBe(3);
    expect(goldOf(region.character('a')!)).toBe(10);
    expect(goldOf(region.character('b')!)).toBe(10);
    expect(of(a, 'trade').at(-1)!.trade).toBeNull();
    expect(notices(b).at(-1)).toMatch(/Trade done/);
  });

  it('will not offer what you do not have, nor the Bible', () => {
    const { region, a } = two();
    region.handle('a', { t: 'trade', action: 'request', name: 'Ilya' });
    region.handle('b', { t: 'trade', action: 'accept' });
    region.handle('a', { t: 'trade', action: 'offer', offer: { items: [{ item: 'crab-shell', qty: 9 }], gold: 0 } });
    expect(notices(a).at(-1)).toMatch(/do not have all/);
    region.handle('a', { t: 'trade', action: 'offer', offer: { items: [{ item: 'bible', qty: 1 }], gold: 0 } });
    expect(of(a, 'trade').at(-1)!.trade!.mine.items).toEqual([]);
  });

  it('ends the trade when one side walks away', () => {
    const { region, b } = two();
    region.handle('a', { t: 'trade', action: 'request', name: 'Ilya' });
    region.handle('b', { t: 'trade', action: 'accept' });
    region.remove('a');
    expect(of(b, 'trade').at(-1)!.trade).toBeNull();
    expect(notices(b).at(-1)).toMatch(/walked away/);
  });

  it('only trades with someone close by', () => {
    const { region, a } = two();
    region.placePlayer('b', region.position('a')!.x + 10, region.position('a')!.y);
    region.handle('a', { t: 'trade', action: 'request', name: 'Ilya' });
    expect(notices(a).at(-1)).toMatch(/Walk closer/);
  });
});

describe('Creator XP', () => {
  it('pays the wisher when others wear their wished gear, once in a while, and never for their own', async () => {
    const { store, ws } = await start();
    const mara = account(store, 'Mara', 'owner');
    const ilya = account(store, 'Ilya');
    const m = await joined(ws, mara.token);
    const i = await joined(ws, ilya.token);
    await wish(m, 'I wish for a blue hat');
    await m.waitFor((msg) => msg.t === 'god' && msg.say.includes('bag'));
    const hat = store.content[0]!.id;
    expect(ITEMS[hat]).toMatchObject({ slot: 'head' });
    const world = app!.world;
    const region = world.local(world.regionOf(mara.id)!.def.id)!;
    region.handle(mara.id, { t: 'equip', item: hat });
    expect(world.regionOf(mara.id)!.character(mara.id)!.creatorXp).toBe(0);

    region.updateCharacter(mara.id, (c) => c.equipment.head && delete c.equipment.head);
    region.updateCharacter(ilya.id, (c) => addItem(c, hat));
    region.handle(ilya.id, { t: 'equip', item: hat });
    region.handle(ilya.id, { t: 'equip', slot: 'head' });
    region.handle(ilya.id, { t: 'equip', item: hat });
    expect(region.character(mara.id)!.creatorXp).toBe(CREATOR_XP.equip);
    await i.waitFor((msg) => msg.t === 'notice' && msg.text.includes('put on'));
  });

  it('a wished ability arrives as a scroll; a friend who reads it earns the wisher Creator XP', async () => {
    const { store, ws } = await start();
    const mara = account(store, 'Mara', 'owner');
    const ilya = account(store, 'Ilya');
    const m = await joined(ws, mara.token);
    await joined(ws, ilya.token);
    const card = await wish(m, 'Please make me a lightning bolt spell');
    expect(card).toMatchObject({ tier: 'moderate', where: 'A scroll in your bag' });
    await m.waitFor((msg) => msg.t === 'god' && msg.say.includes('bag'));
    const id = store.content[0]!.id;
    expect(ABILITIES[id]).toMatchObject({ effect: 'bolt' });
    const region = app!.world.regionOf(mara.id)!;
    region.handle(mara.id, { t: 'trade', action: 'request', name: 'Ilya' });
    region.handle(ilya.id, { t: 'trade', action: 'accept' });
    region.handle(mara.id, { t: 'trade', action: 'offer', offer: { items: [{ item: id, qty: 1 }], gold: 0 } });
    region.handle(mara.id, { t: 'trade', action: 'confirm' });
    region.handle(ilya.id, { t: 'trade', action: 'confirm' });
    region.handle(ilya.id, { t: 'use', item: id });
    expect(region.character(ilya.id)!.abilities).toEqual([id]);
    expect(region.character(mara.id)!.creatorXp).toBe(CREATOR_XP.learn);
  });

  it('credits a wisher who is offline, and a Creator level brings Favor', () => {
    const store = Store.memory();
    const ilya = account(store, 'Ilya');
    store.savePosition(ilya.id, 1, 1, 'sanctum', newCharacter());
    const favor = store.accountById(ilya.id)!.character!.favor;
    expect(store.addCreatorXp(ilya.id, 12)).toBe(1);
    const c = store.accountById(ilya.id)!.character!;
    expect([c.creatorLevel, c.creatorXp, c.favor]).toEqual([2, 2, favor + CREATOR_LEVEL_FAVOR]);
  });
});

describe('people from the world editor', () => {
  it('talk, trade and teach a mastery from their own shop', () => {
    const def = regionDef('shore')!;
    const at = (() => {
      const map = new Region(def, undefined, () => 0, () => 0.5).map;
      const m = map.npcs.find((n) => n.id === 'marina')!;
      return [Math.floor(m.x) + 2, Math.floor(m.y)] as [number, number];
    })();
    const draft = EDIT_KINDS.person.make({ at }, { name: 'Hesper', look: 'shore-trader', greeting: 'Mind the forge.', wares: 'tools:smithing', buys: true, teaches: 'none', masters: 'smithing', day: 'tireless' });
    const region = new Region({ ...def, edits: [stampEdit(draft, { id: 'e1', by: 'Ego', made: 0 }, {})] }, undefined, () => MORNING, () => 0.5);
    // Tests fight beside the arrival square: no safe areas here (safe-areas.ts has its own tests).
    region.map.safe = [];
    const conn = fakeConn();
    const c = newCharacter();
    setGold(c, 500);
    region.join(info('a', 'Mara'), conn, { x: null, y: null }, c);
    besideNpc(region, 'a', 'e1:person');
    region.handle('a', { t: 'interact' });
    const said = of(conn, 'dialogue').at(-1)!;
    expect(said).toMatchObject({ npc: { name: 'Hesper' }, shop: true, wares: { buys: true, masters: ['smithing'] } });
    expect(said.text).toContain('Mind the forge.');
    const tool = said.wares!.sells[0]!.item;
    region.handle('a', { t: 'shop', action: 'buy', npc: 'e1:person', id: tool });
    expect(notices(conn).at(-1)).toMatch(/You bought/);
    region.handle('a', { t: 'shop', action: 'master', npc: 'e1:person', id: 'smithing' });
    expect(notices(conn).at(-1)).toMatch(/Hesper names you a master of Smithing/);
  });

  it('offer the quest the editor gave them, and the land keeps the weather it was given', () => {
    const def = regionDef('shore')!;
    const marina = new Region(def, undefined, () => 0, () => 0.5).map.npcs.find((n) => n.id === 'marina')!;
    const at = [Math.floor(marina.x) + 2, Math.floor(marina.y)] as [number, number];
    const person = EDIT_KINDS.person.make({ at }, { name: 'Hesper', look: 'shore-trader', greeting: 'Hello.', wares: 'none', buys: false, teaches: 'none', masters: 'none', day: 'keep' });
    const quest = EDIT_KINDS.quest.make({ at, target: 'e1:person' }, { title: 'Crabs Again', offer: 'The crabs are back.', thanks: 'Thank you.', goal: 'defeat', creature: 'thorn-wolf', item: 'tonic', count: 2, xp: 30, gold: 10 });
    const snow = EDIT_KINDS.land.make({ at }, { weather: 'snow', arrive: false });
    const edits = [person, quest, snow].map((d, i) => stampEdit(d, { id: `e${i + 1}`, by: 'Ego', made: 0 }, {}));
    const region = new Region({ ...def, edits }, undefined, () => MORNING, () => 0.5);
    // Tests fight beside the arrival square: no safe areas here (safe-areas.ts has its own tests).
    region.map.safe = [];
    expect(region.sky().weather).toBe('snow');
    const conn = fakeConn();
    region.join(info('a', 'Mara'), conn, { x: null, y: null }, newCharacter());
    besideNpc(region, 'a', 'e1:person');
    region.handle('a', { t: 'interact' });
    expect(of(conn, 'dialogue').at(-1)).toMatchObject({ offer: { quest: 'e2:quest', title: 'Crabs Again' } });
    expect(of(conn, 'dialogue').at(-1)!.offer?.words).toContain('The crabs are back.');
    region.handle('a', { t: 'accept', quest: 'e2:quest' });
    expect(region.character('a')!.quests.map((q) => q.id)).toContain('e2:quest');
  });
});
