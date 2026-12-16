import { describe, expect, it } from 'vitest';
import { LORE, NPC_NAMES, QUESTS, TALES, tellingsOf } from '../src/index.ts';

// The hand-written lore (lore/*.ts) holds together: everyone who speaks
// exists, every tale is told by more than one person, and links are real.

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe('the lore of the launch world', () => {
  it('belongs to people who exist', () => {
    for (const npc of Object.keys(LORE)) expect(NPC_NAMES[npc], npc).toBeTruthy();
  });

  it('tells every tale in at least two places, and names only real tales', () => {
    for (const tale of Object.keys(TALES)) expect(tellingsOf(tale).length, tale).toBeGreaterThanOrEqual(2);
    for (const [npc, l] of Object.entries(LORE)) {
      for (const t of l.topics) if (t.tale) expect(TALES[t.tale], `${npc}:${t.id}`).toBeTruthy();
    }
  });

  it('keeps passages short, ids unique, and follow-ups and quests real', () => {
    for (const [npc, l] of Object.entries(LORE)) {
      const ids = l.topics.map((t) => t.id);
      expect(new Set(ids).size, npc).toBe(ids.length);
      for (const t of l.topics) {
        const key = `${npc}:${t.id}`;
        expect(words(t.says), key).toBeLessThanOrEqual(60);
        expect(t.ask.endsWith('?') || t.ask.endsWith('.'), key).toBe(true);
        if (t.after) expect(ids, key).toContain(t.after);
        if (t.opens?.quest) expect(QUESTS[t.opens.quest], key).toBeTruthy();
        if (t.opens?.heard) {
          const [who, what] = t.opens.heard.split(':');
          expect(LORE[who!]?.topics.some((o) => o.id === what), key).toBe(true);
        }
      }
    }
  });
});
