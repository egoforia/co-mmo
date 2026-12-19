// A line over the Paint and Animate workspaces' pages when pictures painted here are
// older than the ones the game ships now (server art-studio/older-repaints.ts):
// those still show in the game and hide the newer shipped pictures. "Pick
// them all" puts every such picture in the batch, whose bar then offers "Use
// the shipped picture" for free. Walks are kept apart from the Studio's
// pictures, so they have their own button that puts the shipped walks back.
// "Keep mine" says the Owner looked and keeps what is painted here: the notice
// goes until the game ships a newer picture of one of them again.

import { movingArt, type OlderRepaint } from '@co-mmo/shared';
import type { ArtItem } from '../art-ui/state.ts';
import { escapeHtml } from '../ui.ts';
import type { Workspace } from './workspaces.ts';

/** The cards flagged older than their shipped picture, and the older pictures that have no card. */
export function olderSplit(items: readonly Pick<ArtItem, 'id' | 'shippedNewer'>[], older: readonly OlderRepaint[]): { cards: string[]; others: OlderRepaint[] } {
  const cards = items.filter((i) => i.shippedNewer).map((i) => i.id);
  const carded = new Set(cards);
  return { cards, others: older.filter((o) => !carded.has(o.id)) };
}

/** The older pictures that are walk strips, each with its walker and way, for "Use the shipped walks". */
export function olderWalks(others: readonly OlderRepaint[]): { id: string; walker: string; direction: string; paintedAt: number }[] {
  return others.flatMap((o) => {
    const m = movingArt(o.id);
    return m?.noun === 'walk' ? [{ id: o.id, walker: m.look, direction: m.facing, paintedAt: o.paintedAt }] : [];
  });
}

/** The notice's HTML on the Paint and Animate workspaces, or nothing when no picture is older than its shipped one. */
export function olderNoticeHtml(space: Pick<Workspace, 'id'> | undefined, items: readonly Pick<ArtItem, 'id' | 'shippedNewer'>[], older: readonly OlderRepaint[] = []): string {
  if (space?.id !== 'paint' && space?.id !== 'animate') return '';
  const { cards, others } = olderSplit(items, older);
  if (!cards.length && !others.length) return '';
  const count = cards.length + others.length;
  const pick = cards.length ? ` <button type="button" class="quiet" data-older="pick">Pick ${cards.length === 1 ? 'it' : `all ${cards.length}`} for the batch</button>` : '';
  // The button carries the walks it was drawn with, so a click acts on what the Owner saw.
  const walks = olderWalks(others);
  const back = walks.length ? ` <button type="button" class="quiet" data-older="walks" data-walks="${escapeHtml(JSON.stringify(walks))}">Use the shipped ${walks.length === 1 ? 'walk' : `walks for these ${walks.length}`}</button>` : '';
  const rest = others.length
    ? `${back} <details><summary>${others.length} ${others.length === 1 ? 'walk or other picture' : 'walks and other pictures'} without a card</summary><p class="note">${others.map((o) => escapeHtml(o.id)).join(', ')}</p></details>`
    : '';
  const keep = ` <button type="button" class="quiet" data-older="keep" data-keep="${escapeHtml(JSON.stringify([...cards.map((id) => ({ id, shippedAt: older.find((o) => o.id === id)?.shippedAt ?? 0 })), ...others.map(({ id, shippedAt }) => ({ id, shippedAt }))]))}">Keep mine for ${count === 1 ? 'it' : `all ${count}`}</button>`;
  return `<div class="older-notice" role="status"><b>${count} ${count === 1 ? 'picture' : 'pictures'} painted here ${count === 1 ? 'is' : 'are'} older than the picture the game ships now.</b> The game still shows ${count === 1 ? 'it' : 'them'} in place of the newer one. In the Assets list, choose “Out of date” to see ${count === 1 ? 'it' : 'them all'}.${pick}${keep}${rest}</div>`;
}
