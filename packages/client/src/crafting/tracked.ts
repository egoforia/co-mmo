// Recipes tracked in the quest list (Crafting book v2): a pin in the book
// puts a recipe there with its materials, ticking as you gather. Kept on
// this computer; a private window keeps none and the game still works.
import { ITEMS, RECIPES, itemCount, recipeName, type Character } from '@co-mmo/shared';
import { escapeHtml } from '../ui.ts';

const KEY = 'co-mmo.crafting-tracked';
/** At most this many, so the quest list stays short. */
export const MAX_TRACKED = 3;

let tracked: string[] = load();
const listeners: (() => void)[] = [];

function load(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string').slice(0, MAX_TRACKED) : [];
  } catch {
    return [];
  }
}

/** The tracked recipes, oldest first. */
export function trackedRecipes(): readonly string[] {
  return tracked;
}

/** Tracks or stops tracking a recipe; the oldest drops off past MAX_TRACKED. True when it is now tracked. */
export function toggleTracked(id: string): boolean {
  const on = !tracked.includes(id);
  tracked = on ? [...tracked, id].slice(-MAX_TRACKED) : tracked.filter((x) => x !== id);
  try {
    localStorage.setItem(KEY, JSON.stringify(tracked));
  } catch {
    // Kept for this visit only.
  }
  for (const fn of listeners) fn();
  return on;
}

/** Calls `fn` whenever the tracked recipes change. */
export function onTrackedChange(fn: () => void): void {
  listeners.push(fn);
}

/** The quest list's rows for the tracked recipes: each one's materials, have / need. */
export function trackedRowsHtml(c: Character): string {
  return tracked
    .filter((id) => RECIPES[id] && ITEMS[RECIPES[id]!.result.item])
    .map((id) => {
      const r = RECIPES[id]!;
      const needs = r.materials
        .filter((m) => ITEMS[m.item])
        .map((m) => `${escapeHtml(ITEMS[m.item]!.name)}: ${Math.min(itemCount(c, m.item), m.qty)}/${m.qty}`)
        .join(', ');
      const ready = r.materials.every((m) => itemCount(c, m.item) >= m.qty);
      return `<li class="tracked${ready ? ' done' : ''}"><b>Make ${escapeHtml(recipeName(id))}</b><span>${needs}${ready ? ' · ready' : ''}</span></li>`;
    })
    .join('');
}
