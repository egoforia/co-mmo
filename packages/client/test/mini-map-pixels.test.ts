import { describe, expect, it } from 'vitest';
import { Tile, WORLD_REGIONS, addStorey, generateRegion, standWall, type RegionMap } from '@co-mmo/shared';
import { BLOCKED_COLOR, landColors } from '../src/land-colors.ts';
import { PLAN_PIXELS, floorPixels, type PlanPiece } from '../src/mini-map-pixels.ts';

/** A small sanctum of open ground. */
function land(): RegionMap {
  return {
    def: { id: 'test', name: 'Test', biome: 'sanctum', seed: 1, exits: {}, at: { x: 0, y: 0 } },
    width: 16, height: 12, seed: 1, tiles: new Uint8Array(16 * 12).fill(Tile.Ground), spawn: { x: 8, y: 8 }, entries: {},
    landmarks: [], buildings: [], storeys: [], stairways: [], npcs: [], creatures: [], spots: [],
  };
}

/** The colour at a pixel inside a tile of the land (its middle unless said); undefined where it is see-through. */
function at(p: PlanPiece, x: number, y: number, dx = 2, dy = 2): string | undefined {
  const i = (((y - p.y) * PLAN_PIXELS + dy) * p.width * PLAN_PIXELS + (x - p.x) * PLAN_PIXELS + dx) * 4;
  const [r, g, b, a] = p.pixels.subarray(i, i + 4);
  return a ? `#${[r!, g!, b!].map((n) => n.toString(16).padStart(2, '0')).join('')}` : undefined;
}

const COLORS = landColors('sanctum');

describe('the mini map in pixels', () => {
  it('gives each kind of ground its one colour', () => {
    const map = land();
    const kinds: [Tile, string][] = [[Tile.Path, COLORS.path], [Tile.Bridge, COLORS.path], [Tile.Water, COLORS.water], [Tile.Tree, COLORS.tree], [Tile.Rock, COLORS.rock], [Tile.Wall, COLORS.wall], [Tile.Door, COLORS.floor], [Tile.Blocked, BLOCKED_COLOR]];
    kinds.forEach(([tile], x) => (map.tiles[3 * map.width + x] = tile));
    const [piece] = floorPixels(map, 0);
    expect(piece).toMatchObject({ x: 0, y: 0, width: 16, height: 12 });
    expect(kinds.map((_, x) => at(piece!, x, 3))).toEqual(kinds.map(([, color]) => color));
    expect(at(piece!, 0, 4)).toBe(COLORS.ground);
  });

  it('never gives a gathering spot away', () => {
    const map = land();
    map.tiles[5 * map.width + 6] = Tile.Blocked;
    map.spots.push({ id: 's', kind: 'herb', x: 6, y: 5 } as unknown as RegionMap['spots'][number]);
    expect(at(floorPixels(map, 0)[0]!, 6, 5)).toBe(COLORS.ground);
    // On a road, the road goes on.
    map.tiles[5 * map.width + 5] = map.tiles[5 * map.width + 7] = Tile.Path;
    expect(at(floorPixels(map, 0)[0]!, 6, 5)).toBe(COLORS.path);
  });

  it('draws a wall on a tile side as a thin line, on its own floor only', () => {
    const map = land();
    standWall(map, { id: 'w', floor: 0, style: 'woods-castle', height: 'full' }, 4, 4, 'north');
    standWall(map, { id: 'up', floor: 1, style: 'woods-castle', height: 'full' }, 9, 4, 'west');
    const [piece] = floorPixels(map, 0);
    expect([at(piece!, 4, 4, 0, 0), at(piece!, 4, 4, 3, 0), at(piece!, 4, 4, 0, 1)]).toEqual([COLORS.wall, COLORS.wall, COLORS.ground]);
    expect(at(piece!, 9, 4, 0, 2)).toBe(COLORS.ground);
  });

  it('shows a floor above over its own tiles, with the stairs to it marked on both floors', () => {
    const map = land();
    addStorey(map, { x: 3, y: 2, width: 6, height: 5 }, 1, 'woods-castle');
    map.stairways.push({ lower: 0, upper: 1, x: 5, y: 4, width: 1, height: 1 } as unknown as RegionMap['stairways'][number]);
    const [up] = floorPixels(map, 1);
    expect(up).toMatchObject({ x: 3, y: 2, width: 6, height: 5 });
    expect(at(up!, 5, 4)).toBe('#8ee8f5');
    expect(at(floorPixels(map, 0)[0]!, 5, 4)).toBe('#ffd359');
    expect(floorPixels(map, -1)).toEqual([]);
  });

  it('draws the walls around a floor above on all four sides', () => {
    const map = land();
    addStorey(map, { x: 3, y: 2, width: 6, height: 5 }, 1, 'woods-castle');
    map.edgeWalls = [];
    const wall = { id: 'w', floor: 1, style: 'woods-castle', height: 'full' } as const;
    standWall(map, wall, 5, 2, 'north');
    standWall(map, wall, 5, 6, 'south');
    standWall(map, wall, 3, 4, 'west');
    standWall(map, wall, 8, 4, 'east');
    const [up] = floorPixels(map, 1);
    expect([at(up!, 5, 2, 2, 0), at(up!, 5, 6, 2, 3), at(up!, 3, 4, 0, 2), at(up!, 8, 4, 3, 2)]).toEqual(Array(4).fill(COLORS.wall));
  });

  it('shows the inside of a mountain as rock', () => {
    const map = generateRegion(WORLD_REGIONS.find((r) => r.id === 'frostpeak')!);
    const tier = map.storeys.find((s) => s.mountain && s.floor === 1)!;
    const [piece] = floorPixels(map, 0);
    // The same for a tier with another on top of it.
    const next = map.storeys.find((s) => s.mountain === tier.mountain && s.floor === 2)!;
    const middle = floorPixels(map, 1).find((p) => p.x === tier.x && p.y === tier.y)!;
    expect(at(middle, next.x + (next.width >> 1), next.y + (next.height >> 1))).not.toBe(BLOCKED_COLOR);
    const colors: (string | undefined)[] = [];
    for (let y = tier.y; y < tier.y + tier.height; y++) for (let x = tier.x; x < tier.x + tier.width; x++) if (map.tiles[y * map.width + x] === Tile.Blocked) colors.push(at(piece!, x, y));
    expect(colors.length).toBeGreaterThan(100);
    expect(colors).toContain(landColors('frostpeak').rock);
    expect(colors).not.toContain(BLOCKED_COLOR);
  });

  it('draws every land of the world without a hole', () => {
    for (const def of WORLD_REGIONS) {
      const [piece] = floorPixels(generateRegion(def), 0);
      let holes = 0;
      for (let i = 3; i < piece!.pixels.length; i += 4) if (piece!.pixels[i] !== 255) holes++;
      expect(holes, def.id).toBe(0);
    }
  });
});
