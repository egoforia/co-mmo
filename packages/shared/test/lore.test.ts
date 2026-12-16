import { describe, expect, it } from 'vitest';
import { MAX_HEARD, hearLore, newCharacter, topicOpen, type LoreTopic } from '../src/index.ts';

// Which questions show (lore/index.ts): every condition given must hold.

const topic = (opens: LoreTopic['opens'], after?: string): LoreTopic => ({ id: 't', ask: '?', says: '!', opens, ...(after ? { after } : {}) });
const NOON = 0.5;
const MIDNIGHT = 0;

describe('lore questions', () => {
  it('open on quests, level, Calling, the hour, lands and other passages', () => {
    const c = newCharacter();
    expect(topicOpen(c, 'n', topic(undefined), NOON)).toBe(true);
    expect(topicOpen(c, 'n', topic({ level: 15 }), NOON)).toBe(false);
    expect(topicOpen(c, 'n', topic({ quest: 'meet-bramble' }), NOON)).toBe(false);
    c.quests.push({ id: 'meet-bramble', count: 0, done: true });
    expect(topicOpen(c, 'n', topic({ quest: 'meet-bramble' }), NOON)).toBe(true);
    expect(topicOpen(c, 'n', topic({ parts: ['night'] }), NOON)).toBe(false);
    expect(topicOpen(c, 'n', topic({ parts: ['night'] }), MIDNIGHT)).toBe(true);
    expect(topicOpen(c, 'n', topic({ visited: 'frostpeak' }), NOON)).toBe(false);
    expect(topicOpen(c, 'n', topic({ heard: 'm:x' }), NOON)).toBe(false);
    hearLore(c, 'm', 'x');
    expect(topicOpen(c, 'n', topic({ heard: 'm:x' }), NOON)).toBe(true);
    expect(topicOpen(c, 'n', topic(undefined, 'first'), NOON)).toBe(false);
    hearLore(c, 'n', 'first');
    expect(topicOpen(c, 'n', topic(undefined, 'first'), NOON)).toBe(true);
  });

  it('keeps each passage once and forgets the oldest past the limit', () => {
    const c = newCharacter();
    expect(hearLore(c, 'n', 'a')).toBe(true);
    expect(hearLore(c, 'n', 'a')).toBe(false);
    for (let i = 0; i < MAX_HEARD; i++) hearLore(c, 'x', String(i));
    expect(c.heard).toHaveLength(MAX_HEARD);
    expect(c.heard![0]).toBe('x:0');
  });
});
