import { describe, expect, it, vi } from 'vitest';
import { Tile } from '@co-mmo/shared';
import type { Chunk, DrawnRegion } from '../src/world-scene/types.ts';

vi.mock('phaser', () => ({ default: {} }));

const { keepChunks } = await import('../src/world-scene/keep-chunks.ts');
const { CHUNK } = await import('../src/world-scene/types.ts');

const SIZE = CHUNK * 2;

/** Just enough of a drawn land for keepChunks: its tiles, its ground and its four chunks. */
function drawn(change?: (tiles: Uint8Array, ground: number[][]) => void, biome = 'sanctum'): DrawnRegion {
  const tiles = new Uint8Array(SIZE * SIZE).fill(Tile.Ground);
  const ground = Array.from({ length: SIZE }, () => Array<number>(SIZE).fill(Tile.Ground));
  change?.(tiles, ground);
  const chunks = new Map<number, Chunk>([0, 1, 2, 3].map((i) => [i, { name: `chunk ${i}` } as unknown as Chunk]));
  return { map: { def: { id: 'sanctum', biome }, width: SIZE, height: SIZE, tiles }, ground, chunks } as unknown as DrawnRegion;
}

describe('drawing a land again', () => {
  it('keeps the chunks a change did not touch', () => {
    const old = drawn();
    // A tree planted in the chunk to the south-east.
    const fresh = drawn((tiles) => (tiles[(CHUNK + 3) * SIZE + CHUNK + 5] = Tile.Tree));
    fresh.chunks.clear();
    const [a, b, c, d] = [0, 1, 2, 3].map((i) => old.chunks.get(i));
    expect(keepChunks(old, fresh)).toBe(3);
    expect([...fresh.chunks.entries()]).toEqual([[0, a], [1, b], [2, c]]);
    // Only the touched one is left to be let go with the old drawing, and drawn anew.
    expect([...old.chunks.entries()]).toEqual([[3, d]]);
  });

  it('draws a chunk again when its ground changed under a building', () => {
    const old = drawn();
    const fresh = drawn((_, ground) => (ground[2]![CHUNK + 1] = Tile.Path));
    fresh.chunks.clear();
    expect(keepChunks(old, fresh)).toBe(3);
    expect(fresh.chunks.has(1)).toBe(false);
  });

  it('keeps nothing when the land changed biome', () => {
    const old = drawn();
    const fresh = drawn(undefined, 'desert');
    fresh.chunks.clear();
    expect(keepChunks(old, fresh)).toBe(0);
    expect(old.chunks.size).toBe(4);
  });
});
