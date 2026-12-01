// The Crafting book window (C). The kit (kit-ui.ts) owns the key and hands
// the book the character; the drawing is in book-html.ts.
import type { Character, Stats } from '@co-mmo/shared';
import { bookHtml } from './book-html.ts';

/** What the book asks of the game. */
export interface BookActions {
  /** Make a recipe; `lean` is which of the maker's people's two lifted attributes gets the larger share. */
  craft(recipe: string, lean?: keyof Stats): void;
}

/** The Crafting book: shows every known recipe and sends Make. */
export class CraftingBook {
  /** The attribute the player's crafted gear leans toward; the server checks it is one their people lifts. */
  private lean: keyof Stats | undefined;

  constructor(private readonly el: HTMLElement, private character: Character, private readonly actions: BookActions) {
    el.addEventListener('click', (e) => this.onClick(e));
  }

  /** True while the book is shut. */
  get hidden(): boolean {
    return this.el.hidden;
  }

  /** Opens, shuts, or (no argument) flips the book. */
  toggle(open?: boolean): void {
    this.el.hidden = !(open ?? this.el.hidden);
    if (!this.el.hidden) this.render();
  }

  /** The character changed (bag, levels, tools); the kit calls refresh() after. */
  setCharacter(character: Character): void {
    this.character = character;
  }

  /** Redraws when open, e.g. when wished recipes change. */
  refresh(): void {
    if (!this.el.hidden) this.render();
  }

  private render(): void {
    this.el.innerHTML = bookHtml(this.character, this.lean);
  }

  private onClick(e: Event): void {
    const target = e.target as HTMLElement;
    const recipe = target.closest<HTMLElement>('[data-recipe]')?.dataset.recipe;
    const lean = target.closest<HTMLElement>('[data-lean]')?.dataset.lean as keyof Stats | undefined;
    if (lean) {
      this.lean = lean;
      this.render();
    }
    if (recipe) this.actions.craft(recipe, this.lean);
    if (target.closest('[data-close]')) this.toggle(false);
  }
}
