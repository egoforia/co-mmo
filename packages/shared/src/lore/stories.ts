// Stories given to people who are not in the launch world's lore: written in
// the world editor (NpcPlacement.stories) or by the God for a wished person
// (NpcWish.stories). Plain questions and answers, no tales or conditions, so
// anyone can write them and nothing in them can break a tale.
import type { LoreTopic, NpcLore } from './types.ts';

/** Most stories one person tells, and the longest question and answer. */
export const STORY_TEXT = { count: 4, ask: 80, says: 400 };

/** An id from the question's words, unique among `taken`: "what-lies-under-the-hill". */
function storyId(ask: string, taken: Set<string>): string {
  const base = `s-${ask.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'story'}`;
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/** Stories from untrusted data (a wish, an edit): kept when they have both words, trimmed and cut to length. */
export function cleanStories(raw: unknown): LoreTopic[] {
  if (!Array.isArray(raw)) return [];
  const taken = new Set<string>();
  const out: LoreTopic[] = [];
  for (const item of raw as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const s = item as { ask?: unknown; says?: unknown };
    const ask = typeof s.ask === 'string' ? s.ask.trim().slice(0, STORY_TEXT.ask) : '';
    const says = typeof s.says === 'string' ? s.says.trim().slice(0, STORY_TEXT.says) : '';
    if (!ask || !says) continue;
    out.push({ id: storyId(ask, taken), ask, says });
    if (out.length >= STORY_TEXT.count) break;
  }
  return out;
}

/** The editor's Stories box: one story a line, the question, a `|`, then the answer. */
export function storiesFrom(text: string): LoreTopic[] {
  return cleanStories(text.split('\n').map((line) => {
    const cut = line.indexOf('|');
    return cut < 0 ? undefined : { ask: line.slice(0, cut), says: line.slice(cut + 1) };
  }));
}

/** Stories as the editor's box shows them. */
export function storiesText(stories: readonly LoreTopic[] | undefined): string {
  return (stories ?? []).map((s) => `${s.ask} | ${s.says}`).join('\n');
}

/** A person's lore with their own stories after what the launch world gives them (either may be missing). */
export function withStories(lore: NpcLore | undefined, stories: readonly LoreTopic[] | undefined): NpcLore | undefined {
  if (!stories?.length) return lore;
  return { role: lore?.role ?? '', home: lore?.home ?? '', topics: [...(lore?.topics ?? []), ...stories] };
}
