import { describe, expect, it } from 'vitest';
import { LEADER_RALLY, championOf, CREATURES, regionDef } from '@co-mmo/shared';
import { damageOf, type Creature } from '../src/creature-brain.ts';
import { Region } from '../src/region.ts';

// Champions and camp leaders on the server (region/champions.ts).

const creaturesOf = (region: Region) => (region as unknown as { s: { creatures: Creature[] } }).s.creatures;

describe('champions in a land', () => {
  it('a land has Elders, each its kind as a champion, and camps led by one', () => {
    const creatures = creaturesOf(new Region(regionDef('woods')!, undefined, () => 1_000_000, () => 0.5));
    const elders = creatures.filter((c) => c.rank);
    expect(elders.length).toBeGreaterThan(3);
    for (const c of elders) expect(c.def).toEqual(championOf(CREATURES[c.kind]!));
    expect(creatures.some((c) => c.rank === 'leader')).toBe(true);
  });

  it('a camp hits harder while its leader stands', () => {
    const creatures = creaturesOf(new Region(regionDef('woods')!, undefined, () => 1_000_000, () => 0.5));
    const mate = creatures.find((c) => c.leader && !c.rank)!;
    const plain = damageOf({ ...mate, leader: undefined });
    expect(damageOf(mate)).toBe(Math.round(plain * LEADER_RALLY));
    mate.leader!.respawnAt = 5;
    expect(damageOf(mate)).toBe(plain);
  });
});
