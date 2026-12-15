// A line over the Paint and Animate workspaces' pages when pictures painted here are
// older than the ones the game ships now (server art-studio/older-repaints.ts):
// those still show in the game and hide the newer shipped pictures. "Pick
// them all" puts every such picture in the batch, whose bar then offers "Use
// the shipped picture" for free. Walks and standing pictures are kept apart
// from the Studio's pictures, so they are only named.

import type { OlderRepaint } from '@co-mmo/shared';
import type { ArtItem } from '../art-ui/state.ts';
import { escapeHtml } from '../ui.ts';
import type { Workspace } from './workspaces.ts';

/** The cards flagged older than their shipped picture, and the older pictures that have no card. */
export function olderSplit(items: readonly Pick<ArtItem, 'id' | 'shippedNewer'>[], older: readonly OlderRepaint[]): { cards: string[]; others: OlderRepaint[] } {
  const cards = items.filter((i) => i.shippedNewer).map((i) => i.id);
  const carded = new Set(cards);
  return { cards, others: older.filter((o) => !carded.has(o.id)) };
}

/** The notice's HTML on the Paint and Animate workspaces, or nothing when no picture is older than its shipped one. */
export function olderNoticeHtml(space: Pick<Workspace, 'id'> | undefined, items: readonly Pick<ArtItem, 'id' | 'shippedNewer'>[], older: readonly OlderRepaint[] = []): string {
  if (space?.id !== 'paint' && space?.id !== 'animate') return '';
  const { cards, others } = olderSplit(items, older);
  if (!cards.length && !others.length) return '';
  const count = cards.length + others.length;
  const pick = cards.length ? ` <button type="button" class="quiet" data-older="pick">Pick ${cards.length === 1 ? 'it' : `all ${cards.length}`} for the batch</button>` : '';
  const rest = others.length
    ? ` <details><summary>${others.length} ${others.length === 1 ? 'walk or view' : 'walks and views'} too, not switched from here</summary><p class="note">${others.map((o) => escapeHtml(o.id)).join(', ')}</p></details>`
    : '';
  return `<div class="older-notice" role="status"><b>${count} ${count === 1 ? 'picture' : 'pictures'} painted here ${count === 1 ? 'is' : 'are'} older than the picture the game ships now.</b> The game still shows ${count === 1 ? 'it' : 'them'} in place of the newer one. In the Assets list, choose “Out of date” to see ${count === 1 ? 'it' : 'them all'}.${pick}${rest}</div>`;
}
