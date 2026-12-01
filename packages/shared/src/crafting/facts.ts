// What the Crafting book needs to know about each recipe for one character
// (Crafting book v2): its craft and tool, what kind of thing it makes, the
// materials and how many you have, and every reason you can't make it yet.
// The server still decides with cannotCraft; these facts agree with it.
import { CRAFTS, bestTool, craftLevel, isMastered, type CraftId } from '../crafts.ts';
import { RECIPES, cannotCraft, craftPractice, recipeCraft, recipeName, recipeTier, type RecipeDef, type RecipeTier } from '../kit.ts';
import type { MaterialFamily } from '../materials.ts';
import { toolPhrase } from './sources.ts';
import { ITEMS, itemCount, type Character, type EquipSlot, type InventorySlot } from '../rpg.ts';

/** What a recipe makes, as the book's Gear filter names it: a slot, a tonic, a tool, or anything else. */
export type GearKind = EquipSlot | 'tonic' | 'tool' | 'other';

/** Can make it now, one thing short, or further off. */
export type RecipeReadiness = 'ready' | 'almost' | 'locked';

/** One material a recipe needs: how many, how many in the bag, and how many in the stash as last seen. */
export interface MaterialNeed {
  item: string;
  qty: number;
  have: number;
  stash: number;
}

/** One reason a recipe can't be made now: what kind, and in plain words. */
export interface Blocker {
  kind: 'level' | 'master' | 'tool' | 'material' | 'other';
  words: string;
}

/** Everything the book shows or filters on for one recipe. */
export interface RecipeFacts {
  id: string;
  recipe: RecipeDef;
  name: string;
  /** The craft that makes it; none for things anyone can make by hand. */
  craft?: CraftId;
  gear: GearKind;
  tier: RecipeTier;
  materials: MaterialNeed[];
  families: MaterialFamily[];
  /** Each reason it can't be made now, in plain words, in the order the server checks them. */
  blockers: Blocker[];
  readiness: RecipeReadiness;
  /** The practice one make gives its craft now (a quarter when far below your level). */
  practice: number;
}

/** What kind of thing an item is, for the Gear filter. */
export function gearKind(item: string): GearKind {
  const def = ITEMS[item];
  if (def?.slot) return def.slot;
  if (def?.kind === 'consumable') return 'tonic';
  if (def?.kind === 'tool') return 'tool';
  return 'other';
}

/** True when the recipe and everything it names is still known (a wish may have been switched off). */
export function recipeKnown(r: RecipeDef): boolean {
  return !!ITEMS[r.result.item] && r.materials.every((m) => ITEMS[m.item]);
}

/**
 * The facts of one recipe for `c`. `stash` is the shared stash as last seen,
 * shown beside the bag's count only: crafting never takes from it.
 */
export function recipeFacts(c: Character, id: string, stash: readonly InventorySlot[] = []): RecipeFacts | undefined {
  const r = RECIPES[id];
  if (!r || !recipeKnown(r)) return undefined;
  const craft = recipeCraft(r);
  const materials = r.materials.map((m) => ({
    item: m.item,
    qty: m.qty,
    have: itemCount(c, m.item),
    stash: stash.reduce((n, s) => (s.item === m.item ? n + s.qty : n), 0),
  }));
  const families = [...new Set(r.materials.map((m) => ITEMS[m.item]!.material?.family).filter((f): f is MaterialFamily => !!f))];
  const blockers: Blocker[] = [];
  if (craft) {
    const name = CRAFTS[craft].name;
    const level = craftLevel(c, craft);
    if (level < r.level) blockers.push({ kind: 'level', words: `You need ${name} level ${r.level}; yours is ${level}.` });
    if (!isMastered(c, craft) && (recipeTier(r) === 'unique' || r.materials.some((m) => ITEMS[m.item]!.material?.tier === 3))) blockers.push({ kind: 'master', words: `Only a master of ${name} can make it.` });
    if (!bestTool(c, craft)) blockers.push({ kind: 'tool', words: `You need ${toolPhrase(craft)} in your bag.` });
  }
  for (const m of materials) if (m.have < m.qty) blockers.push({ kind: 'material', words: `You need ${m.qty - m.have} more ${ITEMS[m.item]!.name}.` });
  // Anything else the server would refuse (a full bag) comes from its own check.
  const server = cannotCraft(c, id);
  if (server && !blockers.length) blockers.push({ kind: 'other', words: server });
  // "Almost" is one thing short you can fetch: a tool, a material or bag room; levels and masteries take longer.
  const locked = blockers.length > 1 || blockers.some((b) => b.kind === 'level' || b.kind === 'master');
  const readiness: RecipeReadiness = !blockers.length ? 'ready' : locked ? 'locked' : 'almost';
  return { id, recipe: r, name: recipeName(id), craft, gear: gearKind(r.result.item), tier: recipeTier(r), materials, families, blockers, readiness, practice: craftPractice(c, r) };
}

/** The facts of every known recipe for `c`. */
export function allRecipeFacts(c: Character, stash: readonly InventorySlot[] = []): RecipeFacts[] {
  return Object.keys(RECIPES).map((id) => recipeFacts(c, id, stash)).filter((f): f is RecipeFacts => !!f);
}
