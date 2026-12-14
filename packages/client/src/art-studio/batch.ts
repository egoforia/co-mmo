// Several picture cards at once: Shift or Ctrl click a card on the Paint
// workspace to add it to the batch (click it again to take it out), and a bar
// along the bottom of the page offers what can be done to all of them, with
// the total price. Paints still go through the Up Next queue (art-ui/queue.ts),
// where every one's words are shown before Run Queue pays for them.

import { artState, usd, type ArtItem, type UpNextState } from '../art-ui/state.ts';
import { api, toast } from '../gods-view/core.ts';

const picked = new Set<string>();

/** The cards in the batch now. */
export function batched(): string[] {
  return [...picked];
}

/** The batch's paints for the queue: each picked picture that can be painted, as an Up Next entry. */
export function batchEntries(items: readonly ArtItem[], ids: readonly string[]): { kind: 'paint'; targetId: string; label: string; category: string; estimateUsd: number }[] {
  return ids
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is ArtItem => !!i?.repaintable)
    .map((i) => ({ kind: 'paint', targetId: i.id, label: `${i.source === 'missing' || i.standIn ? 'Paint' : 'Repaint'} ${i.name}`, category: i.place.page, estimateUsd: i.estimateUsd }));
}

/** The bar along the bottom of the page, or nothing when the batch is empty. */
export function batchBarHtml(items: readonly ArtItem[], ids: readonly string[]): string {
  if (!ids.length) return '';
  const entries = batchEntries(items, ids);
  const cost = entries.reduce((n, e) => n + e.estimateUsd, 0);
  const paints = entries.length
    ? `<button type="button" data-batch="queue">Add ${entries.length} to the queue · about ${usd(cost)}</button><button type="button" class="quiet" data-batch="review">Review and paint ${entries.length}</button>`
    : '<span class="note">None of these can be painted here.</span>';
  return `<b>${ids.length} picked</b>${paints}<button type="button" class="quiet" data-batch="clear">Clear</button><span class="note">Shift or Ctrl click a card to add or take it out.</span>`;
}

/** Marks the batched cards on the page and draws the bar; call after the page is drawn. */
export function markBatch(main: HTMLElement): void {
  for (const card of main.querySelectorAll<HTMLElement>('.art-item[data-asset-card]')) card.toggleAttribute('data-batched', picked.has(card.dataset.assetCard!));
  let bar = main.querySelector<HTMLElement>('.batch-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'batch-bar';
    main.append(bar);
  }
  bar.innerHTML = batchBarHtml(artState.data?.items ?? [], batched());
  bar.hidden = !picked.size;
}

/** A click on the page: Shift or Ctrl on a card toggles it, the bar's buttons act. True when it was the batch's. */
export function batchClick(e: MouseEvent, main: HTMLElement): boolean {
  const target = e.target as HTMLElement;
  const act = target.closest<HTMLButtonElement>('.batch-bar [data-batch]')?.dataset.batch;
  if (act) {
    if (act === 'clear') picked.clear();
    else void queueAll(act === 'review');
    markBatch(main);
    return true;
  }
  if (!(e.shiftKey || e.ctrlKey || e.metaKey)) return false;
  const card = target.closest<HTMLElement>('.art-item[data-asset-card]');
  if (!card || target.closest('button, a, summary, input')) return false;
  const id = card.dataset.assetCard!;
  if (picked.has(id)) picked.delete(id);
  else picked.add(id);
  e.preventDefault();
  markBatch(main);
  return true;
}

/** Stages the batch's paints in the Up Next queue; with `review`, opens the queue to check their words and run them. */
async function queueAll(review: boolean): Promise<void> {
  const entries = batchEntries(artState.data?.items ?? [], batched());
  if (!entries.length) return;
  try {
    artState.upNext = await api<UpNextState>('art/queue', 'POST', { action: 'add', items: entries });
    picked.clear();
    toast(review ? `${entries.length} paints wait in the queue: check their words, then Run Queue.` : `Added ${entries.length} paints to the queue.`);
    if (review) location.hash = '#art/queue';
    else artState.ctx.rerender();
  } catch (err) {
    toast((err as Error).message);
  }
}
