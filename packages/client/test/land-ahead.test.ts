import { describe, expect, it } from 'vitest';
import { WORLD_REGIONS, generateRegion } from '@co-mmo/shared';
import { layOutAhead } from '../src/world-scene/land-ahead.ts';

const [def, other] = [WORLD_REGIONS[0]!, WORLD_REGIONS[1]!];
const soon = () => new Promise((r) => setTimeout(r, 5));

describe('our land laid out ahead', () => {
  it('gives the same map as laying it out when it is needed, early or late', async () => {
    const wanted = generateRegion(def).tiles;
    expect(layOutAhead(def).take(def).tiles).toEqual(wanted);
    const ahead = layOutAhead(def);
    await soon();
    expect(ahead.take(def).tiles).toEqual(wanted);
  });

  it('never hands out one map twice, nor the map of another land', async () => {
    const ahead = layOutAhead(def);
    await soon();
    const first = ahead.take(def);
    expect(ahead.take(def)).not.toBe(first);
    const moved = layOutAhead(def);
    await soon();
    expect(moved.take(other).def.id).toBe(other.id);
  });
});
