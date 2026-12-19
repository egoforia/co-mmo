// Several picture cards at once: Shift or Ctrl click a card on the Paint
// workspace to add it to the batch (click it again to take it out), and a bar
// along the bottom of the page offers what can be done to all of them, with
// the total price. Paints still go through the Up Next queue (art-ui/queue.ts),
// where every one's words are shown before Run Queue pays for them.

import { artState, usd, type ArtItem, type UpNextState } from '../art-ui/state.ts';
import { api, toast } from '../gods-view/core.ts';
import { sentAlong } from './create-dock.ts';
import type { olderWalks } from './older-notice.ts';
import { angleArt } from '@co-mmo/shared';

const picked = new Set<string>();
/** True while the shipped pictures are being put back, so a second click cannot start the same batch again. */
let restoring = false;

/** The cards in the batch now. */
export function batched(): string[] {
  return [...picked];
}

/** Adds these cards to the batch (the older-repaints notice's "Pick them all"). */
export function pickAll(ids: readonly string[]): void {
  for (const id of ids) picked.add(id);
}

/** The picked pictures painted again here whose shipped picture can be put back, for free. */
export function shippedBackIds(items: readonly ArtItem[], ids: readonly string[]): string[] {
  return ids.filter((id) => items.find((i) => i.id === id)?.shipped);
}

/** One Up Next entry; a recolour carries its words in `ask`. */
export interface BatchEntry {
  kind: 'paint';
  targetId: string;
  label: string;
  category: string;
  estimateUsd: number;
  ask?: { kind: 'paint'; asset: string; note?: string };
}

/** What each picture of a batch recolour is asked, from the Owner's colour words. */
export function recolourAllWords(words: string): string {
  return `Change its colours: ${words.trim()}. Paint the new colours properly, with the same light, shading and texture. Keep everything else exactly the same: the same shape, size, position and angle.`;
}

/**
 * The batch's paints for the queue: each picked picture that can be painted,
 * as an Up Next entry. With colour words, only pictures painted again from
 * themselves (so they keep all but their colours), each told the words.
 */
export function batchEntries(items: readonly ArtItem[], ids: readonly string[], colours?: string): BatchEntry[] {
  return ids
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is ArtItem => !!i?.repaintable && (!colours || (!!i.url && !i.standIn && sentAlong(i.id))))
    .map((i) => colours
      ? { kind: 'paint', targetId: i.id, label: `Recolour ${i.name}`, category: i.place.page, estimateUsd: i.estimateUsd, ask: { kind: 'paint', asset: i.id, note: recolourAllWords(colours) } }
      : { kind: 'paint', targetId: i.id, label: `${i.source === 'missing' || i.standIn ? 'Paint' : 'Repaint'} ${i.name}`, category: i.place.page, estimateUsd: i.estimateUsd });
}

/** Kinds of picture that stand on tiles and can be painted from behind (piece-angles.ts). */
const TURNABLE_KINDS = ['set-piece', 'prop'];

/** Each picked set piece's or prop's far side (seen from behind) to paint, as Up Next entries. */
export function farSideEntries(items: readonly ArtItem[], ids: readonly string[]): BatchEntry[] {
  return ids
    .map((id) => items.find((i) => i.id === id))
    .filter((i): i is ArtItem => !!i?.repaintable && !!i.url && !i.standIn && TURNABLE_KINDS.includes(i.kind ?? '') && sentAlong(i.id))
    .map((i) => ({ kind: 'paint', targetId: angleArt(i.id, 'behind'), label: `Paint ${i.name} from behind`, category: i.place.page, estimateUsd: i.estimateUsd, ask: { kind: 'paint', asset: angleArt(i.id, 'behind') } }));
}

/** The bar along the bottom of the page, or nothing when the batch is empty. */
export function batchBarHtml(items: readonly ArtItem[], ids: readonly string[]): string {
  if (!ids.length) return '';
  const entries = batchEntries(items, ids);
  const cost = entries.reduce((n, e) => n + e.estimateUsd, 0);
  const paints = entries.length
    ? `<button type="button" data-batch="queue">Add ${entries.length} to the queue · about ${usd(cost)}</button><button type="button" class="quiet" data-batch="review">Review and paint ${entries.length}</button>`
    : '<span class="note">None of these can be painted here.</span>';
  const recolours = batchEntries(items, ids, 'x').length;
  const recolour = recolours
    ? `<span class="batch-recolour"><input type="text" class="batch-colours" maxlength="200" placeholder="New colours, like autumn reds and golds" aria-label="New colours for all of them" /><button type="button" class="quiet" data-batch="recolour">Recolour ${recolours}</button></span>`
    : '';
  const far = farSideEntries(items, ids).length;
  const behind = far ? `<button type="button" class="quiet" data-batch="behind">Paint ${far} from behind</button>` : '';
  const back = shippedBackIds(items, ids).length;
  const shipped = back ? `<button type="button" class="quiet" data-batch="shipped" title="Free: the pictures painted here stay in Versions"${restoring ? ' disabled' : ''}>${restoring ? 'Putting the shipped pictures back…' : `Use the shipped picture for ${back}`}</button>` : '';
  return `<b>${ids.length} picked</b>${paints}${recolour}${behind}${shipped}<button type="button" class="quiet" data-batch="clear">Clear</button><span class="note">Shift or Ctrl click a card to add or take it out.</span>`;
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
  const walksButton = target.closest<HTMLElement>('[data-older="walks"]');
  if (walksButton) {
    void putShippedWalksBack(JSON.parse(walksButton.dataset.walks ?? '[]') as ReturnType<typeof olderWalks>);
    return true;
  }
  const keepButton = target.closest<HTMLButtonElement>('[data-older="keep"]');
  if (keepButton) {
    void keepMine(keepButton, JSON.parse(keepButton.dataset.keep ?? '[]') as { id: string; shippedAt: number }[]);
    return true;
  }
  if (target.closest('[data-older="pick"]')) {
    // The older-repaints notice (older-notice.ts): every card older than its shipped picture.
    pickAll((artState.data?.items ?? []).filter((i) => i.shippedNewer).map((i) => i.id));
    markBatch(main);
    return true;
  }
  const act = target.closest<HTMLButtonElement>('.batch-bar [data-batch]')?.dataset.batch;
  if (act) {
    const colours = main.querySelector<HTMLInputElement>('.batch-colours')?.value.trim() ?? '';
    if (act === 'clear') picked.clear();
    else if (act === 'shipped') void putShippedBack();
    else if (act === 'recolour' && !colours) return toast('Write the new colours first.'), true;
    else void queueAll(act === 'review' || act === 'recolour' || act === 'behind', act === 'recolour' ? colours : undefined, act === 'behind');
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
async function queueAll(review: boolean, colours?: string, behind = false): Promise<void> {
  const entries = behind ? farSideEntries(artState.data?.items ?? [], batched()) : batchEntries(artState.data?.items ?? [], batched(), colours);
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

/** Puts the shipped picture back for every picked picture painted again here; each one painted here is kept in its Versions. */
async function putShippedBack(): Promise<void> {
  if (restoring) return;
  const ids = shippedBackIds(artState.data?.items ?? [], batched());
  let done = 0;
  restoring = true;
  try {
    for (const asset of ids) {
      try {
        // The picture the Owner saw when picking it: the server refuses if another was painted since.
        const seen = artState.data?.items.find((i) => i.id === asset)?.url;
        await api('art/restore', 'POST', { asset, version: 'shipped', ...(seen ? { picked: seen } : {}) });
        picked.delete(asset);
        done++;
      } catch (err) {
        toast(`${asset}: ${(err as Error).message}`);
      }
    }
  } finally {
    restoring = false;
  }
  toast(done === ids.length ? `The shipped picture is back for ${done}. Yours are kept in Versions.` : `The shipped picture is back for ${done} of ${ids.length}.`);
  artState.ctx.rerender(true);
}

/**
 * Puts the shipped walk back for each walk the notice listed (older-notice.ts);
 * each one painted here is kept in its versions, and one painted again since
 * is left alone. The walks left as they are are named, with why.
 */
async function putShippedWalksBack(walks: readonly ReturnType<typeof olderWalks>[number][]): Promise<void> {
  if (restoring || !walks.length) return;
  const left: string[] = [];
  restoring = true;
  try {
    for (const w of walks) {
      try {
        await api('art/restore-walk', 'POST', { walker: w.walker, direction: w.direction, version: 'shipped', paintedAt: w.paintedAt });
      } catch (err) {
        left.push(`${w.id}: ${(err as Error).message}`);
      }
    }
  } finally {
    restoring = false;
  }
  const done = walks.length - left.length;
  toast(left.length ? `The shipped walk is back for ${done} of ${walks.length}. Left as they are: ${left.join(' ')}` : `The shipped walk is back for ${done}. Yours are kept in their versions.`);
  artState.ctx.rerender(true);
}

/** "Keep mine": the pictures the notice listed stay as painted here, and are no longer flagged until the game ships a newer one. */
async function keepMine(button: HTMLButtonElement, older: readonly { id: string; shippedAt: number }[]): Promise<void> {
  if (button.disabled || !older.length) return;
  button.disabled = true;
  try {
    await api('art/keep-older', 'POST', { older });
    toast(`Kept ${older.length === 1 ? 'yours' : `all ${older.length} of yours`}. They are flagged again only if the game ships a newer picture of them.`);
    artState.ctx.rerender(true);
  } catch (err) {
    button.disabled = false;
    toast((err as Error).message);
  }
}
