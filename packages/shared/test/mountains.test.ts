import { describe, expect, it } from 'vitest';
import { Tile, WORLD_REGIONS, collides, floorChecks, generateRegion, storeyAt, tileAt, tunnelMouth, wallOn } from '../src/index.ts';

describe("Frostpeak's Crag Ridge, a mountain of rock tiers", () => {
  const map = generateRegion(WORLD_REGIONS.find((r) => r.id === 'frostpeak')!);
  const tiers = map.storeys.filter((s) => s.mountain === 'crag-ridge');

  it('stands in three open tiers, each on the one below', () => {
    expect([...new Set(tiers.map((s) => s.floor))].sort()).toEqual([1, 2, 3]);
    expect(tiers.every((s) => s.open)).toBe(true);
    for (const s of tiers.filter((t) => t.floor > 1)) {
      for (const [x, y] of [[s.x, s.y], [s.x + s.width - 1, s.y + s.height - 1]] as const) expect(storeyAt(map, x, y, s.floor - 1)?.mountain).toBe('crag-ridge');
    }
    expect(floorChecks(map)).toEqual([]);
  });

  it('is solid rock under its first tier, except its tunnels', () => {
    expect(collides(map, 70.5, 70.5, 0)).toBe(true);
    expect(tileAt(map, 70.5, 70.5)).toBe(Tile.Blocked);
    // The east-west tunnel and the north-south one cross it at ground level.
    for (let x = 62; x <= 87; x++) expect(collides(map, x + 0.5, 84.5, 0), `x ${x}`).toBe(false);
    for (let y = 58; y <= 111; y++) expect(collides(map, 79.5, y + 0.5, 0), `y ${y}`).toBe(false);
  });

  it('is solid rock under every higher tier, with a rock lip where it starts', () => {
    for (const s of tiers.filter((t) => t.floor > 1)) {
      for (let y = s.y; y < s.y + s.height; y++) {
        for (let x = s.x; x < s.x + s.width; x++) expect(tileAt(map, x, y, s.floor - 1), `${x},${y} floor ${s.floor - 1}`).toBe(Tile.Blocked);
      }
    }
    const lips = (map.edgeWalls ?? []).filter((w) => w.id.startsWith('crag-ridge:foot:'));
    expect(lips.length).toBeGreaterThan(0);
    expect(lips.every((w) => w.height === 'low')).toBe(true);
  });

  it('walls its tunnels in rock, and leaves them open where they come out and where they cross', () => {
    expect(wallOn(map, 70, 84, 'north')?.height).toBe('full');
    expect(wallOn(map, 70, 85, 'south')?.height).toBe('full');
    expect(wallOn(map, 79, 70, 'west')).toBeDefined();
    expect(wallOn(map, 80, 70, 'east')).toBeDefined();
    expect(wallOn(map, 79, 84, 'north')).toBeUndefined();
    expect(wallOn(map, 87, 84, 'east')).toBeUndefined();
    const first = tiers.find((s) => s.floor === 1 && s.x === 62)!;
    expect(tunnelMouth(map, first, 87, 84)).toBe(true);
    expect(tunnelMouth(map, first, 87, 90)).toBe(false);
  });

  it('has ramps up from the ground, from tier to tier, and back down on the other side', () => {
    const ramps = map.stairways.filter((s) => s.kind === 'ramp' && s.x >= 60 && s.x <= 92 && s.y >= 55 && s.y <= 112);
    expect(ramps.map((r) => r.lower).sort()).toEqual([0, 0, 1, 2]);
    const fromGround = ramps.filter((r) => r.lower === 0);
    expect(fromGround.some((r) => r.bottom.x < 76)).toBe(true);
    expect(fromGround.some((r) => r.bottom.x > 88)).toBe(true);
  });
});
