import { afterEach, describe, expect, it } from 'vitest';
import {
  OPEN_FILTERS,
  PEOPLE_LANDS,
  RECIPES,
  SHOPS,
  WORLD_REGIONS,
  addItem,
  allRecipeFacts,
  cannotCraft,
  countWith,
  filterRecipes,
  generateRegion,
  materialSourceWords,
  newCharacter,
  practiceIsLow,
  qualityRange,
  recipePractice,
  recipeFacts,
  toolId,
  toolSources,
  whereIs,
  type Character,
} from '../src/index.ts';

/** A Cervid with a sickle, an axe and some sage and oak in the bag. */
function cervid(): Character {
  const c = newCharacter();
  c.race = 'cervid';
  addItem(c, toolId('herbalism', 1));
  addItem(c, toolId('woodcarving', 1));
  for (const f of allRecipeFacts(c)) for (const m of f.materials) if (f.craft === 'herbalism') addItem(c, m.item, m.qty);
  return c;
}

describe('crafting book facts', () => {
  it('call a recipe ready exactly when the server would make it', () => {
    for (const c of [newCharacter(), cervid()]) {
      for (const f of allRecipeFacts(c)) {
        expect(f.readiness === 'ready', f.id).toBe(cannotCraft(c, f.id) === undefined);
        if (f.readiness !== 'ready') expect(f.blockers.length, f.id).toBeGreaterThan(0);
      }
    }
  });

  it('say what kind of thing a recipe makes, its materials and the stash count', () => {
    const c = newCharacter();
    const f = recipeFacts(c, 'pelt-cloak', [{ item: 'wolf-pelt', qty: 3 }])!;
    expect(f).toMatchObject({ craft: 'leatherwork', gear: 'cloak', materials: [{ item: 'wolf-pelt', qty: 4, have: 0, stash: 3 }] });
    expect(f.families).toContain('hide');
    expect(f.readiness).toBe('locked');
  });

  it('call one missing thing "almost" but a missing level "locked"', () => {
    const c = cervid();
    const herbal = allRecipeFacts(c).filter((f) => f.craft === 'herbalism' && f.recipe.level <= 3);
    expect(herbal.some((f) => f.readiness === 'ready')).toBe(true);
    // Take the sickle away: each ready herbal recipe is now one tool short.
    c.inventory = c.inventory.filter((s) => s.item !== toolId('herbalism', 1));
    const after = recipeFacts(c, herbal.find((f) => f.readiness === 'ready')!.id)!;
    expect(after.readiness).toBe('almost');
    expect(after.blockers).toEqual([{ kind: 'tool', words: 'You need a sickle in your bag.' }]);
    const high = allRecipeFacts(c).find((f) => f.craft === 'smithing' && f.recipe.level > 5)!;
    expect(high.readiness).toBe('locked');
  });
});

describe('crafting book filters', () => {
  const c = cervid();
  const all = allRecipeFacts(c);

  it('open on everything, ready first', () => {
    const shown = filterRecipes(all, OPEN_FILTERS);
    expect(shown).toHaveLength(all.length);
    const order = shown.map((f) => ({ ready: 0, almost: 1, locked: 2 })[f.readiness]);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('filter by tool, gear, material, words and what you can make', () => {
    expect(filterRecipes(all, { show: 'all', tool: 'leatherwork' }).every((f) => f.craft === 'leatherwork')).toBe(true);
    expect(filterRecipes(all, { show: 'all', gear: 'feet' }).every((f) => f.gear === 'feet')).toBe(true);
    expect(filterRecipes(all, { show: 'all', material: 'wolf-pelt' }).map((f) => f.id)).toContain('pelt-cloak');
    expect(filterRecipes(all, { show: 'all', search: 'PELT' }).map((f) => f.id)).toContain('pelt-cloak');
    expect(filterRecipes(all, { show: 'ready' }).every((f) => f.readiness === 'ready')).toBe(true);
    expect(filterRecipes(all, { show: 'almost' }).every((f) => f.readiness === 'almost')).toBe(true);
    expect(filterRecipes(all, { show: 'all', tool: 'leatherwork', gear: 'cloak' }).length).toBe(countWith(all, { show: 'all', tool: 'leatherwork' }, { gear: 'cloak' }));
  });
});

describe('where to get a tool', () => {
  const sells = SHOPS['test-tinker'];
  const recipe = RECIPES['test-axe'];
  afterEach(() => {
    if (sells) SHOPS['test-tinker'] = sells; else delete SHOPS['test-tinker'];
    if (recipe) RECIPES['test-axe'] = recipe; else delete RECIPES['test-axe'];
  });

  it('names the master and their land, the recipe that makes it, and a home tool', () => {
    const c = newCharacter();
    c.race = 'cervid';
    const axe = toolSources('woodcarving', c);
    expect(axe.sellers).toContainEqual(expect.objectContaining({ npc: 'mother-morel', name: 'Mother Morel', land: 'Mushroom Hollow', tier: 1 }));
    expect(axe.recipes.map((r) => r.tier)).toContain(3);
    expect(axe.homeTool).toBe(true);
    expect(toolSources('smithing', c).homeTool).toBe(false);
  });

  it('shows a wished shop and a wished recipe with nothing more to do', () => {
    SHOPS['test-tinker'] = { sells: [{ item: toolId('woodcarving', 2), price: 99 }], teaches: [], buys: false };
    RECIPES['test-axe'] = { materials: [{ item: 'wolf-pelt', qty: 1 }], result: { item: toolId('woodcarving', 1), qty: 1 }, level: 1 };
    const axe = toolSources('woodcarving');
    expect(axe.sellers).toContainEqual(expect.objectContaining({ npc: 'test-tinker', name: 'test-tinker', price: 99, tier: 2 }));
    expect(axe.recipes.map((r) => r.id)).toContain('test-axe');
  });

  it('knows where everyone who sells tools stands, as the lands lay them out', () => {
    const stands = new Map<string, { name: string; region: string }>();
    for (const def of WORLD_REGIONS) for (const n of generateRegion(def).npcs) stands.set(n.id, { name: n.name, region: def.id });
    for (const [npc, at] of Object.entries(PEOPLE_LANDS)) expect(stands.get(npc), npc).toEqual(at);
    const toolSellers = Object.entries(SHOPS).filter(([, s]) => s.sells.some((x) => x.item.startsWith('tool-'))).map(([id]) => id);
    for (const npc of toolSellers) expect(whereIs(npc)?.land, npc).toBeTruthy();
  });
});

describe('crafting book extras', () => {
  it('says where a material comes from', () => {
    expect(materialSourceWords('temple-sage')).toBe('Gathered at the Sage Bush in the Sanctum.');
    expect(materialSourceWords('wolf-pelt')).toMatch(/^Dropped by Thorn Wolf in /);
    expect(materialSourceWords('heartwood')).toMatch(/^Gathered at the Old Oak Stump in Whispering Woods; dropped by Bark Golem\.$/);
  });

  it('gives the practice and quality range the server would', () => {
    const c = cervid();
    const tonic = recipeFacts(c, 'sage-tonic')!;
    expect(tonic.practice).toBe(recipePractice(c, 'sage-tonic'));
    const [low, high] = qualityRange(c, 'pelt-cloak')!;
    expect(low).toBeLessThan(high);
    c.crafts = { ...c.crafts, herbalism: { level: 10, xp: 0 } };
    expect(practiceIsLow(c, 'sage-tonic')).toBe(true);
  });

  it('sorts the most practice first among the ready ones', () => {
    const c = cervid();
    const shown = filterRecipes(allRecipeFacts(c), { show: 'ready', sort: 'practice' });
    const xp = shown.map((f) => f.practice);
    expect(xp).toEqual([...xp].sort((a, b) => b - a));
  });
});
