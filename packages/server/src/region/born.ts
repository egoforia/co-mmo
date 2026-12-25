import { CREATURES, tunedCreature, type CreatureTune, type RegionMap } from '@co-mmo/shared';
import { makeCreature, type Creature } from '../creature-brain.ts';
import { bornAs } from './champions.ts';
import { withStrength } from './monster-strength.ts';

/** What a spawn says of the monster born on it: the world editor's changes, its camp, and whether it leads it. */
export type SpawnWays = CreatureTune & { camp?: string; leads?: boolean };

/** Where it is born, and the land's dice and monster strength. */
export interface Birth {
  map: Pick<RegionMap, 'seed'>;
  random: () => number;
  strength: number;
}

/** A live monster of a kind at its home, as the world editor tuned its spawn (level, ways, hours, patrol path) when it did; none for a kind nobody knows. */
export function bornHere(id: string, kind: string, home: { x: number; y: number; floor?: number }, tune: SpawnWays | undefined, { map, random, strength }: Birth): Creature[] {
  const cdef = CREATURES[kind];
  if (!cdef) return [];
  // Now and then an Elder, and always one leading a far camp (champions.ts).
  const born = bornAs(id, map.seed, tunedCreature(cdef, tune), !!tune?.leads);
  const c = withStrength(makeCreature(id, kind, born.def, home.x, home.y, random, home.floor ?? 0, map.seed), born.def, strength);
  if (born.rank) c.rank = born.rank;
  if (tune?.route?.length) c.route = tune.route.map((s) => ({ ...s }));
  if (tune?.camp) c.camp = tune.camp;
  return [c];
}
