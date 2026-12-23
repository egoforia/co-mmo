import { describe, expect, it } from 'vitest';
import { CREATURES, TICK_RATE, Tile, generateRegion, regionDef, type CreatureDef, type RegionMap } from '@co-mmo/shared';
import { makeCreature, think, tilesTo, type Creature, type Habitat, type Prey } from '../src/creature-brain.ts';
import { SHOT_REACH, unseen } from '../src/creature-brain/roles.ts';

// Monster roles (creature-brain/roles.ts): shooters and menders keep their distance, ambushers lie unseen.

function openMap(): RegionMap {
  const map = generateRegion(regionDef('woods')!);
  map.tiles.fill(Tile.Ground);
  Object.assign(map, { buildings: [], storeys: [], stairways: [], spots: [], npcs: [], creatures: [], landmarks: [], safe: [] });
  return map;
}

function monster(more: Partial<CreatureDef>, x = 100.5): Creature {
  const def: CreatureDef = { ...CREATURES['walking-mushroom']!, behavior: 'guard', notice: 6, speed: 3, cooldown: 1, active: 'always', skills: [], ...more };
  return makeCreature('m', 'walking-mushroom', def, x, 100.5, () => 0.5);
}

/** Runs the monster for some seconds against a player standing still; returns the blows it dealt, each marked far or not. */
function fightFor(c: Creature, seconds: number, p: Prey, map = openMap()): boolean[] {
  const blows: boolean[] = [];
  for (let tick = 1; tick <= seconds * TICK_RATE; tick++) {
    const h: Habitat = { map, now: 1_000_000 + (tick * 1000) / TICK_RATE, tick, random: () => 0.5, phase: 0.5, weather: 'clear', players: [p], creatures: [c], hurt: (_c, _id, far) => blows.push(!!far) };
    think(c, h);
  }
  return blows;
}

describe('monster roles', () => {
  it('a shooter backs off to three tiles and shoots from there', () => {
    const c = monster({ role: 'shooter' });
    const p: Prey = { id: 'a', x: 102, y: 100.5, floor: 0, alive: true, lit: false };
    const blows = fightFor(c, 4, p);
    expect(tilesTo(c, p)).toBeGreaterThanOrEqual(3);
    expect(tilesTo(c, p)).toBeLessThanOrEqual(SHOT_REACH);
    expect(blows.length).toBeGreaterThan(1);
    expect(blows.every((far) => far)).toBe(true);
  });

  it('a shooter needs a clear line', () => {
    const map = openMap();
    const c = monster({ role: 'shooter' });
    const p: Prey = { id: 'a', x: 103.5, y: 100.5, floor: 0, alive: true, lit: false };
    // A wall of trees between them, but room to walk round.
    for (let y = 90; y < 112; y++) map.tiles[y * map.width + 102] = Tile.Tree;
    c.aggro = 'a';
    c.threat = { a: 1 };
    const blows = fightFor(c, 0.5, p, map);
    expect(blows).toEqual([]);
  });

  it('a mender stays four tiles back and does not trade blows from there', () => {
    const c = monster({ role: 'mender' });
    const p: Prey = { id: 'a', x: 102, y: 100.5, floor: 0, alive: true, lit: false };
    const blows = fightFor(c, 4, p);
    expect(tilesTo(c, p)).toBeGreaterThanOrEqual(4);
    expect(blows).toEqual([]);
  });

  it('an ambusher is unseen until it notices someone, then its first blows land twice as hard', () => {
    const c = monster({ role: 'ambusher', notice: 2 });
    expect(unseen(c)).toBe(true);
    const p: Prey = { id: 'a', x: 101.5, y: 100.5, floor: 0, alive: true, lit: false };
    fightFor(c, 0.1, p);
    expect(unseen(c)).toBe(false);
    expect(c.empowered?.amount).toBe(c.def.damage);
  });
});
