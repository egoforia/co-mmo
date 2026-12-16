import { LORE, NPC_NAMES, TALES, taleProgress, tellingsOf, type Character } from '@co-mmo/shared';
import type { Chapter } from '../bible.ts';
import { escapeHtml } from '../ui.ts';

// Tales heard: what people told this character when asked (docs/dialogue.md),
// written in their Bible. Each big tale gathers its tellings in the order
// they were heard; what is still missing shows only as how many are left.

/** "the Cactus Elder" at the start of a line. */
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One heard passage: who said it, where, and their words. */
function passage(key: string): string {
  const [npc, topic] = key.split(':') as [string, string];
  const lore = LORE[npc];
  const t = lore?.topics.find((x) => x.id === topic);
  if (!lore || !t) return '';
  const where = lore.home ? `, ${escapeHtml(lore.home)}` : '';
  return `<blockquote><p>${escapeHtml(t.says)}</p><footer>${escapeHtml(capital(NPC_NAMES[npc] ?? npc))}${where}</footer></blockquote>`;
}

/** The chapter as one character's Bible shows it. */
export function talesHtml(c: Character): string {
  const heard = c.heard ?? [];
  const tales = Object.entries(TALES).map(([id, tale]) => {
    const { heard: h, of } = taleProgress(c, id);
    const tellers = new Set(tellingsOf(id).map((k) => k.split(':')[0])).size;
    if (!h) return `<h3 class="unheard">${escapeHtml(tale.title)}</h3><p class="empty">Not yet heard. ${tellers} people tell a piece of it.</p>`;
    const told = new Set(tellingsOf(id));
    const pieces = heard.filter((k) => told.has(k)).map(passage).join('');
    const left = of - h;
    return `<h3>${escapeHtml(tale.title)} <small>${h} of ${of} heard</small></h3><p><i>${escapeHtml(tale.about)}</i></p>${pieces}${left ? `<p class="empty">${left === 1 ? 'One more piece is' : `${left} more pieces are`} told somewhere.</p>` : ''}`;
  });
  const inTales = new Set(Object.keys(TALES).flatMap((id) => tellingsOf(id)));
  const others = heard.filter((k) => !inTales.has(k) && LORE[k.split(':')[0]!]).map(passage).filter(Boolean);
  return `
    <h2>Tales Heard</h2>
    <p>What people told you when you stopped to ask. The old tales are told in pieces, by people in different lands: listen to all of them and the whole story is here.</p>
    ${tales.join('')}
    <h2>Other Things Said</h2>
    ${others.length ? others.join('') : '<p class="empty">Talk to people and ask them about themselves. What they tell you is written here.</p>'}`;
}

/** The Bible's Tales Heard chapter. */
export const TALES_CHAPTER: Chapter = { id: 'tales', title: 'Tales Heard', html: talesHtml };

