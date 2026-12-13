import { BELT_KEYS, BELT_SIZE, ITEMS, canBelt, type BeltMessage, type Character } from '@co-mmo/shared';
import { escapeHtml } from '../ui.ts';
import { itemIcon } from '../wished.ts';
import { listenForBeltKeys, pressBelt, type BeltKeyActions } from './belt-keys.ts';

// The belt on screen (docs/inventory.md, The belt): the pouch's three
// pockets above the ability bar, each with its key, its picture and how many
// it holds. A click uses one, as the key does; right-click puts the stack
// back in the bag. A stack dragged from the bag onto a pocket goes there
// (inventory/drag.ts). An empty pocket stays, dashed, so running out shows
// mid-fight.

/** The three pockets' HTML. */
export function beltHtml(c: Pick<Character, 'belt'>): string {
  return Array.from({ length: BELT_SIZE }, (_, i) => {
    const s = c.belt[i];
    const def = s ? ITEMS[s.item] : undefined;
    const key = BELT_KEYS[i]!;
    if (!s || !def) {
      return `<button type="button" class="belt-cell empty" data-belt="${i}" title="Belt key ${key}: drag a tonic, scroll or tool here from your bag (I)." aria-label="Belt key ${key}, empty"><kbd>${key}</kbd></button>`;
    }
    const tip = `${def.name}, ${s.qty} on your belt. ${key} or a click uses one; Shift + ${key} gives a tonic to the player you picked. Right-click puts them back in your bag.`;
    return `<button type="button" class="belt-cell" data-belt="${i}" title="${escapeHtml(tip)}" aria-label="${escapeHtml(`Belt key ${key}: ${def.name}, ${s.qty}`)}">
      <img src="${escapeHtml(itemIcon(def))}" alt=""><kbd>${key}</kbd><span class="qty">${s.qty}</span></button>`;
  }).join('');
}

/** The belt's keys and its pockets in `#belt`, for one game. */
export function setUpBelt(game: BeltKeyActions): BeltStrip {
  return new BeltStrip(document.getElementById('belt')!, game, listenForBeltKeys(game));
}

/** The pockets in `#belt`, redrawn whenever the character changes. */
export class BeltStrip {
  constructor(private readonly el: HTMLElement, private readonly game: BeltKeyActions, readonly stop: () => void) {
    // Assigned, not added: a new game makes a new strip on the same element.
    el.onclick = (e) => {
      const i = cellOf(e.target);
      if (i !== undefined) pressBelt(game, i, e.shiftKey);
    };
    el.oncontextmenu = (e) => {
      const i = cellOf(e.target);
      if (i === undefined || !game.character()?.belt[i]) return;
      e.preventDefault();
      game.send({ t: 'belt', action: 'take', key: i });
    };
  }

  /** Sends a belt change asked for by the bag (drag, menu or keys). */
  send(m: BeltMessage): void {
    this.game.send(m);
  }

  /** Shows the belt; hidden while it is empty and nothing in the bag could go on it. */
  setCharacter(c: Character): void {
    this.el.hidden = !c.belt.some(Boolean) && !c.inventory.some((s) => canBelt(s.item));
    this.el.innerHTML = beltHtml(c);
  }
}

function cellOf(target: EventTarget | null): number | undefined {
  const cell = (target as HTMLElement | null)?.closest<HTMLElement>('[data-belt]');
  return cell ? Number(cell.dataset.belt) : undefined;
}
