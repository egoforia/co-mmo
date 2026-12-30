import { describe, expect, it } from 'vitest';
import { generateRegion, regionDef } from '../src/world.ts';
import { Tile, tileAt } from '../src/world/map.ts';
import { BELL_ID, BELL_TOWER_FLOORS, BELL_TOWER_SPEC, BELL_TOWER_STYLE } from '../src/world/bell-tower.ts';
import { floorChecks } from '../src/floors.ts';
import { kitShapeProblems } from '../src/building-kit/shape-problems.ts';
import { kitHouse } from '../src/building-kit/houses.ts';

// The Sanctum's old bell tower, a building of three floors (world/bell-tower.ts).

describe('the Sanctum bell tower', () => {
  const map = generateRegion(regionDef('sanctum')!);
  const tower = map.buildings.find((b) => b.style === BELL_TOWER_STYLE)!;
  const c = Math.floor(map.width / 2);
  const [x, y] = [c - 60, c + 40];

  it('stands as a kit house where the old picture stood, with its doorway onto the road', () => {
    expect(tower).toBeDefined();
    expect(map.landmarks.some((l) => l.asset === 'sanctum-bell-tower')).toBe(false);
    expect(kitHouse(tower)?.look).toBe('old-bell-tower');
    expect(tower.door).toEqual({ x: x - 1, y: y - 1 });
    expect([tileAt(map, x - 1, y - 1), tileAt(map, x, y - 1)]).toEqual([Tile.Door, Tile.Door]);
    expect(tileAt(map, x, y)).toBe(Tile.Path);
  });

  it('has a shape of its own that holds together, its bell and lantern hung from it', () => {
    expect(kitShapeProblems(BELL_TOWER_SPEC)).toEqual([]);
  });

  it('has a floor above the hall and the belfry above that, joined by named stairs', () => {
    const inTower = map.storeys.filter((s) => s.x === tower.x && s.y === tower.y);
    expect(inTower.map((s) => s.floor).sort()).toEqual([1, 2]);
    const ways = map.stairways.filter((w) => w.x > tower.x && w.y > tower.y && w.x < tower.x + tower.width && w.y < tower.y + tower.height);
    expect(ways.map((w) => [w.lower, w.upper]).sort()).toEqual([[0, 1], [1, 2]]);
    for (const w of ways) expect(w.names).toEqual({ lower: BELL_TOWER_FLOORS[w.lower], upper: BELL_TOWER_FLOORS[w.upper] });
  });

  it('hangs the bell in the belfry, on tiles nobody walks through', () => {
    const bell = map.landmarks.find((l) => l.asset === 'sanctum-bell-tower-furniture-bell' && l.floor === 2)!;
    expect(bell.id).toBe(BELL_ID);
    for (const [dx, dy] of [[-1, -1], [0, -1], [-1, -2], [0, -2]] as const) expect(tileAt(map, bell.x + dx, bell.y + dy, 2)).toBe(Tile.Blocked);
  });

  it('brings no floor problems', () => {
    expect(floorChecks(map)).toEqual([]);
  });
});
