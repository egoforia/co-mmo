// What the talk window shows, worked out from the server's `dialogue`
// message: a page of words and the numbered choices under it. Kept apart
// from the DOM so tests can read it.
import type { DialogueMessage } from '@co-mmo/shared';

/** What picking a choice does. */
export type ChoiceAction =
  | { kind: 'page'; page: string }
  | { kind: 'ask'; topic: string }
  | { kind: 'accept'; quest: string }
  | { kind: 'path'; path: string }
  | { kind: 'shop' }
  | { kind: 'close' };

/** One numbered row under what was said. */
export interface Choice {
  label: string;
  /** The small word on the right: Quest, Trade, Path. */
  tag?: string;
  /** Muted (Goodbye, Not now, Back, a question already heard). */
  quiet?: boolean;
  /** Not heard yet: a cyan dot by the tag. */
  fresh?: boolean;
  action: ChoiceAction;
}

/** One screen of the talk: what they say, and what you can say back. */
export interface DialoguePage {
  /** Who they are and where they belong, under the name. */
  role?: string;
  /** What they are up to at this hour, on the first page only. */
  doing?: string;
  /** What they say, paragraph by paragraph. */
  said: string[];
  /** A line about what happened or what something brings (a quest's reward). */
  note?: string;
  choices: Choice[];
}

const GOODBYE: Choice = { label: 'Goodbye', quiet: true, action: { kind: 'close' } };
const BACK: Choice = { label: 'Something else.', quiet: true, action: { kind: 'page', page: 'main' } };

/** The pages of one talk, by name; it opens on `main`. */
export function dialoguePages(d: DialogueMessage): Record<string, DialoguePage> {
  const paragraphs = (text: string) => text.split('\n\n').map((p) => p.trim()).filter(Boolean);
  // Questions first: talking is what the window is for.
  const choices: Choice[] = (d.topics ?? []).map((t) => ({
    label: t.ask,
    action: { kind: 'ask', topic: t.id },
    ...(t.tale ? { tag: `Tale · ${t.tale.heard} of ${t.tale.of} heard` } : t.heard ? {} : { tag: 'New' }),
    ...(t.heard ? { quiet: true } : { fresh: true }),
  }));
  const pages: Record<string, DialoguePage> = {};
  if (d.offer) {
    choices.push({ label: d.offer.title, tag: 'Quest', action: { kind: 'page', page: 'offer' } });
    pages.offer = {
      said: paragraphs(d.offer.words),
      note: `Reward: ${d.offer.reward}`,
      choices: [{ label: 'I will do it.', tag: 'Accept', action: { kind: 'accept', quest: d.offer.quest } }, { ...BACK, label: 'Not now.' }],
    };
  }
  for (const p of d.paths ?? []) {
    choices.push({ label: `Tell me of the ${p.name} Path.`, tag: 'Path', action: { kind: 'page', page: `path:${p.id}` } });
    pages[`path:${p.id}`] = {
      said: [p.blurb],
      note: `You learn ${p.skill} at once.${p.cost ? ` Changing to it costs ${p.cost} gold.` : ''}`,
      choices: [{ label: p.cost ? `Change to the ${p.name} Path.` : `I will walk the ${p.name} Path.`, tag: 'Path', action: { kind: 'path', path: p.id } }, BACK],
    };
  }
  if (d.shop) choices.push({ label: 'Show me your wares.', tag: 'Trade', action: { kind: 'shop' } });
  choices.push(GOODBYE);
  pages.main = {
    ...(d.role ? { role: d.role } : {}),
    ...(d.doing ? { doing: d.doing } : {}),
    said: paragraphs(d.text),
    ...(d.note ? { note: d.note } : {}),
    choices,
  };
  return pages;
}

/** The key that picks a choice: 1 to 9 down the list, Esc for leaving. */
export function choiceKey(choice: Choice, index: number): string {
  return choice.action.kind === 'close' ? 'Esc' : index < 9 ? String(index + 1) : '';
}
