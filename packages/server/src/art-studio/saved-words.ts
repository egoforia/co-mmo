// The Owner's saved words: short phrases used again and again in paint
// reviews ("no floor under it", "darker shadows"), kept in the database so
// every browser the Owner uses has them. The review drops one into "Anything
// to change?" or the prompt with a click (client art-ui/saved-words.ts).

import { resolve } from 'node:path';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';

/** How many phrases are kept, and how long each may be. */
export const SAVED_WORDS = { most: 40, length: 300 } as const;

/** Phrases made clean: trimmed, each once, none empty or too long, at most SAVED_WORDS.most. */
export function cleanWords(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  for (const w of raw) {
    if (typeof w !== 'string') return undefined;
    const t = w.replace(/\s+/g, ' ').trim().slice(0, SAVED_WORDS.length);
    if (t) seen.add(t);
  }
  return [...seen].slice(0, SAVED_WORDS.most);
}

/** The saved words, read and written whole. */
export class SavedWords {
  private readonly doc: KeptDoc<string[]>;

  constructor(kept: Kept) {
    this.doc = new KeptDoc(kept, 'art-studio', 'saved-words', resolve('data', 'art', 'saved-words.json'));
  }

  async list(): Promise<string[]> {
    return (await this.doc.read()) ?? [];
  }

  async save(words: string[]): Promise<void> {
    await this.doc.write(words);
  }
}
