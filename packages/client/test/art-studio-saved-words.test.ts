import { describe, expect, it } from 'vitest';
import { savedWordsHtml, withWords } from '../src/art-ui/saved-words.ts';

describe('saved words in the paint review', () => {
  it('adds a phrase after what is typed, once', () => {
    expect(withWords('', 'darker shadows')).toBe('darker shadows');
    expect(withWords('warmer light', 'darker shadows')).toBe('warmer light. darker shadows');
    expect(withWords('warmer light.', 'darker shadows')).toBe('warmer light. darker shadows');
    expect(withWords('Darker shadows please', 'darker shadows')).toBe('Darker shadows please');
  });

  it('shows a chip for each, with a way to forget it and to save new ones', () => {
    const html = savedWordsHtml(['no floor under it']);
    expect(html).toContain('data-saved-word="0"');
    expect(html).toContain('data-forget-word="0"');
    expect(html).toContain('Save these words');
    expect(savedWordsHtml([])).toContain('None yet');
  });
});
