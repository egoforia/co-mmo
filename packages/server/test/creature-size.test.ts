import { afterEach, describe, expect, it } from 'vitest';
import { CREATURES, creatureSize, npcSize } from '@co-mmo/shared';
import { studioSizes } from '../src/art-studio/assets.ts';
import { creatureView, npcView } from '../src/region-views.ts';
import { account, api, start, stop } from './helpers.ts';

afterEach(stop);

describe("a monster's size", () => {
  it("is chosen in God's View for every monster of a kind, shown to browsers, and undone", async () => {
    const { store, base } = await start();
    const owner = account(store, 'Mara', 'owner');
    const player = account(store, 'Pell');
    const wolf = () => creatureView({ id: 'w1', kind: 'thorn-wolf', def: CREATURES['thorn-wolf']!, x: 1, y: 1, hp: 10 });
    const overview = async () => (await api(base, '/api/admin/loot', owner.token)).body.creatures.find((x: any) => x.id === 'thorn-wolf');

    expect(creatureSize('thorn-wolf')).toBe('medium');
    expect(wolf().size).toBeUndefined();
    expect(await overview()).toMatchObject({ size: 'medium', ownSize: 'medium' });

    expect((await api(base, '/api/admin/creature-size/thorn-wolf', player.token, 'PUT', { size: 'colossal' })).status).toBe(403);
    expect((await api(base, '/api/admin/creature-size/thorn-wolf', owner.token, 'PUT', { size: 'huge' })).body.message).toMatch(/Choose one of the sizes/);
    expect((await api(base, '/api/admin/creature-size/nobody', owner.token, 'PUT', { size: 'tiny' })).body.message).toMatch(/no longer lives/);

    const set = await api(base, '/api/admin/creature-size/thorn-wolf', owner.token, 'PUT', { size: 'colossal' });
    expect(set.status).toBe(200);
    expect(store.contentById(set.body.id)).toMatchObject({ godsView: true, status: 'granted', definition: { kind: 'size', creature: 'thorn-wolf', size: 'colossal' } });
    expect(creatureSize('thorn-wolf')).toBe('colossal');
    expect(wolf().size).toBe('colossal');
    const after = await overview();
    expect(after).toMatchObject({ size: 'colossal', ownSize: 'medium' });
    expect(after.changes[0]).toMatchObject({ by: 'Mara', godsView: true, status: 'granted' });
    // Other kinds keep their own size.
    expect(creatureSize('bark-golem')).toBe('high');

    expect((await api(base, `/api/admin/content/${set.body.id}/rollback`, owner.token, 'POST')).status).toBe(200);
    expect(creatureSize('thorn-wolf')).toBe('medium');
    expect(wolf().size).toBeUndefined();
  });
});

describe("a person's size", () => {
  it('is chosen in the Art Studio for one person, shown to browsers, and undone', async () => {
    const { store, base } = await start();
    const owner = account(store, 'Mara', 'owner');
    const player = account(store, 'Pell');
    const amala = () => npcView({ id: 'sister-amala', name: 'Sister Amala', asset: 'sanctum-pilgrim', x: 1, y: 1 });
    const paul = () => npcView({ id: 'brother-paul', name: 'Brother Paul', asset: 'sanctum-pilgrim', x: 1, y: 1 });
    const pilgrims = async () => (await api(base, '/api/admin/art/assets', owner.token)).body.assets.find((a: any) => a.id === 'sanctum-pilgrim').sizes;

    expect(npcSize('sister-amala')).toBeUndefined();
    expect(amala().size).toBeUndefined();
    // Everyone drawn as a pilgrim is listed on their own, none sized yet.
    expect(await pilgrims()).toEqual(expect.arrayContaining([{ npc: 'sister-amala', name: 'Sister Amala' }, { npc: 'brother-paul', name: 'Brother Paul' }]));

    expect((await api(base, '/api/admin/npc-size/sister-amala', player.token, 'PUT', { size: 'high' })).status).toBe(403);
    expect((await api(base, '/api/admin/npc-size/sister-amala', owner.token, 'PUT', { size: 'huge' })).body.message).toMatch(/Choose one of the sizes/);

    const set = await api(base, '/api/admin/npc-size/sister-amala', owner.token, 'PUT', { size: 'high', name: 'Sister Amala', art: 'sanctum-pilgrim' });
    expect(set.status).toBe(200);
    expect(store.contentById(set.body.id)).toMatchObject({ godsView: true, definition: { kind: 'size', npc: 'sister-amala', art: 'sanctum-pilgrim', size: 'high', description: 'Sister Amala stands tall.' } });
    expect(amala().size).toBe('high');
    // Only her: others drawn with the same picture keep theirs.
    expect(paul().size).toBeUndefined();
    expect(await pilgrims()).toEqual(expect.arrayContaining([{ npc: 'sister-amala', name: 'Sister Amala', size: 'high' }, { npc: 'brother-paul', name: 'Brother Paul' }]));

    expect((await api(base, `/api/admin/content/${set.body.id}/rollback`, owner.token, 'POST')).status).toBe(200);
    expect(amala().size).toBeUndefined();
  });

  it("lists a monster picture's kinds with their sizes for the Studio", () => {
    expect(studioSizes(CREATURES['thorn-wolf']!.art, 'monsters')).toContainEqual({ creature: 'thorn-wolf', name: 'Thorn Wolf', size: 'medium', own: 'medium' });
    expect(studioSizes('desert-sand-wyrm', 'monsters').map((s) => s.creature)).toEqual(expect.arrayContaining(['sand-wyrm']));
  });

  it('lists nobody for a picture no person is drawn with', () => {
    expect(studioSizes('sanctum-pilgrim', 'characters', [{ id: 'x', name: 'X', asset: 'tide-lutran', x: 0, y: 0 }])).toEqual([]);
  });
});
