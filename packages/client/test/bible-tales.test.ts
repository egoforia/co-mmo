import { describe, expect, it } from 'vitest';
import { LORE, TALES, hearLore, newCharacter, tellingsOf } from '@co-mmo/shared';
import { talesHtml } from '../src/bible/tales.ts';

// The Bible's Tales Heard chapter writes down what people told you.

describe('the Bible keeps the tales you heard', () => {
  it('lists every tale, unheard ones without their words', () => {
    const html = talesHtml(newCharacter());
    for (const t of Object.values(TALES)) expect(html).toContain(t.title.replace("'", '&#39;'));
    expect(html).not.toContain('<blockquote>');
  });

  it('writes a heard telling under its tale, with who said it and how many are left', () => {
    const c = newCharacter();
    hearLore(c, 'cactus-elder', 'sun-king');
    hearLore(c, 'cactus-elder', 'self');
    const html = talesHtml(c);
    const of = tellingsOf('sun-king').length;
    expect(html).toContain(`1 of ${of} heard`);
    expect(html).toContain('The Cactus Elder, The Oasis, Mirage Desert');
    expect(html).toContain(`${of - 1} more pieces are`);
    // What is not part of a tale goes under Other Things Said.
    const self = LORE['cactus-elder']!.topics.find((t) => t.id === 'self')!.says;
    expect(html.indexOf('Other Things Said')).toBeLessThan(html.indexOf(self.slice(0, 20)));
  });
});
