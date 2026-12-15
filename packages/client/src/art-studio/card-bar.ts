// The bar over the Paint workspace's picture cards: how big the cards are
// (small, medium, large), and "Needs attention" to show only the cards that
// want the Owner's eye (item-card.ts needsAttention: a failed check, a
// stand-in, not painted yet, or older than the shipped picture). Both are
// kept in this browser.

import type { Workspace } from './workspaces.ts';

const SIZES = { small: 130, medium: 170, large: 240 } as const;
type CardSize = keyof typeof SIZES;
const SIZE_KEY = 'art-studio.card-size';
const NEEDS_KEY = 'art-studio.needs-attention';

function stored(): { size: CardSize; needs: boolean } {
  let size: CardSize = 'medium';
  let needs = false;
  try {
    const s = localStorage.getItem(SIZE_KEY);
    if (s && s in SIZES) size = s as CardSize;
    needs = localStorage.getItem(NEEDS_KEY) === 'yes';
  } catch {
    // Storage may be off; the defaults stand.
  }
  return { size, needs };
}

/** The bar's HTML for the Paint workspace; nothing elsewhere. */
export function cardBarHtml(space: Pick<Workspace, 'id'> | undefined): string {
  if (space?.id !== 'paint') return '';
  const { size, needs } = stored();
  const sizes = (Object.keys(SIZES) as CardSize[]).map((s) => `<button type="button" data-card-size="${s}" aria-pressed="${s === size}">${s[0]!.toUpperCase()}${s.slice(1)}</button>`).join('');
  return `<div class="card-bar"><span class="card-sizes" role="group" aria-label="Card size">${sizes}</span><label><input type="checkbox" name="needs-attention"${needs ? ' checked' : ''} /> Needs attention only</label></div>`;
}

/** Sets the cards' size and filter on the page from what is kept. */
export function applyCardBar(main: HTMLElement): void {
  const { size, needs } = stored();
  main.style.setProperty('--card-width', `${SIZES[size]}px`);
  main.dataset.needsAttention = String(needs);
}

/** Wires the bar's buttons and box on the page; true when the event was the bar's. */
export function cardBarEvent(target: HTMLElement, main: HTMLElement): boolean {
  const size = target.closest<HTMLElement>('[data-card-size]')?.dataset.cardSize;
  const box = target instanceof HTMLInputElement && target.name === 'needs-attention' ? target : undefined;
  if (!size && !box) return false;
  try {
    if (size) localStorage.setItem(SIZE_KEY, size);
    if (box) localStorage.setItem(NEEDS_KEY, box.checked ? 'yes' : 'no');
  } catch {
    // Storage may be off; it still applies until the page is drawn again.
  }
  if (size) for (const b of main.querySelectorAll('[data-card-size]')) b.setAttribute('aria-pressed', String(b === target.closest('[data-card-size]')));
  if (size) main.style.setProperty('--card-width', `${SIZES[size as CardSize]}px`);
  if (box) main.dataset.needsAttention = String(box.checked);
  return true;
}
