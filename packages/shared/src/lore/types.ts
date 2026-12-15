// What people in the world can tell you when you ask (docs/dialogue.md):
// a few short passages each, in their own voice, some of them pieces of a
// bigger tale that several people tell. Plain data, so a Steward can read
// and review every word, and so the God and the world editor can add more.
import type { CallingId } from '../classes.ts';
import type { DayPart } from '../sky.ts';

/** When a question shows: every condition given must hold. A question that is not open is not shown at all. */
export interface LoreOpens {
  /** A quest the player has finished. */
  quest?: string;
  /** The player's level at least. */
  level?: number;
  /** Only to players of this Calling. */
  calling?: CallingId;
  /** Only at these parts of the day (some things are said only at night). */
  parts?: DayPart[];
  /** A land the player has been to (Character.discovered). */
  visited?: string;
  /** Another passage heard first, by its key (`npc:topic`), from anyone. */
  heard?: string;
}

/** One thing you can ask someone, and what they answer. */
export interface LoreTopic {
  /** Unique among this person's questions. */
  id: string;
  /** What the player asks, as they say it. */
  ask: string;
  /** What they answer: under 60 words, in their voice. */
  says: string;
  /** A piece of a tale several people tell (TALES), when it is one. */
  tale?: string;
  /** A question that shows only once this person's other answer was heard (a follow-up), by its id. */
  after?: string;
  /** When it shows; always when missing. */
  opens?: LoreOpens;
}

/** Everything one person can tell. */
export interface NpcLore {
  /** Who they are, in a few words: "Night-blooming saguaro sage". */
  role: string;
  /** Where they belong: "The Oasis, Mirage Desert". */
  home: string;
  topics: LoreTopic[];
}

/** A big story told in pieces by different people. */
export interface TaleDef {
  title: string;
  /** In one line, for the Bible. */
  about: string;
}
