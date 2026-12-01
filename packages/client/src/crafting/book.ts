// The Crafting book window (Crafting book v2, C): its filters, the picked
// recipe and the lean. The kit (kit-ui.ts) owns the key and hands the book
// the character; the drawing is in book-html.ts and the rules in shared
// crafting/. Filters are remembered on this computer; the search words are not.
import {
  OPEN_FILTERS,
  RECIPES,
  allRecipeFacts,
  isCraft,
  type Character,
  type GearKind,
  type MakeCount,
  type MakingMessage,
  type InventorySlot,
  type RecipeFacts,
  type RecipeFilters,
  type Stats,
  type ToolChoice,
} from '@co-mmo/shared';
import { toggleTracked } from './tracked.ts';
import { detailHtml, filtersHtml, listHtml, makingBarHtml, shownRecipes, skillsHtml, type MakingView } from './book-html.ts';

/** What the book asks of the game. */
export interface BookActions {
  /** Make a recipe `count` times; `lean` is which of the maker's people's two lifted attributes gets the larger share. */
  craft(recipe: string, lean?: keyof Stats, count?: MakeCount): void;
  /** Stop making things. */
  stopMaking(): void;
  /** The shared stash as last seen, for the "+3 in your stash" counts; crafting never takes from it. */
  stash?(): readonly InventorySlot[];
}

const SAVED = 'co-mmo.crafting-filters';

/** The filters saved on this computer, or the opening ones. */
function savedFilters(): RecipeFilters {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as Partial<RecipeFilters> | null;
    if (!raw || typeof raw !== 'object') return { ...OPEN_FILTERS };
    const show = raw.show === 'ready' || raw.show === 'almost' ? raw.show : 'all';
    return {
      show,
      ...(raw.tool && (raw.tool === 'hands' || isCraft(raw.tool)) ? { tool: raw.tool } : {}),
      ...(typeof raw.gear === 'string' ? { gear: raw.gear } : {}),
      ...(typeof raw.material === 'string' && raw.material ? { material: raw.material } : {}),
      ...(raw.sort === 'practice' ? { sort: 'practice' as const } : {}),
    };
  } catch {
    return { ...OPEN_FILTERS };
  }
}

/** The Crafting book: the craft skills, filters, recipe list and the picked recipe. */
export class CraftingBook {
  /** The attribute the player's crafted gear leans toward; the server checks it is one their people lifts. */
  private lean: keyof Stats | undefined;
  private filters: RecipeFilters = savedFilters();
  private picked: string | undefined;
  private built = false;
  /** How many to make with the next Make. */
  private count = 1;
  /** What the server says is being made now. */
  private makingNow: MakingView | undefined;
  /** The HUD line shown while making things, book open or not. */
  private readonly bar = document.getElementById('making');

  constructor(private readonly el: HTMLElement, private character: Character, private readonly actions: BookActions) {
    el.classList.add('book');
    el.addEventListener('click', (e) => this.onClick(e));
    el.addEventListener('input', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.matches('[data-search]')) this.set({ search: input.value });
      if (input.matches('[data-count]')) this.count = Math.max(1, Math.floor(Number(input.value) || 1));
    });
    this.bar?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-stop]')) actions.stopMaking();
    });
    el.addEventListener('change', (e) => {
      const select = e.target as HTMLSelectElement;
      if (select.matches('[data-material]')) this.set({ material: select.value || undefined });
    });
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

  /** Opens the book with these filters (the bag's "What can I make with this?"). */
  openWith(filters: Partial<RecipeFilters>): void {
    this.filters = { ...OPEN_FILTERS, ...filters };
    this.picked = undefined;
    this.toggle(true);
  }

  /** The server says what is being made (one item done, the next begun), or that making stopped. */
  making(m: MakingMessage): void {
    this.makingNow = m.recipe ? { recipe: m.recipe, done: m.done ?? 0, total: m.total ?? 1, ms: m.ms ?? 0, since: performance.now() } : undefined;
    if (this.bar) {
      this.bar.hidden = !this.makingNow;
      this.bar.innerHTML = this.makingNow ? makingBarHtml(this.makingNow) : '';
    }
    this.refresh();
  }

  /** The character changed (bag, levels, tools); the kit calls refresh() after. */
  setCharacter(character: Character): void {
    this.character = character;
  }

  /** Redraws when open, e.g. when wished recipes change. */
  refresh(): void {
    if (!this.el.hidden) this.render();
  }

  /** Changes some filters, remembers them, and redraws. */
  private set(change: Partial<RecipeFilters>): void {
    this.filters = { ...this.filters, ...change };
    for (const k of Object.keys(this.filters) as (keyof RecipeFilters)[]) if (this.filters[k] === undefined) delete this.filters[k];
    try {
      const { search: _, ...kept } = this.filters;
      localStorage.setItem(SAVED, JSON.stringify(kept));
    } catch {
      // A private window keeps no filters; the book still works.
    }
    this.render();
  }

  private facts(): RecipeFacts[] {
    return allRecipeFacts(this.character, this.actions.stash?.() ?? []);
  }

  /** Builds the window once (so the search box keeps its focus), then fills its parts. */
  private render(): void {
    if (!this.built) {
      this.el.innerHTML = `
        <h2>Crafting book <button type="button" class="quiet show-filters" data-show-filters aria-expanded="false">Filters</button><input type="search" data-search placeholder="Search recipes or materials" aria-label="Search recipes or materials">
          <button type="button" class="close" data-close aria-label="Close">×</button></h2>
        <div class="filters"></div>
        <div class="book-body"><nav class="skills" aria-label="Your crafts"></nav><section class="list"></section><section class="detail"></section></div>`;
      this.built = true;
    }
    const search = this.el.querySelector<HTMLInputElement>('[data-search]')!;
    if (search.value !== (this.filters.search ?? '')) search.value = this.filters.search ?? '';
    const all = this.facts();
    const shown = shownRecipes(all, this.filters);
    // The picked recipe stays picked while it is shown; otherwise the first one is.
    const picked = all.find((r) => r.id === this.picked && shown.includes(r)) ?? shown[0];
    this.part('.filters', filtersHtml(this.character, all, this.filters));
    this.part('.skills', skillsHtml(this.character, this.filters));
    this.part('.list', listHtml(shown, all.length, picked?.id, this.filters.sort === 'practice' ? 'best for practice' : 'ready first'));
    this.part('.detail', detailHtml(this.character, picked, this.lean, this.count, this.makingNow));
  }

  private part(selector: string, html: string): void {
    this.el.querySelector(selector)!.innerHTML = html;
  }

  private onClick(e: Event): void {
    const target = e.target as HTMLElement;
    const at = <K extends string>(attr: string) => target.closest<HTMLElement>(`[data-${attr}]`)?.dataset[attr] as K | undefined;
    if (target.closest('[data-close]')) return this.toggle(false);
    const filtersButton = target.closest<HTMLElement>('[data-show-filters]');
    if (filtersButton) {
      // On a phone the filters fold away so the list has room.
      filtersButton.setAttribute('aria-expanded', String(this.el.classList.toggle('filters-open')));
      return;
    }
    const show = at<RecipeFilters['show']>('show');
    if (show) return this.set({ show });
    const tool = at<ToolChoice>('tool');
    if (tool) return this.set({ tool: this.filters.tool === tool ? undefined : tool });
    const sort = at<'ready' | 'practice'>('sort');
    if (sort) return this.set({ sort: sort === 'practice' ? 'practice' : undefined });
    const track = at('track');
    if (track) {
      toggleTracked(track);
      return this.render();
    }
    const gear = at<GearKind>('gear');
    if (gear) return this.set({ gear: this.filters.gear === gear ? undefined : gear });
    if (target.closest('[data-clear]')) return this.set({ show: 'all', tool: undefined, gear: undefined, material: undefined, search: undefined, sort: undefined });
    const pick = at('pick');
    if (pick && RECIPES[pick]) {
      // A recipe the filters hide (a tool's recipe from "Where to get") clears them so it shows.
      if (!shownRecipes(this.facts(), this.filters).some((r) => r.id === pick)) this.filters = { ...OPEN_FILTERS };
      this.picked = pick;
      this.el.classList.add('picked');
      return this.render();
    }
    if (target.closest('[data-back]')) {
      this.el.classList.remove('picked');
      return;
    }
    const lean = at<keyof Stats>('lean');
    if (lean) {
      this.lean = lean;
      return this.render();
    }
    if (target.closest('[data-stop]')) return this.actions.stopMaking();
    const all = target.closest<HTMLElement>('[data-make-all]')?.dataset.makeAll;
    if (all) return this.actions.craft(all, this.lean, 'all');
    const recipe = at('recipe');
    if (recipe) this.actions.craft(recipe, this.lean, this.count);
  }
}

