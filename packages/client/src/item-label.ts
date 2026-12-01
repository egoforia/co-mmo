import { ITEMS } from '@co-mmo/shared';
import { escapeHtml } from './ui.ts';
import { itemIcon } from './wished.ts';

/** An item's picture and name, coloured by rarity. */
export function itemLabel(id: string): string {
  const def = ITEMS[id];
  if (!def) return escapeHtml(id);
  return `<img src="${escapeHtml(itemIcon(def))}" alt=""><b class="rarity-${def.rarity ?? 'common'}">${escapeHtml(def.name)}</b>`;
}
