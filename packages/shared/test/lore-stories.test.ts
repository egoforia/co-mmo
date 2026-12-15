import { describe, expect, it } from 'vitest';
import { ARCH_TESTBED_REGION, EDIT_KINDS, LORE, PERSON_LOOKS, STORY_TEXT, applyContent, checkEdit, cleanStories, generateRegion, personValues, removeContent, stampEdit, storiesFrom, storiesText, validateDefinition, withStories, type ContentEntry } from '../src/index.ts';

// Stories for people outside the launch world's lore (lore/stories.ts):
// written in the world editor, or by the God for a wished person.

const look = { hook: 'a lantern', body: 'a tall heron', color: '#336699', mood: 'calm' };

describe('stories people tell', () => {
  it('keeps only stories with both words, cut to length, at most four, with ids from the question', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ ask: `Question ${i}?`, says: 'An answer.' }));
    expect(cleanStories(many)).toHaveLength(STORY_TEXT.count);
    expect(cleanStories([{ ask: 'Why?', says: '' }, 'junk', null, { ask: 'Who are you?', says: 'x'.repeat(900) }])).toEqual([{ id: 's-who-are-you', ask: 'Who are you?', says: 'x'.repeat(STORY_TEXT.says) }]);
    expect(cleanStories([{ ask: 'Hm?', says: 'a' }, { ask: 'Hm?', says: 'b' }]).map((s) => s.id)).toEqual(['s-hm', 's-hm-2']);
  });

  it('reads and writes the editor box, a line each', () => {
    const stories = storiesFrom('Who are you? | A heron who keeps the lamp.\nno bar here\nWhat is here? | Fish.');
    expect(stories.map((s) => [s.ask, s.says])).toEqual([['Who are you?', 'A heron who keeps the lamp.'], ['What is here?', 'Fish.']]);
    expect(storiesFrom(storiesText(stories))).toEqual(stories);
  });

  it('adds editor stories after what the launch world gives', () => {
    const lore = withStories(LORE['marina'], storiesFrom('Any news? | The tide is late.'))!;
    expect(lore.role).toBe(LORE['marina']!.role);
    expect(lore.topics.at(-1)!.says).toBe('The tide is late.');
    expect(withStories(undefined, [])).toBeUndefined();
  });

  it('travel with someone new from the editor to the land', () => {
    const v = { name: 'Hesper', look: PERSON_LOOKS[0]!.id, greeting: 'Hi.', wares: 'none', buys: false, teaches: 'none', masters: 'none', day: 'keep', stories: 'Who are you? | The lamp-keeper.' };
    const draft = EDIT_KINDS.person.make({ at: [150, 120] }, v);
    expect(checkEdit(generateRegion(ARCH_TESTBED_REGION), draft, {})).toBeUndefined();
    const map = generateRegion({ ...ARCH_TESTBED_REGION, edits: [stampEdit(draft, { id: 'p0', by: 'Test', made: 0 }, {})] });
    const n = map.npcs.find((p) => p.name === 'Hesper')!;
    expect(n.stories).toEqual([{ id: 's-who-are-you', ask: 'Who are you?', says: 'The lamp-keeper.' }]);
    expect(personValues(n).stories).toBe('Who are you? | The lamp-keeper.');
    const bad = { ...draft, stories: [{ ask: 'Only a question', says: '' }] } as typeof draft;
    expect(checkEdit(generateRegion(ARCH_TESTBED_REGION), bad, {})).toMatch(/question and an answer/);
  });

  it('come with a wished person, and leave with the wish', () => {
    const definition = validateDefinition({ kind: 'npc', name: 'Heron', description: 'A lamp-keeper.', greeting: 'Hello.', stories: [{ ask: 'Who are you?', says: 'I keep the lamp.' }, { bad: 1 }], look });
    expect(definition).toMatchObject({ stories: [{ ask: 'Who are you?', says: 'I keep the lamp.' }] });
    const entry: ContentEntry = { id: 'wheron', wisher: { id: 'p1', name: 'Mara' }, regionId: 'sanctum', at: 0, tier: 'minor', title: 'Heron', summary: '', status: 'granted', favor: 6, definition };
    applyContent(entry);
    expect(LORE['wheron']).toMatchObject({ role: 'Wished into the world by Mara', topics: [{ id: 's-who-are-you', says: 'I keep the lamp.' }] });
    removeContent(entry);
    expect(LORE['wheron']).toBeUndefined();
  });
});
