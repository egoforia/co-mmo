import { describe, expect, it } from 'vitest';
import { BIOME_CAMPS, CAMP_CLEAR, CREATURES, WORLD_REGIONS, generateRegion, isBlocking, type Tile } from '../src/index.ts';
import { monsterHomeAt } from '../src/world-edits/home-at.ts';

// Monster camps (camps.ts): groups of a land's monsters out in its wilds.

describe('monster camps', () => {
  it('every camp names kinds the game knows', () => {
    for (const land of Object.values(BIOME_CAMPS)) {
      for (const r of land!.recipes) for (const m of r.members) expect(CREATURES[m.kind], m.kind).toBeDefined();
    }
  });

  it('each wild land lays all its camps, away from the middle, on ground monsters can stand on', () => {
    for (const def of WORLD_REGIONS) {
      const map = generateRegion(def);
      const land = BIOME_CAMPS[def.biome];
      const camps = new Map<string, { x: number; y: number }[]>();
      for (const c of map.creatures) if (c.camp) camps.set(c.camp, [...(camps.get(c.camp) ?? []), c]);
      if (!land) {
        expect(camps.size, def.id).toBe(0);
        continue;
      }
      expect(camps.size, def.id).toBe(land.count);
      const mid = map.width / 2;
      for (const [id, members] of camps) {
        expect(members.length, id).toBeGreaterThanOrEqual(3);
        for (const m of members) {
          expect(Math.hypot(m.x - mid, m.y - mid), `${def.id} ${id}`).toBeGreaterThan(CAMP_CLEAR - 4);
          expect(isBlocking(map.tiles[Math.floor(m.y) * map.width + Math.floor(m.x)] as Tile), `${def.id} ${id}`).toBe(false);
        }
      }
    }
  });

  it('makes the wild lands about two and a half times as busy, and leaves the Sanctum alone', () => {
    const counts = Object.fromEntries(WORLD_REGIONS.map((d) => [d.id, generateRegion(d).creatures.length]));
    expect(counts.sanctum).toBeLessThan(40);
    for (const id of ['woods', 'shore', 'desert', 'frostpeak', 'mushroom-hollow']) expect(counts[id], id).toBeGreaterThan(170);
  });

  it('keeps the older monsters first, so their numbers do not move', () => {
    const map = generateRegion(WORLD_REGIONS.find((d) => d.id === 'woods')!);
    const first = map.creatures.findIndex((c) => c.camp);
    expect(first).toBeGreaterThan(0);
    expect(map.creatures.slice(first).every((c) => c.camp)).toBe(true);
  });
});

describe('a saved edit on a tile a camp now stands on', () => {
  it('finds the monster it was made for, before the camp one', () => {
    const spawn = (more: object) => ({ kind: 'thorn-wolf', name: 'Thorn Wolf', asset: 'woods-thorn-wolf', x: 5.5, y: 5.5, ...more });
    const camp = spawn({ camp: 'camp:1' });
    const laid = spawn({ spawn: 'edit-1' });
    expect(monsterHomeAt({ creatures: [camp, laid] }, 5, 5, 0)).toBe(laid);
    expect(monsterHomeAt({ creatures: [camp] }, 5, 5, 0)).toBe(camp);
  });
});
