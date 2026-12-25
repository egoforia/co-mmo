import { describe, expect, it } from 'vitest';
import { BIOME_CAMPS, CREATURES, ITEMS, NPC_NAMES, QUESTS, WILD_KINDS, WILD_QUESTS, WORLD_REGIONS, generateRegion, skillsOf } from '../src/index.ts';

// The nine wild kinds (wild-kinds.ts): roles, drops and where they live.

describe('wild kinds', () => {
  it('every kind lives in its land, in the picture it is painted in', () => {
    const maps = WORLD_REGIONS.map((d) => generateRegion(d));
    for (const [kind, def] of Object.entries(WILD_KINDS)) {
      const homes = maps.flatMap((m) => m.creatures.filter((c) => c.kind === kind));
      expect(homes.length, kind).toBeGreaterThanOrEqual(3);
      for (const c of homes) expect({ asset: c.asset, name: c.name }).toEqual({ asset: def.art, name: def.name });
    }
  });

  it('leaves only things the game has', () => {
    for (const def of Object.values(WILD_KINDS)) for (const d of def.drops) expect(ITEMS[d.item], d.item).toBeDefined();
  });

  it('gives every mender a heal, and never a camp of menders alone', () => {
    for (const [kind, def] of Object.entries(CREATURES)) {
      if (def.role === 'mender') expect(skillsOf(kind, def).some((s) => s.effect === 'heal'), kind).toBe(true);
    }
    for (const land of Object.values(BIOME_CAMPS)) {
      for (const r of land!.recipes) expect(r.members.some((m) => CREATURES[m.kind]!.role !== 'mender')).toBe(true);
    }
  });

  it('sends players after them with hunts that can be done', () => {
    for (const [id, q] of Object.entries(WILD_QUESTS)) {
      expect(NPC_NAMES[q.giver], id).toBeDefined();
      expect(QUESTS[q.requires!], id).toBeDefined();
      expect(q.goal.kind === 'defeat' && WILD_KINDS[q.goal.creature], id).toBeTruthy();
    }
  });
});
