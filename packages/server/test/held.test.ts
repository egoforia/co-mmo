import { describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { BUILDING_STYLES, FACINGS, HELD_FAMILIES, ISO_WAYS, ITEMS, familyArt, heldArts, addItem, buildingArtIds, equipmentBonus, heldBehind, heldItem, itemFromWish, newCharacter, offHandItem, regionDef, validateDefinition, walkArt, type PlayerInfo, type ServerMessage } from '@co-mmo/shared';
import type { ChatModel, ChatRequest } from '../src/ai/chat.ts';
import { ANCHORS } from '../src/assets/anchors.ts';
import { artRequest } from '../src/assets/wish-art.ts';
import { findPoint, mirroredHands, steadyHands, stripFrames } from '../src/assets/points.ts';
import { HandFinder, handAskAbove, type PointSource } from '../src/hand-finder.ts';
import { HandArchive } from '../src/hand-finder/recall.ts';
import type { Kept } from '../src/kept.ts';
import { pointSources } from '../src/hand-sources.ts';
import { Region, type Connection } from '../src/region.ts';
import { account, api, app, start } from './helpers.ts';

/** A vision model that answers points from a script and keeps what it was shown. */
function fakeEye(answers: string[]): ChatModel & { asked: ChatRequest[] } {
  return {
    provider: 'gemini',
    model: 'gemini-3.8-flash',
    asked: [],
    async complete(request) {
      this.asked.push(request);
      return { text: answers.shift() ?? '{"point": null}', inputTokens: 300, outputTokens: 10, usd: 0.001 };
    },
  };
}

const picture = (width: number, height: number) => sharp({ create: { width, height, channels: 4, background: { r: 40, g: 90, b: 160, alpha: 1 } } }).png().toBuffer();

describe('finding points', () => {
  it('turns the model\'s [y, x] out of 1000 into fractions of the picture, and ignores nonsense', async () => {
    const eye = fakeEye(['{"point": [750, 250]}', '{"point": null}', '{"point": [1200, 5]}']);
    const png = await picture(128, 192);
    expect(await findPoint(eye, png, 'the hand')).toEqual({ point: [0.25, 0.75], usd: 0.001 });
    expect(await findPoint(eye, png, 'the hand')).toEqual({ usd: 0.001 });
    expect(await findPoint(eye, png, 'the hand')).toEqual({ usd: 0.001 });
    expect(eye.asked[0]!.messages[0]!.images).toHaveLength(1);
  });

  it('cuts a walk strip into its frames', async () => {
    const frames = await stripFrames(await picture(1024, 192), 8);
    expect(frames).toHaveLength(8);
    expect((await sharp(frames[3]!).metadata()).width).toBe(128);
  });
});

describe('the hand finder', () => {
  it('finds a hand in every walk frame and an item\'s grip once, and looks again only at pictures painted again', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    let strip = await picture(256, 192);
    let sword = await picture(128, 128);
    // Hands come back as both hands; turned to the left, the right hand is the far one and the left the near one.
    const eye = fakeEye(['{"near": [100, 100], "far": [800, 600]}', '{"near": [100, 100], "far": null}', '{"point": [700, 300]}', '{"far": [810, 610]}', '{"far": [820, 620]}']);
    let walkFile = 'wished-art/walks/player-mara-walk-front-left.png';
    const spent: number[] = [];
    const sources = (): PointSource[] => [
      { id: 'player-mara-walk-front-left', kind: 'hands', file: walkFile, frames: 2, facing: 'front-left', read: async () => strip },
      { id: 'item-wooden-sword', kind: 'grip', file: 'art/item-wooden-sword.png', frames: 1, read: async () => sword },
    ];
    let model: ChatModel | undefined;
    const finder = new HandFinder({ artDir, model: () => model, sources: async () => sources(), paused: () => false, spend: (usd) => spent.push(usd) });

    // No model that can see: nothing is asked or guessed.
    await finder.start();
    expect(await finder.manifest()).toEqual({});

    model = eye;
    await finder.start();
    expect(await finder.manifest()).toEqual({
      'player-mara-walk-front-left': { hands: [[0.6, 0.8], null], leftHands: [[0.1, 0.1], [0.1, 0.1]] },
      'item-wooden-sword': { grip: [0.3, 0.7] },
    });
    expect(eye.asked[2]!.messages[0]!.content).toMatch(/handle/);
    // Both hands are asked for by where they are in the picture, and the right hand is picked from them, so it never jumps to the other hand.
    expect(eye.asked[0]!.messages[0]!.content).toMatch(/"near" is the hand/);
    expect(eye.asked[0]!.system).toMatch(/"far"/);
    expect(spent).toHaveLength(3);
    expect(JSON.parse(await readFile(join(artDir, 'points.json'), 'utf8'))['item-wooden-sword'].from).toMatch(/^art\/item-wooden-sword\.png#[0-9a-f]{12}#v4$/);

    // Nothing new: nothing asked. The same pixels under a new file name (a version put back): nothing asked either.
    await finder.start();
    expect(eye.asked).toHaveLength(3);
    walkFile = `${walkFile}?v=2`;
    await finder.start();
    expect(eye.asked).toHaveLength(3);
    // The walk painted again: its frames are looked at again.
    strip = await picture(256, 190);
    await finder.start();
    expect(eye.asked).toHaveLength(5);
    expect((await finder.manifest())['player-mara-walk-front-left']).toEqual({ hands: [[0.61, 0.81], [0.62, 0.82]], leftHands: [null, null] });
    // A new picture under the same file name (shipped art updated with the game) is looked at again too.
    sword = await picture(64, 128);
    await finder.start();
    expect(eye.asked).toHaveLength(6);

    // Kept on disk for the next start.
    const again = new HandFinder({ artDir, model: () => undefined, sources: async () => [], paused: () => false, spend: () => {} });
    expect(Object.keys(await again.manifest())).toEqual(['player-mara-walk-front-left', 'item-wooden-sword']);
  });

  it('tells how far a run has got, and why it is not running', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    // Three different pictures: the same picture under three names would be looked at once.
    const pngs = await Promise.all([128, 120, 112].map((w) => picture(w, 128)));
    let model: ChatModel | undefined;
    let paused = false;
    const sources = ['a', 'b', 'c'].map((id, i): PointSource => ({ id: `item-${id}`, kind: 'grip', file: `art/${id}.png`, frames: 1, read: async () => pngs[i] }));
    const finder = new HandFinder({ artDir, model: () => model, sources: async () => sources, paused: () => paused, spend: () => {} });

    // No judge: everything waits, and the Owner is told why.
    await finder.start();
    expect(await finder.status()).toMatchObject({ running: false, waiting: 3, blocked: expect.stringMatching(/judge/) });
    model = fakeEye([]);
    paused = true;
    expect((await finder.status()).blocked).toMatch(/paused/);

    // A run counts up as it goes, picture by picture.
    paused = false;
    const seen: { done: number; total: number; looking?: string }[] = [];
    const answers = ['{"point": [500, 500]}', '{"point": null}', '{"point": [200, 200]}'];
    model = { provider: 'gemini', model: 'gemini-3.8-flash', async complete() {
      const { done, total, looking } = await finder.status();
      seen.push({ done, total, looking });
      return { text: answers.shift()!, inputTokens: 1, outputTokens: 1, usd: 0 };
    } };
    await finder.start();
    expect(seen).toEqual([{ done: 0, total: 3, looking: 'item-a' }, { done: 1, total: 3, looking: 'item-b' }, { done: 2, total: 3, looking: 'item-c' }]);
    // Idle after: nothing waiting, and two of the three had a grip found.
    const after = await finder.status();
    expect(after).toMatchObject({ running: false, done: 0, total: 0, waiting: 0, last: { looked: 3, found: 2 } });
    expect(after.looking).toBeUndefined();
    expect(after.blocked).toBeUndefined();
  });

  it('keeps each frame\'s hands as answered, since turned halfway the hands cross as the walker steps', () => {
    const r = (x: number) => [x, 0.5] as [number, number];
    expect(steadyHands([{ right: r(0.3), left: r(0.7) }, { right: r(0.7), left: r(0.3) }, {}])).toEqual({ right: [r(0.3), r(0.7), null], left: [r(0.7), r(0.3), null] });
  });

  it('asks the Owner\'s own question, and looks again at one frame or a whole walk when asked', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    const eye = fakeEye(['{"near": [500, 300], "far": [500, 700]}', '{"near": [500, 310], "far": [500, 690]}', '{"near": [520, 320], "far": [520, 680]}']);
    const strip = await picture(256, 192);
    const finder = new HandFinder({ artDir, model: () => eye, paused: () => false, spend: () => {}, sources: async () => [{ id: 'player-mara-walk-front-right', kind: 'hands', file: 'w.png', frames: 2, facing: 'front-right', read: async () => strip }] });
    await finder.start();
    expect((await finder.manifest())['player-mara-walk-front-right']).toEqual({ hands: [[0.3, 0.5], [0.31, 0.5]], leftHands: [[0.7, 0.5], [0.69, 0.5]] });
    expect((await finder.questions()).find((q) => q.facing === 'front-right')).toMatchObject({ own: false, system: expect.stringContaining('"near"') });

    await finder.setQuestion('front-right', 'Find the hands, follow the arms.');
    expect((await finder.questions()).find((q) => q.facing === 'front-right')).toMatchObject({ own: true, prompt: 'Find the hands, follow the arms.' });
    // Saving words looks at nothing; asking again for frame 2 looks at that frame only, with the new words.
    expect(eye.asked).toHaveLength(2);
    expect(await finder.findAgain(['player-mara-walk-front-right'], 1)).toBe(1);
    expect(eye.asked).toHaveLength(3);
    expect(eye.asked[2]!.messages[0]!.content).toBe('Find the hands, follow the arms.');
    expect((await finder.manifest())['player-mara-walk-front-right']).toEqual({ hands: [[0.3, 0.5], [0.32, 0.52]], leftHands: [[0.7, 0.5], [0.68, 0.52]] });
    await finder.setQuestion('front-right', '');
    expect((await finder.questions()).find((q) => q.facing === 'front-right')!.own).toBe(false);
  });

  it('asks about a look\'s own picture, which faces us, by the picture\'s left and right', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    const eye = fakeEye(['{"left": [500, 300], "right": [500, 700]}']);
    const still = await picture(128, 192);
    const finder = new HandFinder({ artDir, model: () => eye, paused: () => false, spend: () => {}, sources: async () => [{ id: 'player-mara', kind: 'hands', file: 'm.png', frames: 1, read: async () => still }] });
    await finder.start();
    expect(eye.asked[0]!.system).toContain('"left"');
    // Facing us, the character's right hand is on the picture's left.
    expect((await finder.manifest())['player-mara']).toEqual({ hands: [[0.3, 0.5]], leftHands: [[0.7, 0.5]] });
    expect((await finder.questions()).map((q) => q.facing)).toEqual(['look', ...FACINGS]);
  });

  it('keeps the Owner\'s words for the isometric ways and a look\'s picture, and drops points and questions for retired ways', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    // Saved before the top-down ways were retired: a look's picture was asked the question for facing front.
    await writeFile(join(artDir, 'hand-questions.json'), JSON.stringify({ front: 'Facing us: find both hands.', left: 'Side-on: near and far.', 'back-left': 'Turned away to the left.' }));
    await writeFile(join(artDir, 'points.json'), JSON.stringify({ 'player-mara-walk-front': { from: 'a', hands: [[0.5, 0.5]] }, 'player-mara-walk-front-left': { from: 'b', hands: [[0.4, 0.5]] }, 'item-wooden-sword': { from: 'c', grip: [0.3, 0.7] } }));
    const finder = new HandFinder({ artDir, model: () => undefined, paused: () => false, spend: () => {}, sources: async () => [] });
    expect(await finder.manifest()).toEqual({ 'player-mara-walk-front-left': { hands: [[0.4, 0.5]] }, 'item-wooden-sword': { grip: [0.3, 0.7] } });
    const questions = await finder.questions();
    expect(questions.map((q) => q.facing)).toEqual(['look', ...FACINGS]);
    expect(questions.find((q) => q.facing === 'look')).toMatchObject({ own: true, prompt: 'Facing us: find both hands.' });
    expect(questions.find((q) => q.facing === 'back-left')).toMatchObject({ own: true, prompt: 'Turned away to the left.' });
    expect(questions.find((q) => q.facing === 'front-left')!.own).toBe(false);
    // Saving any question writes only the questions still asked.
    await finder.setQuestion('front-right', 'Turned towards us, to the right.');
    expect(JSON.parse(await readFile(join(artDir, 'hand-questions.json'), 'utf8'))).toEqual({ look: 'Facing us: find both hands.', 'back-left': 'Turned away to the left.', 'front-right': 'Turned towards us, to the right.' });
  });

  it('mirrors one walk\'s hands onto the walk facing the other way, for free', async () => {
    expect(mirroredHands([[0.3, 0.5], null], 4)).toEqual([[0.7, 0.5], [0.7, 0.5], null, null]);
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    const eye = fakeEye(['{"near": [500, 600], "far": [500, 300]}', '{"near": [510, 610], "far": [510, 310]}']);
    const strip = await picture(256, 192);
    const walk = (d: 'front-right' | 'front-left') => ({ id: `player-mara-walk-${d}`, kind: 'hands' as const, file: `${d}.png`, frames: 2, facing: d, read: async () => strip });
    const finder = new HandFinder({ artDir, model: () => eye, paused: () => false, spend: () => {}, sources: async () => [walk('front-right')] });
    await finder.start();
    expect((await finder.manifest())['player-mara-walk-front-right']).toEqual({ hands: [[0.6, 0.5], [0.61, 0.51]], leftHands: [[0.3, 0.5], [0.31, 0.51]] });

    const both = new HandFinder({ artDir, model: () => eye, paused: () => false, spend: () => {}, sources: async () => [walk('front-right'), walk('front-left')] });
    await both.mirror('player-mara-walk-front-right', 'player-mara-walk-front-left');
    // Each hand stays the same hand, across the picture.
    expect((await both.manifest())['player-mara-walk-front-left']).toEqual({ hands: [[0.4, 0.5], [0.39, 0.51]], leftHands: [[0.7, 0.5], [0.69, 0.51]] });
    expect(await both.mirrored()).toEqual({ 'player-mara-walk-front-left': 'player-mara-walk-front-right' });
    // Nothing asked, and the mirrored walk is not looked at again on the next run.
    await both.start();
    expect(eye.asked).toHaveLength(2);
    await expect(both.mirror('player-mara-walk-front-left-x', 'player-mara-walk-front-right')).rejects.toThrow(/nothing to mirror/);
  });

  it('finds the hands in a standing picture of an isometric way, where the far hand is the one on the side it turns to', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    const eye = fakeEye(['{"near": [500, 600], "far": [500, 300]}']);
    const still = await picture(128, 192);
    const shipped = {
      // A walk facing a retired way is not shown any more, so it is not looked at.
      'player-mara-walk-front': { file: 'art/walk.png', kind: 'walk' as const, width: 256, height: 192, frames: 2 },
      // Runs and attacks are painted as walks, and are asked about the way they face.
      'player-mara-run-back-right': { file: 'art/run.png', kind: 'walk' as const, width: 256, height: 192, frames: 2 },
      'player-mara-attack-front-left': { file: 'art/attack.png', kind: 'walk' as const, width: 256, height: 192, frames: 2 },
    };
    const painted = {
      'player-mara-stand-front-left': { file: 'wished-art/walks/views/player-mara-front-left.png?v=1', kind: 'stand' as const, width: 128, height: 192 },
      // Top-down standing pictures are not shown any more either.
      'player-mara-stand-left': { file: 'wished-art/walks/views/player-mara-left.png?v=1', kind: 'stand' as const, width: 128, height: 192 },
    };
    const store = { content: [] } as unknown as Parameters<typeof pointSources>[0];
    const sources = pointSources(store, shipped, painted, async () => still);
    expect(sources.filter((x) => x.kind === 'hands').map((x) => [x.id, x.facing, x.frames])).toEqual([['player-mara-run-back-right', 'back-right', 2], ['player-mara-attack-front-left', 'front-left', 2], ['player-mara-stand-front-left', 'front-left', 1]]);
    const finder = new HandFinder({ artDir, model: () => eye, paused: () => false, spend: () => {}, sources: async () => sources.filter((x) => x.id === 'player-mara-stand-front-left') });
    await finder.start();
    expect(eye.asked[0]!.messages[0]!.content).toContain('turned halfway');
    expect(eye.asked[0]!.system).toContain('"near"');
    // Turned to the left, the right hand (weapons) is the far one, drawn behind the body.
    expect((await finder.manifest())['player-mara-stand-front-left']).toEqual({ hands: [[0.3, 0.5]], leftHands: [[0.6, 0.5]] });
    expect(heldBehind('front-left', 'right')).toBe(true);
    expect(heldBehind('front-left', 'left')).toBe(false);
    expect(heldBehind('back-right', 'right')).toBe(false);
    expect(heldBehind('back-right', 'left')).toBe(true);
    expect(heldBehind('back-left', 'left')).toBe(false);
  });

  it("finds the grip on each family's own picture once it ships, and shows it until a weapon's own is painted", () => {
    const shipped = { 'held-bow': { file: 'art/held-bow.png', kind: 'item' as const, width: 128, height: 128 } };
    const store = { content: [] } as unknown as Parameters<typeof pointSources>[0];
    const grips = pointSources(store, shipped, {}, async () => Buffer.alloc(0)).filter((x) => x.kind === 'grip').map((x) => x.id);
    expect(grips).toContain('held-bow');
    expect(grips).not.toContain('held-staff');
    // A wished bow's own picture first, then the family's; a charm has no family.
    const bow = itemFromWish('w1', { kind: 'item', name: 'Gull Bow', description: 'A bow of gull bone.', itemKind: 'weapon', look: { hook: 'a bone bow', body: 'bow', color: '#fff', mood: 'keen' } });
    ITEMS['wished-test-bow'] = bow;
    try {
      expect(heldArts('wished-test-bow')).toEqual(['wished-w1', 'held-bow']);
    } finally {
      delete ITEMS['wished-test-bow'];
    }
    expect(heldArts('scarab-charm')).toEqual(['item-scarab-charm']);
    expect(HELD_FAMILIES).toHaveLength(18);

    // Craft tools are holdable and have grips found once painted or shipped
    const painted = { 'item-tool-woodcarving': { file: 'wished-art/redone/item-tool-woodcarving.png', kind: 'item' as const, width: 128, height: 128 } };
    const toolGrips = pointSources(store, {}, painted, async () => Buffer.alloc(0)).filter((x) => x.kind === 'grip').map((x) => x.id);
    expect(toolGrips).toContain('item-tool-woodcarving');
    // Multiple tiers of a craft tool share art and should not duplicate sources
    expect(toolGrips.filter((id) => id === 'item-tool-woodcarving')).toHaveLength(1);
  });

  it('sends a wished weapon\'s family picture first when it is painted', () => {
    const look = { hook: 'a bone bow', body: 'bow', color: '#fff', mood: 'keen' };
    expect(artRequest({ kind: 'item', name: 'Gull Bow', description: 'A bow of gull bone.', itemKind: 'weapon', look }, 'sanctum').references).toEqual(['held-bow', 'item-tonic']);
    expect(artRequest({ kind: 'item', name: 'Oak Buckler', description: 'Small and round.', itemKind: 'offhand', look }, 'sanctum').references).toEqual(['held-shield', 'item-tonic']);
    expect(artRequest({ kind: 'item', name: 'Lucky Bead', description: 'A bead.', itemKind: 'charm', look }, 'sanctum').references).toEqual(['item-tonic', 'item-goat-horn']);
    // Every family's picture is an anchor, so it is painted like one.
    for (const family of HELD_FAMILIES) expect(ANCHORS.some((a) => a.id === familyArt(family)), family).toBe(true);
  });

  it('stops while today\'s spending is paused', async () => {
    const eye = fakeEye([]);
    const finder = new HandFinder({
      artDir: await mkdtemp(join(tmpdir(), 'co-mmo-points-')),
      model: () => eye,
      sources: async () => [{ id: 'item-x', kind: 'grip', file: 'x.png', frames: 1, read: async () => picture(64, 64) }],
      paused: () => true,
      spend: () => {},
    });
    await finder.start();
    expect(eye.asked).toHaveLength(0);
  });
});

describe('held items', () => {
  it('shows others the weapon a player wears, else their charm', () => {
    const c = newCharacter();
    expect(heldItem(c)).toBeUndefined();
    c.equipment.charm = 'scarab-charm';
    expect(heldItem(c)).toBe('scarab-charm');
    c.equipment.weapon = 'wooden-sword';
    expect(heldItem(c)).toBe('wooden-sword');

    const region = new Region(regionDef('sanctum')!, undefined, () => 1_000_000, () => 0.5);
    const conns: Record<string, ServerMessage[]> = { a: [], b: [] };
    const conn = (id: string): Connection => ({ send: (m) => conns[id]!.push(m), close() {} });
    const info = (id: string): PlayerInfo => ({ id, name: id, color: 0xffffff, role: 'player' });
    const mara = newCharacter();
    addItem(mara, 'wooden-sword');
    region.join(info('a'), conn('a'), { x: null, y: null }, mara);
    region.join(info('b'), conn('b'), { x: null, y: null }, newCharacter());
    region.placePlayer('a', 10, 10);
    region.placePlayer('b', 11, 10);
    region.handle('a', { t: 'equip', item: 'wooden-sword' });
    region.tick();
    const seen = conns.b!.filter((m) => m.t === 'snapshot').at(-1) as Extract<ServerMessage, { t: 'snapshot' }>;
    expect(seen.players.find((p) => p.id === 'a')).toMatchObject({ held: 'wooden-sword' });
    expect(seen.players.find((p) => p.id === 'a')!.offHeld).toBeUndefined();
  });

  it('draws each hand\'s item behind the body only when that hand is on the far side', () => {
    expect(FACINGS.map((f) => heldBehind(f, 'right'))).toEqual([true, false, true, false]);
    expect(FACINGS.map((f) => heldBehind(f, 'left'))).toEqual([false, true, false, true]);
  });

  it('wears a wished shield in the off hand, shown in the left hand beside the weapon', () => {
    const def = validateDefinition({ kind: 'item', name: 'Oak Buckler', description: 'A round oak shield.', itemKind: 'offhand', rarity: 'uncommon' });
    expect(def).toMatchObject({ itemKind: 'offhand' });
    ITEMS['w-buckler'] = itemFromWish('w-buckler', def as Parameters<typeof itemFromWish>[1]);
    try {
      expect(ITEMS['w-buckler']).toMatchObject({ slot: 'offhand', bonus: equipmentBonus('offhand', 'uncommon') });
      expect(equipmentBonus('offhand', 'uncommon').armor).toBeGreaterThan(0);

      const region = new Region(regionDef('sanctum')!, undefined, () => 1_000_000, () => 0.5);
      const seen: ServerMessage[] = [];
      const info = (id: string): PlayerInfo => ({ id, name: id, color: 0xffffff, role: 'player' });
      const mara = newCharacter();
      addItem(mara, 'wooden-sword');
      addItem(mara, 'w-buckler');
      region.join(info('a'), { send() {}, close() {} }, { x: null, y: null }, mara);
      region.join(info('b'), { send: (m) => seen.push(m), close() {} }, { x: null, y: null }, newCharacter());
      region.placePlayer('a', 10, 10);
      region.placePlayer('b', 11, 10);
      region.handle('a', { t: 'equip', item: 'wooden-sword' });
      region.handle('a', { t: 'equip', item: 'w-buckler' });
      region.tick();
      const last = seen.filter((m) => m.t === 'snapshot').at(-1) as Extract<ServerMessage, { t: 'snapshot' }>;
      expect(last.players.find((p) => p.id === 'a')).toMatchObject({ held: 'wooden-sword', offHeld: 'w-buckler' });
      expect(offHandItem({ equipment: { offhand: 'w-buckler' } })).toBe('w-buckler');
    } finally {
      delete ITEMS['w-buckler'];
    }
  });
});

describe('hands found once are never paid for twice', () => {
  const strip = (shade: number) => sharp({ create: { width: 256, height: 192, channels: 4, background: { r: shade, g: 90, b: 160, alpha: 1 } } }).png().toBuffer();

  it('brings hands back with an earlier picture, and when two ways swap pictures', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    const [a, b, c] = await Promise.all([strip(10), strip(20), strip(30)]);
    const files: Record<string, { file: string; png: Buffer }> = { left: { file: 'l.png', png: a }, right: { file: 'r.png', png: b } };
    const sources = (): PointSource[] =>
      (['left', 'right'] as const).map((way) => ({ id: `player-mara-walk-back-${way}`, kind: 'hands', file: files[way]!.file, frames: 2, facing: `back-${way}`, read: async () => files[way]!.png }));
    const eye = fakeEye(['{"near": [100, 100]}', '{"near": [110, 110]}', '{"near": [200, 200]}', '{"near": [210, 210]}', '{"near": [300, 300]}', '{"near": [310, 310]}']);
    const finder = new HandFinder({ artDir, model: () => eye, sources: async () => sources(), paused: () => false, spend: () => {} });
    await finder.start();
    expect(eye.asked).toHaveLength(4);
    const first = await finder.manifest();

    // Left is painted again (looked at), then its earlier picture is put back under a new name: its hands come back free.
    files.left = { file: 'l.png?v=2', png: c };
    await finder.start();
    expect(eye.asked).toHaveLength(6);
    files.left = { file: 'l.png?v=3', png: a };
    await finder.start();
    expect(eye.asked).toHaveLength(6);
    expect((await finder.manifest())['player-mara-walk-back-left']).toEqual(first['player-mara-walk-back-left']);

    // The two ways swap pictures: each takes the hands found in its new picture, free.
    files.left = { file: 'l.png?v=4', png: b };
    files.right = { file: 'r.png?v=2', png: a };
    await finder.start();
    expect(eye.asked).toHaveLength(6);
    const swapped = await finder.manifest();
    expect(swapped['player-mara-walk-back-left']).toEqual(first['player-mara-walk-back-right']);
    expect(swapped['player-mara-walk-back-right']).toEqual(first['player-mara-walk-back-left']);

    // Kept for the next start too.
    const again = new HandFinder({ artDir, model: () => eye, sources: async () => sources(), paused: () => false, spend: () => {} });
    files.left = { file: 'l.png?v=5', png: c };
    await again.start();
    expect(eye.asked).toHaveLength(6);
  });

  it('waits for the Owner\'s go before a big search, and says how many looks it takes', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    const pngs = await Promise.all([1, 2, 3].map((n) => strip(n * 40)));
    const sources = pngs.map((png, i): PointSource => ({ id: `player-mara-walk-${['front-left', 'front-right', 'back-left'][i]}`, kind: 'hands', file: `w${i}.png`, frames: 2, facing: 'front-left', read: async () => png }));
    const eye = fakeEye([]);
    const finder = new HandFinder({ artDir, model: () => eye, sources: async () => sources, paused: () => false, spend: () => {}, askAbove: 4 });
    await finder.start();
    expect(eye.asked).toHaveLength(0);
    expect(await finder.status()).toMatchObject({ waiting: 3, ask: { pictures: 3, looks: 6 }, blocked: expect.stringMatching(/about 6 paid looks.*your go/) });
    // A go for a number the Owner was not shown is refused; the number shown runs the search.
    expect(await finder.allow(4)).toBe(false);
    expect(eye.asked).toHaveLength(0);
    expect(await finder.allow(6)).toBe(true);
    await finder.job;
    expect(eye.asked).toHaveLength(6);
    expect((await finder.status()).ask).toBeUndefined();

    // A small search runs on its own; the go was for that search only.
    const small = new HandFinder({ artDir: await mkdtemp(join(tmpdir(), 'co-mmo-points-')), model: () => eye, sources: async () => sources.slice(0, 2), paused: () => false, spend: () => {}, askAbove: 4 });
    await small.start();
    expect(eye.asked).toHaveLength(10);
  });

  it('looks once at a picture waiting under two names, and counts it once', async () => {
    const artDir = await mkdtemp(join(tmpdir(), 'co-mmo-points-'));
    const png = await strip(70);
    const sources = (['back-left', 'back-right'] as const).map((way): PointSource => ({ id: `player-mara-walk-${way}`, kind: 'hands', file: `${way}.png`, frames: 2, facing: way, read: async () => png }));
    const eye = fakeEye(['{"near": [100, 100]}', '{"near": [110, 110]}']);
    const finder = new HandFinder({ artDir, model: () => eye, sources: async () => sources, paused: () => false, spend: () => {}, askAbove: 2 });
    expect((await finder.status()).ask).toBeUndefined();
    await finder.start();
    expect(eye.asked).toHaveLength(2);
    const found = await finder.manifest();
    expect(found['player-mara-walk-back-right']).toEqual(found['player-mara-walk-back-left']);
  });

  it('keeps a replaced picture\'s hands through a read that overlaps, and a write that fails', async () => {
    const kept = new Map<string, unknown>();
    let failWrites = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    const store = {
      async get<T>(kind: string, key: string) {
        if (key === 'archive') await gate;
        return kept.get(`${kind}/${key}`) as T | undefined;
      },
      async put(kind: string, key: string, value: unknown) {
        if (key === 'archive' && failWrites-- > 0) throw new Error('disk full');
        kept.set(`${kind}/${key}`, structuredClone(value));
      },
    } as unknown as Kept;
    const archive = new HandArchive(store, await mkdtemp(join(tmpdir(), 'co-mmo-points-')));
    const old = { from: 'a.png#abc#v4', hands: [[0.1, 0.1]] as [number, number][] };
    // Two reads at once share one, so what is remembered meanwhile is not dropped.
    const first = archive.recall({}, 'x', 'hands', 1, 'b.png#zzz#v4');
    const remembering = archive.remember('x', old);
    release();
    await Promise.all([first, remembering]);
    failWrites = 1;
    await expect(archive.save()).rejects.toThrow('disk full');
    // The failed write is tried again with the next save.
    await archive.save();
    expect(Object.keys((kept.get('art-hands/archive') as object) ?? {})).toEqual(['abc#v4#f1#x']);
  });

  it('never takes an archive it could not read for an empty one', async () => {
    const kept = new Map<string, unknown>([['art-hands/archive', { 'old#v4#f1#y': { hands: [[0.5, 0.5]], at: 1 } }]]);
    let down = true;
    const store = {
      async get<T>(kind: string, key: string) {
        if (down) throw new Error('database away');
        return kept.get(`${kind}/${key}`) as T | undefined;
      },
      async put(kind: string, key: string, value: unknown) {
        kept.set(`${kind}/${key}`, structuredClone(value));
      },
    } as unknown as Kept;
    const archive = new HandArchive(store, await mkdtemp(join(tmpdir(), 'co-mmo-points-')));
    await expect(archive.remember('x', { from: 'a.png#abc#v4', hands: [[0.1, 0.1]] })).rejects.toThrow(/could not be read/);
    down = false;
    await archive.remember('x', { from: 'a.png#abc#v4', hands: [[0.1, 0.1]] });
    await archive.save();
    expect(Object.keys(kept.get('art-hands/archive') as object).sort()).toEqual(['abc#v4#f1#x', 'old#v4#f1#y']);
  });

  it('gives a picture back its own corrections before another picture\'s points for the same bytes', async () => {
    const archive = new HandArchive(undefined, await mkdtemp(join(tmpdir(), 'co-mmo-points-')));
    const mine = { from: 'a.png#abc#v4', hands: [[0.1, 0.1]] as [number, number][] };
    await archive.remember('a', mine);
    const other = { b: { from: 'b.png#abc#v4', hands: [[0.9, 0.9]] as [number, number][] } };
    expect((await archive.recall(other, 'a', 'hands', 1, 'a.png?v=2#abc#v4'))?.hands).toEqual([[0.1, 0.1]]);
    // A picture with no corrections of its own takes the live ones for those bytes.
    expect((await archive.recall(other, 'c', 'hands', 1, 'c.png#abc#v4'))?.hands).toEqual([[0.9, 0.9]]);
  });

  it('reads the limit from .env: a number of looks, or off', () => {
    expect(handAskAbove(undefined)).toBe(48);
    expect(handAskAbove('120')).toBe(120);
    expect(handAskAbove('0')).toBe(0);
    expect(handAskAbove('off')).toBeUndefined();
    expect(handAskAbove('lots')).toBe(48);
  });
});

describe('the art points the game serves', () => {
  it('finds hands in shipped walks and the walking looks, and grips of weapons and charms', async () => {
    const root = await mkdtemp(join(tmpdir(), 'co-mmo-public-'));
    await mkdir(join(root, 'art'));
    const entry = (id: string, kind = 'prop', frames?: number) => [id, { file: `art/${id}.png`, kind, width: 256, height: 192, ...(frames ? { frames } : {}) }];
    const manifest = Object.fromEntries([
      ...Object.values(BUILDING_STYLES).flatMap(buildingArtIds).map((id) => entry(id)),
      ...['zephyr-falcon', 'bramble-ursine'].flatMap((look) => ISO_WAYS.map((d) => entry(walkArt(look, d), 'walk', 2))),
      entry('zephyr-falcon', 'player'),
      entry('item-wooden-sword', 'item'),
    ]);
    await writeFile(join(root, 'art/manifest.json'), JSON.stringify(manifest));
    for (const id of [walkArt('zephyr-falcon', 'front-right'), 'zephyr-falcon', 'item-wooden-sword']) await writeFile(join(root, `art/${id}.png`), await picture(256, 192));
    const eye = fakeEye(Array(20).fill('{"point": [500, 500], "left": [500, 500], "right": [500, 500], "near": [500, 500], "far": [500, 500]}'));
    const { base, store } = await start({ shippedArt: join(root, 'art/manifest.json'), judge: () => eye, sound: { start: false } });
    await app!.hands.start();
    await app!.hands.job;
    const owner = account(store, 'Ego', 'owner');
    const { body } = await api(base, '/api/art-points', owner.token);
    expect(body[walkArt('zephyr-falcon', 'front-right')]).toEqual({ hands: [[0.5, 0.5], [0.5, 0.5]], leftHands: [[0.5, 0.5], [0.5, 0.5]] });
    expect(body['zephyr-falcon']).toEqual({ hands: [[0.5, 0.5]], leftHands: [[0.5, 0.5]] });
    expect(body['item-wooden-sword']).toEqual({ grip: [0.5, 0.5] });
    // God's View shows the questions and looks again at a walk when asked.
    expect((await api(base, '/api/admin/art/hands', owner.token)).body.questions.map((q: { facing: string }) => q.facing)).toEqual(['look', ...FACINGS]);
    // The Art tab's "Finding hands" line: nothing waiting once every painted picture was looked at.
    expect((await api(base, '/api/admin/art/hands/status', owner.token)).body).toMatchObject({ running: false, waiting: 0, last: { looked: 3, found: 3 } });
    const again = await api(base, '/api/admin/art/hands/find', owner.token, 'POST', { ids: [walkArt('zephyr-falcon', 'front-right')], frame: 0 });
    expect(again.body).toMatchObject({ ok: true, looked: 1 });
    // A walk can take the hands of the walk turned to the other side, mirrored, but only that one:
    // front-right with front-left, never with back-right, nor with a retired way.
    expect((await api(base, '/api/admin/art/hands/mirror', owner.token, 'POST', { from: walkArt('zephyr-falcon', 'front-right'), to: walkArt('zephyr-falcon', 'back-right') })).status).toBe(400);
    expect((await api(base, '/api/admin/art/hands/mirror', owner.token, 'POST', { from: walkArt('zephyr-falcon', 'front-right'), to: 'zephyr-falcon-walk-left' })).status).toBe(400);
    expect((await api(base, '/api/admin/art/hands/mirror', owner.token, 'POST', { from: walkArt('zephyr-falcon', 'front-right'), to: walkArt('zephyr-falcon', 'front-left') })).status).toBe(409);
    // Pictures whose files are missing are left for later.
    expect(body[walkArt('bramble-ursine', 'back-left')]).toBeUndefined();

    // Manual frame-by-frame hand & grip placement and single-frame mirroring in the AI Art Studio:
    const setRes = await api(base, '/api/admin/art/hands/set', owner.token, 'POST', {
      id: walkArt('zephyr-falcon', 'front-right'),
      frame: 1,
      right: [0.25, 0.65],
      left: [0.75, 0.55],
    });
    expect(setRes.status).toBe(200);
    expect(setRes.body.points).toEqual({
      hands: [[0.5, 0.5], [0.25, 0.65]],
      leftHands: [[0.5, 0.5], [0.75, 0.55]],
    });

    const gripRes = await api(base, '/api/admin/art/hands/set', owner.token, 'POST', {
      id: 'item-wooden-sword',
      grip: [0.2, 0.85],
    });
    expect(gripRes.status).toBe(200);
    expect(gripRes.body.points).toEqual({ grip: [0.2, 0.85] });

    // Single-frame mirror from front-right frame 1 to front-left frame 1 (mirrors X while keeping each hand on its own side):
    await writeFile(join(root, `art/${walkArt('zephyr-falcon', 'front-left')}.png`), await picture(256, 192));
    const mirrorFrameRes = await api(base, '/api/admin/art/hands/mirror', owner.token, 'POST', {
      from: walkArt('zephyr-falcon', 'front-right'),
      to: walkArt('zephyr-falcon', 'front-left'),
      frame: 1,
      side: 'both',
    });
    expect(mirrorFrameRes.status).toBe(200);
    const pointsAfterMirror = (await api(base, '/api/art-points', owner.token)).body;
    expect(pointsAfterMirror[walkArt('zephyr-falcon', 'front-left')]).toEqual({
      hands: [null, [0.75, 0.65]],
      leftHands: [null, [0.25, 0.55]],
    });

    // AI Art Studio Up Next Queue endpoints:
    const qAdd = await api(base, '/api/admin/art/queue', owner.token, 'POST', {
      action: 'add',
      items: [
        { kind: 'paint', targetId: 'status-burning', label: 'Paint Burning Icon', category: 'HUD & Skill FX', estimateUsd: 0.04 },
        { kind: 'paint', targetId: 'fx-slash', label: 'Paint Slash Arc', category: 'HUD & Skill FX', estimateUsd: 0.04 },
      ],
    });
    expect(qAdd.status).toBe(200);
    expect(qAdd.body.items).toHaveLength(2);
    const firstId = qAdd.body.items[0].id;
    const qReorder = await api(base, '/api/admin/art/queue', owner.token, 'POST', {
      action: 'reorder',
      id: firstId,
      toIndex: 1,
    });
    expect(qReorder.body.items[1].id).toBe(firstId);

    // AI Art Director endpoints (Style Bible overview & Prompt Harmonizer):
    const dirOverview = await api(base, '/api/admin/art/director', owner.token);
    expect(dirOverview.status).toBe(200);
    expect(dirOverview.body.biomes.frostpeak.name).toBe('Frostpeak');
    expect(dirOverview.body.fashionStyles.windfelt.name).toBe('Windfelt');
    const harmonized = await api(base, '/api/admin/art/director', owner.token, 'POST', {
      action: 'harmonize',
      asset: 'status-burning',
      biome: 'frostpeak',
      fashionStyle: 'windfelt',
      note: 'brighter ember rim',
    });
    expect(harmonized.status).toBe(200);
    expect(harmonized.body.checklist).toEqual({ facets: true, palette: true, isometric: true, scale: true, negatives: true });
    expect(harmonized.body.harmonizedPrompt).toContain('Frostpeak');

    // Partial PUT /api/admin/ai updates (decoupled God's View vs AI Art Studio):
    const putGod = await api(base, '/api/admin/ai', owner.token, 'PUT', {
      god: { provider: 'offline', model: 'offline' },
    });
    expect(putGod.status).toBe(200);
    const putMedia = await api(base, '/api/admin/ai', owner.token, 'PUT', {
      video: { provider: 'replicate', model: 'alibaba/wan-3', dailyClips: 12 },
    });
    expect(putMedia.status).toBe(200);
    const aiAfter = (await api(base, '/api/admin/ai', owner.token)).body.ai;
    expect(aiAfter.god.provider).toBe('offline');
    expect(aiAfter.video).toMatchObject({ provider: 'replicate', model: 'alibaba/wan-3', dailyClips: 12 });
  });
});
