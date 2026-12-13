import { BELT_KEYS, GOLD, ITEMS, RECIPES, SLOT_NAMES, beltKey, canBelt, type BagMessage, type BeltMessage, type Character, type EquipSlot } from '@co-mmo/shared';
import { useWord } from './bag-html.ts';
import { BagDrag, type DragEnd } from './drag.ts';
import { gridStep, type GridMove } from './grid.ts';
import { ItemMenu, type MenuEntry, type MenuSplit } from './item-menu.ts';

// How a player handles things in the bag (inventory refactor, step 5): drag
// and drop, the item menu (right-click, a long touch, or M), and keys: the
// arrows choose a cell, Enter uses it, M opens its menu, S splits it and
// Delete drops it on the ground; Shift-click or T sends it to a docked
// shop or trade window. Q, R or F on a chosen cell puts its stack on that belt key.
// The server decides every change; this only asks.

/** What the bag's handling needs from the game. */
export interface BagInputActions {
  character(): Character;
  /** Uses, drinks, wears or reads a carried thing (the Bible opens its window). */
  use(item: string): void;
  unequip(slot: EquipSlot): void;
  bag(m: BagMessage): void;
  /** True while typing in chat, so letters are not shortcuts. */
  typing(): boolean;
  /** Moves one to the docked window: sells it to the shop, offers it in the trade or puts the stack in the stash; false when none takes it. */
  toOther?(item: string, index?: number): boolean;
  /** Opens the Crafting book on the recipes that use this thing. */
  makeWith?(item: string): void;
  /** Changes the belt's pouch (docs/inventory.md, The belt). */
  belt?(m: BeltMessage): void;
}

/** Arrow keys as grid moves; the bag leaves WASD to walking, and S to splitting. */
const ARROWS: Record<string, GridMove> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

/** True when a piece fits a worn slot: its own slot. */
function fits(item: string, slot: EquipSlot): boolean {
  return ITEMS[item]?.slot === slot;
}

/** Drag and drop, the item menu and keys for the bag window `root`. */
export class BagInput {
  private readonly menu = new ItemMenu();

  constructor(private readonly root: HTMLElement, private readonly actions: BagInputActions) {
    new BagDrag(root, {
      accepts: (from, to) => this.accepts(from, to),
      drop: (from, to) => this.drop(from, to),
      dropOut: (index) => this.dropStack(index),
      longPress: (el) => this.openMenu(el),
    });
    root.addEventListener('contextmenu', (e) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('button.cell');
      if (!el) return;
      e.preventDefault();
      this.openMenu(el);
    });
    // Shift-click sends a thing to the docked window instead of using it.
    root.addEventListener('click', (e) => {
      const cell = e.shiftKey ? (e.target as HTMLElement).closest<HTMLElement>('[data-item]') : null;
      const item = cell?.dataset.item;
      if (item && this.actions.toOther?.(item, cell.dataset.index === undefined ? undefined : Number(cell.dataset.index))) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);
    // Capturing first, so the keys the bag uses don't also walk the player.
    window.addEventListener('keydown', (e) => this.onKey(e), true);
  }

  /**
   * Redraws the window with `render`, keeping the keyboard on the same cell
   * or worn slot, since a redraw replaces every element.
   */
  keepFocus(render: () => void): void {
    const active = document.activeElement as HTMLElement | null;
    const cell = active && this.root.contains(active) ? active.closest<HTMLElement>('.cell') : null;
    const slot = cell?.dataset.slot ?? cell?.dataset.emptySlot;
    const at = cell ? [...this.root.querySelectorAll('.bag-grid > .cell')].indexOf(cell) : -1;
    render();
    if (!cell) return;
    const again = slot
      ? this.root.querySelector<HTMLElement>(`[data-slot="${slot}"], [data-empty-slot="${slot}"]`)
      : this.root.querySelectorAll<HTMLElement>('.bag-grid > .cell')[at];
    again?.focus();
  }

  /** Whether a drag from `from` may end on `to`. */
  private accepts(from: DragEnd, to: DragEnd): boolean {
    const c = this.actions.character();
    if ('belt' in from) return false;
    if ('index' in from) {
      if ('belt' in to) return canBelt(c.inventory[from.index]?.item ?? '');
      if ('index' in to) return to.index !== from.index;
      const item = c.inventory[from.index]?.item;
      return !!item && fits(item, to.slot);
    }
    return 'index' in to;
  }

  /** Puts the bag's stack at `from` on belt key `key`. */
  private toBelt(from: number, key: number): void {
    this.actions.belt?.({ t: 'belt', action: 'put', from, key });
  }

  private drop(from: DragEnd, to: DragEnd): void {
    if (!this.accepts(from, to)) return;
    const c = this.actions.character();
    if ('index' in from && 'belt' in to) this.toBelt(from.index, to.belt);
    else if ('belt' in from || 'belt' in to) return;
    else if ('index' in from && 'index' in to) this.actions.bag({ t: 'bag', action: 'move', from: from.index, to: to.index });
    else if ('index' in from) this.actions.use(c.inventory[from.index]!.item);
    else this.actions.unequip(from.slot);
  }

  /** Opens the item menu for a cell or worn slot; `splitFirst` puts the focus on Split. */
  private openMenu(el: HTMLElement, splitFirst = false): void {
    const c = this.actions.character();
    const slot = el.dataset.slot as EquipSlot | undefined;
    if (slot) {
      const worn = c.equipment[slot];
      if (!worn) return;
      this.menu.show(el.getBoundingClientRect(), ITEMS[worn]?.name ?? SLOT_NAMES[slot], [{ label: 'Take off', run: () => this.actions.unequip(slot) }]);
      return;
    }
    const index = Number(el.dataset.index);
    const stack = c.inventory[index];
    if (!stack) return;
    const entries: MenuEntry[] = [];
    const use = useWord(stack.item);
    if (use) entries.push({ label: use, run: () => this.actions.use(stack.item) });
    if (this.actions.belt && canBelt(stack.item)) entries.push(...this.beltEntries(index));
    if (!ITEMS[stack.item]?.bound) entries.push({ label: stack.qty > 1 ? `Drop all ${stack.qty}` : 'Drop', run: () => this.dropStack(index) });
    // A thing some recipe uses: the Crafting book can show what it makes.
    if (this.actions.makeWith && Object.values(RECIPES).some((r) => r.materials.some((m) => m.item === stack.item))) {
      entries.push({ label: 'What can I make with this?', run: () => this.actions.makeWith!(stack.item) });
    }
    entries.push({ label: 'Sort the bag', run: () => this.actions.bag({ t: 'bag', action: 'sort' }) });
    const split: MenuSplit | undefined = stack.qty > 1 && stack.item !== GOLD
      ? { qty: stack.qty, run: (qty) => this.actions.bag({ t: 'bag', action: 'split', from: index, qty }) }
      : undefined;
    this.menu.show(el.getBoundingClientRect(), ITEMS[stack.item]?.name ?? stack.item, entries, split, splitFirst && !!split);
  }

  /** The item menu's belt lines for a stack: put it on each key, saying what it tops up or swaps out. */
  private beltEntries(index: number): MenuEntry[] {
    const c = this.actions.character();
    const item = c.inventory[index]!.item;
    return BELT_KEYS.map((key, i) => {
      const there = c.belt[i];
      const note = !there ? '' : there.item === item ? ' (add to it)' : ` (instead of ${ITEMS[there.item]?.name ?? 'what is there'})`;
      return { label: `Put on belt key ${key}${note}`, run: () => this.toBelt(index, i) };
    });
  }

  /** Drops the whole stack in a cell at the player's feet, as a pile anyone may take for ten minutes. */
  private dropStack(index: number): void {
    const stack = this.actions.character().inventory[index];
    if (stack) this.actions.bag({ t: 'bag', action: 'drop', from: index });
  }

  private onKey(e: KeyboardEvent): void {
    if (this.root.hidden || this.menu.open || this.actions.typing() || e.ctrlKey || e.metaKey || e.altKey) return;
    const cells = [...this.root.querySelectorAll<HTMLElement>('.bag-grid > .cell')];
    const chosen = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.cell');
    const inBag = !!chosen && this.root.contains(chosen);
    const move = ARROWS[e.key];
    if (move && cells.length) {
      e.preventDefault();
      e.stopPropagation();
      const at = inBag ? cells.indexOf(chosen) : -1;
      const next = at < 0 ? 0 : gridStep(cells.map((x) => x.offsetTop), at, move);
      cells[next]?.focus();
      return;
    }
    if (!inBag || chosen.tagName !== 'BUTTON') return;
    const key = e.key.toLowerCase();
    const belt = beltKey(e.code);
    if (belt !== undefined && chosen.dataset.index !== undefined && this.actions.belt) {
      // Q, R or F on a chosen tonic puts it there, instead of drinking from the belt.
      e.preventDefault();
      e.stopPropagation();
      if (canBelt(chosen.dataset.item ?? '')) this.toBelt(Number(chosen.dataset.index), belt);
    } else if (key === 't' && chosen.dataset.item) {
      e.preventDefault();
      e.stopPropagation();
      this.actions.toOther?.(chosen.dataset.item, chosen.dataset.index === undefined ? undefined : Number(chosen.dataset.index));
    } else if (key === 'delete' && chosen.dataset.index !== undefined) {
      e.preventDefault();
      e.stopPropagation();
      this.dropStack(Number(chosen.dataset.index));
    } else if (key === 'm' || key === 's') {
      e.preventDefault();
      e.stopPropagation();
      this.openMenu(chosen, key === 's');
    }
  }
}
