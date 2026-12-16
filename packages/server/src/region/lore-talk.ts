// Asking people about themselves, their land and the old tales
// (docs/dialogue.md): which questions a player sees, and what answering one
// writes down. The words are data in shared lore/; this only decides.
import { LORE, NPC_NAMES, TALES, heardLore, hearLore, loreKey, taleProgress, tellingsOf, topicOpen, type Character, type NpcLore, type NpcPlacement, type TopicView, withStories } from '@co-mmo/shared';

/** What a person can tell: the launch world's (or a wish's) words, then any stories the world editor gave them. */
export function loreOf(npc: NpcPlacement): NpcLore | undefined {
  return withStories(LORE[npc.id], npc.stories);
}

/**
 * The questions open to this character now, follow-ups of the answer just
 * given first, then the rest in the order they were written.
 */
export function topicViews(c: Character, npc: string, lore: NpcLore | undefined, phase: number, asked?: string): TopicView[] {
  if (!lore) return [];
  const open = lore.topics.filter((t) => topicOpen(c, npc, t, phase));
  const order = [...open.filter((t) => asked && t.after === asked), ...open.filter((t) => !(asked && t.after === asked))];
  return order.map((t) => {
    const view: TopicView = { id: t.id, ask: t.ask };
    if (heardLore(c, npc, t.id)) view.heard = true;
    if (t.tale) view.tale = { title: TALES[t.tale]?.title ?? t.tale, ...taleProgress(c, t.tale) };
    return view;
  });
}

/** The answer to one question, written down as heard; undefined when it is not open to this character. */
export function answer(c: Character, npc: string, lore: NpcLore | undefined, topic: string, phase: number): { says: string; note?: string; first: boolean } | undefined {
  const t = lore?.topics.find((x) => x.id === topic);
  if (!t || !topicOpen(c, npc, t, phase)) return undefined;
  const first = hearLore(c, npc, t.id);
  if (!t.tale) return { says: t.says, ...(first ? { note: 'Written in your Bible.' } : {}), first };
  const { heard, of } = taleProgress(c, t.tale);
  const title = TALES[t.tale]?.title ?? t.tale;
  // Who else tells it, for players who listen: the first teller not yet heard.
  const next = tellingsOf(t.tale).find((k) => !c.heard?.includes(k) && k !== loreKey(npc, t.id));
  const who = next ? NPC_NAMES[next.split(':')[0]!] : undefined;
  const more = heard < of ? (who ? ` ${who} knows more.` : ' Others tell the rest.') : ' You have heard it whole.';
  return { says: t.says, note: `A telling of ${title}, ${heard} of ${of} heard, written in your Bible.${more}`, first };
}
