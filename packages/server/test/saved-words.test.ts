import { describe, expect, it } from 'vitest';
import { SAVED_WORDS, cleanWords } from '../src/art-studio/saved-words.ts';
import { account, api, start, stop } from './helpers.ts';

describe('saved words for paint reviews', () => {
  it('keeps each phrase once, trimmed and short enough', () => {
    expect(cleanWords(['  no floor  under it ', 'no floor under it', '', 'darker shadows'])).toEqual(['no floor under it', 'darker shadows']);
    expect(cleanWords(['x'.repeat(400)])![0]).toHaveLength(SAVED_WORDS.length);
    expect(cleanWords(Array.from({ length: 60 }, (_, i) => `w${i}`))).toHaveLength(SAVED_WORDS.most);
    expect(cleanWords('nope')).toBeUndefined();
    expect(cleanWords([3])).toBeUndefined();
  });

  it('are the Owner\'s, kept between reviews', async () => {
    try {
      const { base, store } = await start();
      const owner = account(store, 'Ego', 'owner');
      const steward = account(store, 'Stew', 'steward');
      expect((await api(base, '/api/admin/art/saved-words', owner.token)).body).toEqual({ words: [] });
      const saved = await api(base, '/api/admin/art/saved-words', owner.token, 'POST', { words: ['no floor under it', 'darker shadows'] });
      expect(saved.body).toEqual({ words: ['no floor under it', 'darker shadows'] });
      expect((await api(base, '/api/admin/art/saved-words', owner.token)).body.words).toEqual(['no floor under it', 'darker shadows']);
      expect((await api(base, '/api/admin/art/saved-words', steward.token)).status).toBe(403);
      expect((await api(base, '/api/admin/art/saved-words', owner.token, 'POST', { words: 'x' })).status).toBe(400);
    } finally {
      await stop();
    }
  });
});
