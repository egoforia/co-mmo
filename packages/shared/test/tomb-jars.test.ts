import { describe, expect, it } from 'vitest';
import { WORLD_REGIONS, generateRegion, nameThings } from '../src/index.ts';
import { pieceBox } from '../src/world/map.ts';

// The Tomb of the Sun King's two rows of canopic jars became four jars of
// their own (PR #392). Saved edits point at things by the names the layout
// gives them, and the World Editor clears the tiles a removed piece stood on,
// so the split must keep both: every other thing's name, and one tile a jar.

const desert = () => {
  const map = generateRegion(WORLD_REGIONS.find((r) => r.biome === 'mirage-desert')!);
  nameThings(map, 'gen');
  return map;
};
const jars = (map: ReturnType<typeof desert>) => map.landmarks.filter((l) => l.asset.startsWith('desert-tomb-furniture-canopic-jar'));

describe('the tomb canopic jars', () => {
  it('are four jars, each standing the way it faces the aisle', () => {
    const map = desert();
    expect(jars(map).map((l) => [l.asset.replace('desert-tomb-furniture-canopic-jar-', ''), l.angle ?? 'painted'])).toEqual([
      ['falcon', 'mirrored'],
      ['jackal', 'mirrored'],
      ['cat', 'painted'],
      ['hound', 'painted'],
    ]);
  });

  it('keep the names the two old rows and everything after them had', () => {
    const map = desert();
    const [falcon, jackal, cat, hound] = jars(map);
    const n = (id: string | undefined) => Number(id?.split(':')[2]);
    // The first jar of each pair takes its old row's name; the second has its own.
    expect(n(cat!.id)).toBe(n(falcon!.id) + 1);
    expect(jackal!.id).toBe('gen:landmark:tomb-jackal-jar');
    expect(hound!.id).toBe('gen:landmark:tomb-hound-jar');
    // So the statue after them is the next name, as before the split.
    const statue = map.landmarks[map.landmarks.indexOf(hound!) + 1]!;
    expect(statue.asset).toBe('desert-tomb-furniture-sun-statue');
    expect(n(statue.id)).toBe(n(cat!.id) + 1);
  });

  it('each block one tile of their own, the tiles the old rows blocked', () => {
    const map = desert();
    const boxes = jars(map).map(pieceBox);
    for (const b of boxes) expect([b.width, b.height]).toEqual([1, 1]);
    const [falcon, jackal, cat, hound] = boxes;
    // Old rows: two tiles wide, centred on the floor's x 2 and 12.
    expect(jackal!.left).toBe(falcon!.left + 1);
    expect(hound!.left).toBe(cat!.left + 1);
    expect(cat!.left - falcon!.left).toBe(10);
  });
});
