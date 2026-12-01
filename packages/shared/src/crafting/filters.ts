// The Crafting book's filters (Crafting book v2): what to show, by tool, by
// gear kind, by material and by words. Filters combine; each choice can say
// how many recipes it would leave.
import type { CraftId } from '../crafts.ts';
import { ITEMS } from '../rpg.ts';
import type { GearKind, RecipeFacts, RecipeReadiness } from './facts.ts';

/** Which tool a recipe needs: a craft's tool, or bare hands for things anyone makes. */
export type ToolChoice = CraftId | 'hands';

/** The book's filters; a missing one lets everything through. */
export interface RecipeFilters {
  /** Everything, only what you can make now, or only what is one thing short. */
  show: 'all' | 'ready' | 'almost';
  tool?: ToolChoice;
  gear?: GearKind;
  /** A material item id the recipe must use. */
  material?: string;
  /** Words to find in the recipe's, result's or materials' names. */
  search?: string;
  /** Ready first (the default), or the most practice first among what you can make or nearly make. */
  sort?: 'ready' | 'practice';
}

/** The filters the book opens with: everything (the Owner chose "All"). */
export const OPEN_FILTERS: RecipeFilters = { show: 'all' };

const SHOWN: Record<RecipeFilters['show'], readonly RecipeReadiness[]> = {
  all: ['ready', 'almost', 'locked'],
  ready: ['ready'],
  almost: ['almost'],
};

const ORDER: Record<RecipeReadiness, number> = { ready: 0, almost: 1, locked: 2 };

/** Which tool `f` needs. */
export function toolOf(f: RecipeFacts): ToolChoice {
  return f.craft ?? 'hands';
}

/** True when the recipe passes every filter. */
export function passes(f: RecipeFacts, filters: RecipeFilters): boolean {
  if (!SHOWN[filters.show].includes(f.readiness)) return false;
  if (filters.tool && toolOf(f) !== filters.tool) return false;
  if (filters.gear && f.gear !== filters.gear) return false;
  if (filters.material && !f.materials.some((m) => m.item === filters.material)) return false;
  const words = filters.search?.trim().toLowerCase();
  if (words) {
    const names = [f.name, ITEMS[f.recipe.result.item]?.name ?? '', ...f.materials.map((m) => ITEMS[m.item]?.name ?? '')];
    if (!names.some((n) => n.toLowerCase().includes(words))) return false;
  }
  return true;
}

/** The recipes that pass, ready first, then (sorting by practice) the most practice, then by the level they need and name. */
export function filterRecipes(all: readonly RecipeFacts[], filters: RecipeFilters): RecipeFacts[] {
  const byPractice = filters.sort === 'practice';
  return all
    .filter((f) => passes(f, filters))
    .sort((a, b) => ORDER[a.readiness] - ORDER[b.readiness]
      || (byPractice ? b.practice - a.practice : 0)
      || a.recipe.level - b.recipe.level || a.name.localeCompare(b.name));
}

/** How many recipes would show with `filters` changed by `change`, for the count on each choice. */
export function countWith(all: readonly RecipeFacts[], filters: RecipeFilters, change: Partial<RecipeFilters>): number {
  const next = { ...filters, ...change };
  return all.reduce((n, f) => n + (passes(f, next) ? 1 : 0), 0);
}
