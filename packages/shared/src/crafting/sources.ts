// Where to get a craft's tool (Crafting book v2): who sells it and in which
// land, which recipe makes it, and whether your people start with one. All
// of it is read from the game's own data, so wished shops and recipes show
// up with nothing more to do.
import { CRAFTS, TOOL_TIERS, isHomeCraft, toolId, type CraftId, type ToolTier } from '../crafts.ts';
import { RECIPES, SHOPS } from '../kit.ts';
import { WISHED_REGIONS, WORLD_REGIONS } from '../world.ts';
import type { Character } from '../rpg.ts';

/**
 * Who stands where in the launch lands and home lands: the land's region id
 * and the person's name. The lands lay their people out in code
 * (world.ts, places.ts, home-lands/), so this list is kept by hand; a test
 * lays out every land and checks it.
 */
export const PEOPLE_LANDS: Record<string, { name: string; region: string }> = {
  'mother-elena': { name: 'Mother Elena', region: 'sanctum' },
  'brother-tolle': { name: 'Brother Tolle', region: 'sanctum' },
  'old-bramble': { name: 'Old Bramble', region: 'woods' },
  marina: { name: 'Marina the Trader', region: 'shore' },
  'sultana-zahra': { name: 'Sultana Zahra', region: 'desert' },
  ysolde: { name: 'Ysolde', region: 'frostpeak' },
  kaen: { name: 'Talon-Mason Kaen', region: 'frostpeak' },
  kip: { name: 'Kip the Spelunker', region: 'frostpeak' },
  sula: { name: 'Sula the Feather-Weaver', region: 'frostpeak' },
  'mother-morel': { name: 'Mother Morel', region: 'mushroom-hollow' },
};

/** A person's name and the land they stand in, when the game knows. */
export function whereIs(npc: string): { name: string; land?: string } | undefined {
  const known = PEOPLE_LANDS[npc];
  if (known) return { name: known.name, land: WORLD_REGIONS.find((r) => r.id === known.region)?.name };
  // A wished land keeps its one person in its definition.
  for (const def of WISHED_REGIONS.values()) if (def.wild?.npc?.id === npc) return { name: def.wild.npc.name, land: def.name };
  return undefined;
}

/** One shop that sells a tool. */
export interface ToolSeller {
  npc: string;
  name: string;
  land?: string;
  item: string;
  tier: ToolTier;
  price: number;
}

/** Every way to get a craft's tool. */
export interface ToolSources {
  craft: CraftId;
  /** Shops selling any tier of it, cheapest tier first. */
  sellers: ToolSeller[];
  /** Recipes that make it, by tier. */
  recipes: { id: string; item: string; tier: ToolTier }[];
  /** True when the character's people start with the first tier. */
  homeTool: boolean;
}

/** Where to get the tool for `craft`. `c` decides whether it is a home craft. */
export function toolSources(craft: CraftId, c?: Pick<Character, 'race'>): ToolSources {
  const tools = new Map(TOOL_TIERS.map((tier) => [toolId(craft, tier), tier]));
  const sellers: ToolSeller[] = [];
  for (const [npc, shop] of Object.entries(SHOPS)) {
    for (const s of shop.sells) {
      const tier = tools.get(s.item);
      if (!tier) continue;
      const who = whereIs(npc);
      sellers.push({ npc, name: who?.name ?? npc, land: who?.land, item: s.item, tier, price: s.price });
    }
  }
  sellers.sort((a, b) => a.tier - b.tier || a.price - b.price || a.name.localeCompare(b.name));
  const recipes = Object.entries(RECIPES)
    .filter(([, r]) => tools.has(r.result.item))
    .map(([id, r]) => ({ id, item: r.result.item, tier: tools.get(r.result.item)! }))
    .sort((a, b) => a.tier - b.tier);
  return { craft, sellers, recipes, homeTool: !!c && isHomeCraft(c, craft) };
}

/** A tool's name in a sentence, like "an axe" or "a skinning knife". */
export function toolPhrase(craft: CraftId): string {
  const tool = CRAFTS[craft].tool.toLowerCase();
  return `${/^[aeiou]/.test(tool) ? 'an' : 'a'} ${tool}`;
}
