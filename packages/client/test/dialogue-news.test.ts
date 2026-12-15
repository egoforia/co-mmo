import { describe, expect, it } from 'vitest';
import { LORE, hearLore, newCharacter } from '@co-mmo/shared';
import { hasNews } from '../src/dialogue/news.ts';

describe('the diamond before a name', () => {
  it('shows while someone has an open question not yet heard', () => {
    const c = newCharacter();
    expect(hasNews(c, 'cactus-elder', 0.5)).toBe(true);
    for (const t of LORE['cactus-elder']!.topics) hearLore(c, 'cactus-elder', t.id);
    expect(hasNews(c, 'cactus-elder', 0.5)).toBe(false);
    expect(hasNews(c, 'nobody', 0.5)).toBe(false);
    expect(hasNews(null, 'cactus-elder', 0.5)).toBe(false);
  });
});
