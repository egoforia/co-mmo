import { describe, expect, it } from 'vitest';
import { LORE, TALES, newCharacter, regionDef, tellingsOf } from '@co-mmo/shared';
import { Region } from '../src/region.ts';
import { loreOf } from '../src/region/lore-talk.ts';
import { fakeConn, info, of } from './path-helpers.ts';

// Lore talk (docs/dialogue.md): asking people about themselves and the old
// tales, on the server.

function talkBeside(npcId: string) {
  const region = new Region(regionDef('desert')!, undefined, () => 1_000_000, () => 0.5);
  const conn = fakeConn();
  const npc = region.npc(npcId)!;
  region.join(info('a', 'Mara'), conn, { x: npc.x + 1, y: npc.y }, newCharacter());
  return { region, conn, npc, me: () => region.character('a')! };
}

describe('asking people questions', () => {
  it('shows who they are and what you can ask, the follow-up only after its answer', () => {
    const { region, conn } = talkBeside('cactus-elder');
    region.handle('a', { t: 'interact' });
    const talk = of(conn, 'dialogue').at(-1)!;
    expect(talk.role).toBe('Night-blooming saguaro sage · The Oasis, Mirage Desert');
    expect(talk.topics!.map((t) => t.id)).toEqual(['self', 'oasis', 'sun-king']);
    expect(talk.topics![2]!.tale).toEqual({ title: TALES['sun-king']!.title, heard: 0, of: tellingsOf('sun-king').length });
  });

  it('answers, writes the passage down once, and opens its follow-ups first', () => {
    const { region, conn, me } = talkBeside('cactus-elder');
    region.handle('a', { t: 'askNpc', npc: 'cactus-elder', topic: 'sun-king' });
    const said = of(conn, 'dialogue').at(-1)!;
    expect(said.asked).toBe('sun-king');
    expect(said.text).toBe(LORE['cactus-elder']!.topics.find((t) => t.id === 'sun-king')!.says);
    expect(said.note).toMatch(/^A telling of The Sun King's Wish, 1 of \d+ heard, written in your Bible\./);
    expect(said.topics!.map((t) => [t.id, !!t.heard])).toEqual([['tomb', false], ['self', false], ['oasis', false], ['sun-king', true]]);
    expect(me().heard).toEqual(['cactus-elder:sun-king']);
    region.handle('a', { t: 'askNpc', npc: 'cactus-elder', topic: 'sun-king' });
    expect(me().heard).toEqual(['cactus-elder:sun-king']);
  });

  it('says nothing to a question not open yet, or from too far away', () => {
    const { region, conn, npc } = talkBeside('cactus-elder');
    region.handle('a', { t: 'askNpc', npc: 'cactus-elder', topic: 'tomb' });
    expect(of(conn, 'dialogue')).toHaveLength(0);
    region.placePlayer('a', npc.x + 8, npc.y);
    region.handle('a', { t: 'askNpc', npc: 'cactus-elder', topic: 'self' });
    expect(of(conn, 'dialogue')).toHaveLength(0);
  });

  it('tells the stories the world editor gave someone, after their own', () => {
    const story = { id: 's-any-news', ask: 'Any news?', says: 'The tide is late.' };
    const npc = { id: 'cactus-elder', name: 'Cactus Elder', asset: 'desert-cactus-folk', x: 0, y: 0 };
    expect(loreOf({ ...npc, stories: [story] })!.topics.at(-1)).toEqual(story);
    expect(loreOf({ ...npc, id: 'nobody', stories: [story] })).toEqual({ role: '', home: '', topics: [story] });
    expect(loreOf({ ...npc, id: 'nobody' })).toBeUndefined();
  });
});
