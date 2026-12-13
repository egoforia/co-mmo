import { describe, expect, it } from 'vitest';
import { ITEMS, isTonic, newCharacter } from '@co-mmo/shared';
import { TONICS_CHAPTER, tonicWords } from '../src/bible/tonics.ts';

describe('the Bible on tonics and the belt', () => {
  const html = TONICS_CHAPTER.html(newCharacter());

  it('lists every tonic the game has', () => {
    for (const def of Object.values(ITEMS).filter(isTonic)) expect(html).toContain(def.name);
  });

  it('says what each does in plain words', () => {
    expect(tonicWords(ITEMS['memory-tonic']!)).toBe('heals 70');
    expect(tonicWords(ITEMS['ember-draught']!)).toBe('gives 40 energy');
    expect(tonicWords(ITEMS['barkiron-philter']!)).toBe('Shielded for 40 for 6 seconds');
    expect(tonicWords(ITEMS['ashwort-purge']!)).toBe('clears every ailment');
    expect(html).toContain('Herbalism 5');
  });

  it('explains the belt keys and its own fall chance', () => {
    expect(html).toContain('<b>Q</b>, <b>R</b>, <b>F</b>');
    expect(html).toContain('15% chance');
  });
});
