import { describe, expect, it } from 'vitest';
import type { DialogueMessage } from '@co-mmo/shared';
import { choiceKey, dialoguePages } from '../src/dialogue/pages.ts';

const npc = { id: 'cactus-elder', name: 'Cactus Elder', asset: 'desert-cactus-folk' };

describe('the talk window pages', () => {
  it('opens on what they say, with the doing line apart and Goodbye last on Esc', () => {
    const pages = dialoguePages({ t: 'dialogue', npc, text: 'Drink, traveller.\n\nThe dunes listen.', doing: 'The Elder drinks the dew.' });
    expect(pages.main).toMatchObject({ doing: 'The Elder drinks the dew.', said: ['Drink, traveller.', 'The dunes listen.'] });
    expect(pages.main!.choices.map((c) => c.label)).toEqual(['Goodbye']);
    expect(choiceKey(pages.main!.choices[0]!, 0)).toBe('Esc');
  });

  it('puts a quest behind its title, with Accept and Not now on its own page', () => {
    const d: DialogueMessage = { t: 'dialogue', npc, text: 'Hm.', shop: true, offer: { quest: 'golden-scarabs', title: 'The Golden Swarm', reward: '70 XP', words: 'Scatter three scarabs.' } };
    const pages = dialoguePages(d);
    expect(pages.main!.said).toEqual(['Hm.']);
    expect(pages.main!.choices.map((c) => [c.label, c.tag])).toEqual([['The Golden Swarm', 'Quest'], ['Show me your wares.', 'Trade'], ['Goodbye', undefined]]);
    expect(pages.main!.choices.map((c, i) => choiceKey(c, i))).toEqual(['1', '2', 'Esc']);
    expect(pages.offer).toMatchObject({ said: ['Scatter three scarabs.'], note: 'Reward: 70 XP' });
    expect(pages.offer!.choices.map((c) => c.action)).toEqual([{ kind: 'accept', quest: 'golden-scarabs' }, { kind: 'page', page: 'main' }]);
  });

  it('gives each Path its own page at a mentor', () => {
    const pages = dialoguePages({ t: 'dialogue', npc, text: 'Choose.', paths: [{ id: 'bulwark', name: 'Bulwark', blurb: 'Hold the line.', skill: 'Shield Wall', cost: 0 }] });
    expect(pages['path:bulwark']).toMatchObject({ said: ['Hold the line.'], note: 'You learn Shield Wall at once.' });
    expect(pages['path:bulwark']!.choices[0]!.action).toEqual({ kind: 'path', path: 'bulwark' });
  });
});
