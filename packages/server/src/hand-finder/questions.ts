// The questions the hand finder asks the judge model about a look's picture
// and each way of facing: the usual words, or the Owner's own.

import { resolve } from 'node:path';
import { HAND_QUESTIONS, HAND_VIEWS, handSystem, type HandView } from '../assets/points.ts';
import { KeptDoc } from '../kept-doc.ts';
import type { Kept } from '../kept.ts';

/** One hand question, for a look's picture or one way of facing, as God's View shows and edits it. */
export interface HandQuestion {
  facing: HandView;
  /** The question asked now: the Owner's words, or the usual ones. */
  prompt: string;
  usual: string;
  own: boolean;
  /** The fixed part: the shape of the answer. */
  system: string;
}

/** The Owner's words for the hand questions, kept with the points. */
export class HandQuestions {
  constructor(
    private readonly kept: Kept | undefined,
    private readonly artDir: string,
  ) {}

  /** The Owner's own words for the hand questions. */
  private get doc(): KeptDoc<Record<string, string>> {
    return new KeptDoc(this.kept, 'art-hands', 'questions', resolve(this.artDir, 'hand-questions.json'));
  }

  /** The question asked for a look's picture and each way of facing, with the usual words beside the Owner's. */
  async all(): Promise<HandQuestion[]> {
    const own = await this.ownQuestions();
    return HAND_VIEWS.map((facing) => ({ facing, prompt: own[facing] ?? HAND_QUESTIONS[facing], usual: HAND_QUESTIONS[facing], own: !!own[facing], system: handSystem(facing) }));
  }

  /** Words the Owner's question for a look's picture or one way of facing; empty goes back to the usual words. Nothing is looked at again until asked. */
  async set(facing: HandView, prompt: string): Promise<void> {
    const own = await this.ownQuestions();
    const text = prompt.trim().slice(0, 2000);
    if (text && text !== HAND_QUESTIONS[facing]) own[facing] = text;
    else delete own[facing];
    await this.doc.write(own);
  }

  /**
   * The Owner's own words, by question. Saved before the top-down ways were
   * retired, a look's picture was asked the question for facing `front`, so
   * those words are kept for it; questions for the other retired ways are dropped.
   */
  private async ownQuestions(): Promise<Partial<Record<HandView, string>>> {
    const saved = (await this.doc.read().catch(() => undefined)) ?? {};
    const own: Partial<Record<HandView, string>> = {};
    for (const facing of HAND_VIEWS) {
      const words = saved[facing] ?? (facing === 'look' ? saved.front : undefined);
      if (typeof words === 'string' && words) own[facing] = words;
    }
    return own;
  }
}
