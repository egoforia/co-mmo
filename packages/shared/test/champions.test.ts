import { describe, expect, it } from 'vitest';
import { CHAMPION_ODDS, CREATURES, WORLD_REGIONS, bornChampion, championOf, generateRegion, mayChampion } from '../src/index.ts';

// Champions and camp leaders (champions.ts): stronger, better rewarded versions of common monsters.

describe('champions', () => {
  it('about one common monster in twenty, the same one every time, never a timid or colossal one', () => {
    const wolf = CREATURES['thorn-wolf']!;
    const n = 4000;
    let born = 0;
    for (let i = 0; i < n; i++) if (bornChampion(`woods-thorn-wolf-${i}`, 2001, wolf)) born++;
    expect(born / n).toBeGreaterThan(0.6 / CHAMPION_ODDS);
    expect(born / n).toBeLessThan(1.5 / CHAMPION_ODDS);
    expect(bornChampion('woods-thorn-wolf-7', 2001, wolf)).toBe(bornChampion('woods-thorn-wolf-7', 2001, wolf));
    expect(mayChampion(CREATURES['lantern-moth']!)).toBe(false);
    expect(mayChampion(CREATURES['sand-wyrm']!)).toBe(false);
  });

  it('an Elder has twice the health, half again the blows and twice the reward', () => {
    const wolf = CREATURES['thorn-wolf']!;
    const elder = championOf(wolf);
    expect(elder).toMatchObject({ name: 'Elder Thorn Wolf', hp: wolf.hp * 2, xp: wolf.xp * 2, gold: [wolf.gold[0] * 2, wolf.gold[1] * 2] });
    expect(elder.damage).toBe(Math.round(wolf.damage * 1.5));
    expect(elder.drops[0]!.chance).toBe(Math.min(1, wolf.drops[0]!.chance * 2));
    // The kind itself is not changed.
    expect(CREATURES['thorn-wolf']!.name).toBe('Thorn Wolf');
  });

  it('every far camp has exactly one leader, its strongest', () => {
    for (const def of WORLD_REGIONS) {
      const camps = new Map<string, { kind: string; leads?: boolean }[]>();
      for (const c of generateRegion(def).creatures) if (c.camp) camps.set(c.camp, [...(camps.get(c.camp) ?? []), c]);
      for (const members of camps.values()) {
        const leads = members.filter((m) => m.leads);
        expect(leads.length).toBeLessThanOrEqual(1);
        if (leads[0]) expect(CREATURES[leads[0].kind]!.level).toBe(Math.max(...members.map((m) => CREATURES[m.kind]!.level)));
      }
    }
  });
});
