import { describe, expect, it } from 'vitest';
import {
  Tile,
  WORLD_REGIONS,
  angleArt,
  angleOf,
  angleShown,
  artFootprint,
  fitOf,
  generateRegion,
  landmarkAt,
  nextAngle,
  turnedFootprint,
  type RegionMap,
  type TilePoint,
  type WorldEdit,
} from '../src/index.ts';

const shoreDef = WORLD_REGIONS.find((r) => r.id === 'sunlit-shore') ?? WORLD_REGIONS[0]!;
const tile = (map: RegionMap, [x, y]: TilePoint) => map.tiles[y * map.width + x] as Tile;

describe('the ways a set piece stands', () => {
  it('names each way\'s own picture and reads it back', () => {
    expect(angleArt('sea-cave-boulder', 'painted')).toBe('sea-cave-boulder');
    expect(angleArt('sea-cave-boulder', 'behind-mirrored')).toBe('sea-cave-boulder--behind-mirrored');
    expect(angleOf('sea-cave-boulder--behind-mirrored')).toEqual({ asset: 'sea-cave-boulder', angle: 'behind-mirrored' });
    expect(angleOf('sea-cave-boulder--behind')).toEqual({ asset: 'sea-cave-boulder', angle: 'behind' });
    expect(angleOf('sea-cave-boulder')).toBeUndefined();
  });

  it('swaps a footprint\'s sides only when mirrored, for the painter\'s guide too', () => {
    expect(turnedFootprint({ width: 2, height: 1 }, 'mirrored')).toEqual({ width: 1, height: 2 });
    expect(turnedFootprint({ width: 2, height: 1 }, 'behind')).toEqual({ width: 2, height: 1 });
    expect(artFootprint('sea-cave-boulder')).toEqual({ width: 2, height: 1 });
    expect(artFootprint('sea-cave-boulder--mirrored')).toEqual({ width: 1, height: 2 });
  });

  it('shows a way\'s own picture, else its partner flipped, else the picture towards us', () => {
    const none = () => false;
    expect(angleShown('b', 'mirrored', none)).toEqual({ art: 'b', flip: true });
    expect(angleShown('b', 'behind', none)).toEqual({ art: 'b', flip: false });
    expect(angleShown('b', 'behind-mirrored', none)).toEqual({ art: 'b', flip: true });
    expect(angleShown('b', 'behind-mirrored', (id) => id === 'b--behind')).toEqual({ art: 'b--behind', flip: true });
    expect(angleShown('b', 'mirrored', (id) => id === 'b--mirrored')).toEqual({ art: 'b--mirrored', flip: false });
    expect(angleShown('b', undefined, none)).toEqual({ art: 'b', flip: false });
    expect(nextAngle(undefined)).toBe('mirrored');
    expect(nextAngle('behind-mirrored')).toBe('painted');
  });

  it('gives a way\'s own picture its piece\'s fit', () => {
    expect(fitOf('no-such-piece--behind')).toBeUndefined();
  });

  it('stands a mirrored piece across its turned footprint', () => {
    const plain = generateRegion(shoreDef);
    let spot: TilePoint | undefined;
    for (let y = 6; y < plain.height - 6 && !spot; y++) {
      for (let x = 6; x < plain.width - 6 && !spot; x++) {
        let clear = true;
        for (let j = -3; j <= 3 && clear; j++) for (let i = -3; i <= 3 && clear; i++) clear = tile(plain, [x + i, y + j]) === Tile.Ground;
        if (clear) spot = [x, y];
      }
    }
    const edit: WorldEdit = { kind: 'piece', piece: 'sea-cave-boulder', at: spot!, angle: 'mirrored', id: 'p', by: 'Ego', made: 0 };
    const map = generateRegion({ ...structuredClone(shoreDef), edits: [edit] });
    expect(landmarkAt(map, spot!)).toMatchObject({ asset: 'sea-cave-boulder', angle: 'mirrored', footprint: { width: 1, height: 2 } });
    // One across and two deep, not two across.
    expect(tile(map, [spot![0], spot![1] - 1])).toBe(Tile.Blocked);
    expect(tile(map, [spot![0] + 1, spot![1]])).toBe(Tile.Ground);
  });
});
