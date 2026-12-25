import { describe, expect, it } from 'vitest';
import { CREATURES, Tile, generateRegion, regionDef, type CreatureDef, type RegionMap } from '@co-mmo/shared';
import { makeCreature, provoke, think, type Creature, type Habitat, type Prey } from '../src/creature-brain.ts';

// A camp fights as one (camps.ts): set on one of it and its mates come too.

function openMap(): RegionMap {
  const map = generateRegion(regionDef('woods')!);
  map.tiles.fill(Tile.Ground);
  Object.assign(map, { buildings: [], storeys: [], stairways: [], spots: [], npcs: [], creatures: [], landmarks: [], safe: [] });
  return map;
}

function monster(id: string, x: number, more: Partial<CreatureDef>, camp?: string): Creature {
  const def: CreatureDef = { ...CREATURES['walking-mushroom']!, active: 'always', ...more };
  const c = makeCreature(id, 'walking-mushroom', def, x, 100.5, () => 0.5);
  if (camp) c.camp = camp;
  return c;
}

describe('camps fight as one', () => {
  it('a blow on one brings its camp mates of any kind, but not a camp beside it', () => {
    const struck = monster('a', 100.5, { behavior: 'wander' }, 'camp:1');
    const mate = monster('b', 102.5, { behavior: 'guard', notice: 1 }, 'camp:1');
    const other = monster('c', 104.5, { behavior: 'wander' }, 'camp:2');
    const loner = monster('d', 101.5, { behavior: 'wander' });
    const creatures = [struck, mate, other, loner];
    provoke(struck, 'p', { creatures, now: 1000 });
    expect(struck.aggro).toBe('p');
    expect(mate.aggro).toBe('p');
    expect(other.aggro).toBeNull();
    expect(loner.aggro).toBeNull();
  });

  it('one that notices a player calls its camp, and a timid mate runs instead', () => {
    const map = openMap();
    const watcher = monster('a', 100.5, { behavior: 'guard', notice: 3 }, 'camp:1');
    const mate = monster('b', 103.5, { behavior: 'wander' }, 'camp:1');
    const shy = monster('c', 98.5, { behavior: 'timid', notice: 0.5 }, 'camp:1');
    const p: Prey = { id: 'p', x: 102, y: 100.5, floor: 0, alive: true, lit: false };
    const h: Habitat = { map, now: 1000, tick: 1, random: () => 0.5, phase: 0.5, weather: 'clear', players: [p], creatures: [watcher, mate, shy], hurt() {} };
    think(watcher, h);
    expect(watcher.aggro).toBe('p');
    expect(mate.aggro).toBe('p');
    expect(shy.fleeing).toBe('p');
  });

  it('one that runs when struck, or falls to the first blow, still brings its mates', () => {
    for (const change of [{ def: { ...CREATURES['walking-mushroom']!, behavior: 'timid' as const } }, { hp: 0 }]) {
      const struck = Object.assign(monster('a', 100.5, {}, 'camp:1'), change);
      const mate = monster('b', 102.5, { behavior: 'wander' }, 'camp:1');
      provoke(struck, 'p', { creatures: [struck, mate], now: 1000 });
      expect(mate.aggro).toBe('p');
    }
  });
});
