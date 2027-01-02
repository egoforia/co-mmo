import { describe, expect, it } from 'vitest';
import { walkOn, BUILDING_WALL_THICKNESS, PLAYER_RADIUS, WALL_THICKNESS, WORLD_REGIONS, buildingKit, building, collides, generateRegion, regionDef, standWall, touchesEdgeWall, wallBox, type RegionMap } from '../src/index.ts';
import { BELL_TOWER_STYLE } from '../src/world/bell-tower.ts';
import { TILE_BAYS, TILE_KIT } from '../src/building-kit/tile-kit/sizes.ts';

const { BAY_TILES, K, KIT_WALL_FACES, BELL_TOWER_WALL_FACES, kitHouse, kitWallBoxes, inKitHouseRing } = buildingKit;

// A wall's hitbox is the wall as drawn (egoforia 2026-12-31): a kit house's
// walls stop bodies on the floor's edges, as thick as they are drawn, not in
// the whole ring of wall tiles; a building drawn tile by tile stops them
// across its pieces' thickness; a wall on its own stays the Wall tool's 1/8.

/** An empty map to build on. */
function blank(size = 64): RegionMap {
  const base = generateRegion(WORLD_REGIONS[0]!);
  return { ...base, width: size, height: size, tiles: new Uint8Array(size * size), landmarks: [], buildings: [], storeys: [], stairways: [], edgeWalls: [] };
}

describe('wall hitboxes match the walls as drawn', () => {
  it('makes a building\'s tile walls as thick as their pieces, and leaves a wall on its own at 1/8', () => {
    expect(BUILDING_WALL_THICKNESS).toBeCloseTo(TILE_KIT.t / TILE_BAYS, 9);
    expect(BUILDING_WALL_THICKNESS).toBeCloseTo(K.t * BAY_TILES, 9);
    expect(wallBox({ x: 4, y: 7, along: 'h', building: 'b1' })).toEqual({ x: 4, y: 7 - BUILDING_WALL_THICKNESS / 2, w: 1, h: BUILDING_WALL_THICKNESS });
    expect(wallBox({ x: 4, y: 7, along: 'h' }).h).toBe(WALL_THICKNESS);
    const map = blank();
    standWall(map, { id: 'a', floor: 0, style: 'sanctum-arcanum', height: 'full', building: 'b1' }, 10, 10, 'north');
    standWall(map, { id: 'b', floor: 0, style: 'sanctum-arcanum', height: 'full' }, 20, 10, 'north');
    // Just outside each band: the building's is wider.
    const gap = (half: number) => 10 + PLAYER_RADIUS + half;
    expect(touchesEdgeWall(map, 10.5, gap(BUILDING_WALL_THICKNESS / 2) - 0.01, 0, PLAYER_RADIUS)).toBe(true);
    expect(touchesEdgeWall(map, 10.5, gap(BUILDING_WALL_THICKNESS / 2) + 0.01, 0, PLAYER_RADIUS)).toBe(false);
    expect(touchesEdgeWall(map, 20.5, gap(WALL_THICKNESS / 2) + 0.01, 0, PLAYER_RADIUS)).toBe(false);
  });

  it('stops bodies at a kit house\'s drawn walls, not a tile out in its ring', () => {
    const map = blank();
    const house = building(map, 10, 10, 6, 4, 'sanctum-arcanum');
    map.buildings.push(house);
    const out = KIT_WALL_FACES.out * BAY_TILES;
    const inside = KIT_WALL_FACES.in * BAY_TILES;
    expect(out + inside).toBeCloseTo(K.t * BAY_TILES, 9);
    const floorLeft = house.x + 1;
    const y = house.y + 2.5;
    expect(inKitHouseRing(map, house.x, house.y + 2)).toBe(true);
    // From outside, right up to the wall's outer face, inside the ring's tile.
    expect(collides(map, floorLeft - out - PLAYER_RADIUS - 0.01, y)).toBe(false);
    expect(collides(map, floorLeft - out - PLAYER_RADIUS + 0.01, y)).toBe(true);
    // From inside, up to its inner face.
    expect(collides(map, floorLeft + inside + PLAYER_RADIUS + 0.01, y)).toBe(false);
    expect(collides(map, floorLeft + inside + PLAYER_RADIUS - 0.01, y)).toBe(true);
    // The south wall's band is open across both door tiles, so walking north up either tile's middle goes in.
    const southY = house.y + house.height - 1;
    for (const x of [house.door.x + 0.5, house.door.x + 1.5]) {
      for (let y2 = southY + 1.5; y2 >= southY - 1.5; y2 -= 0.05) expect(collides(map, x, y2), `${x}, ${y2}`).toBe(false);
    }
    expect(collides(map, house.door.x - PLAYER_RADIUS + 0.01, southY)).toBe(true);
    // Corners are closed.
    expect(collides(map, floorLeft, house.y + 1)).toBe(true);
  });

  it('boxes every side of a kit house, its doorway left open', () => {
    const map = blank();
    const house = building(map, 10, 10, 6, 4, 'sanctum-arcanum');
    map.buildings.push(house);
    const boxes = kitWallBoxes(map, house);
    const thick = K.t * BAY_TILES;
    for (const b of boxes) expect(Math.min(b.w, b.h)).toBeCloseTo(thick, 9);
    // West, east, north whole; south in two either side of the door.
    expect(boxes).toHaveLength(5);
    // A floor the house has no storey on (a cellar reaching under it) gets none.
    expect(kitWallBoxes(map, house, -1)).toEqual([]);
  });

  it('stops bodies at the bell tower\'s walls on every floor, its stair landings clear of them', () => {
    const map = generateRegion(regionDef('sanctum')!);
    const tower = map.buildings.find((b) => b.style === BELL_TOWER_STYLE)!;
    const out = BELL_TOWER_WALL_FACES.out * BAY_TILES;
    const inside = BELL_TOWER_WALL_FACES.in * BAY_TILES;
    const left = tower.x + 1;
    const y = tower.y + 3.5;
    for (const floor of [0, 1, 2]) {
      expect(kitWallBoxes(map, tower, floor).length, `floor ${floor}`).toBeGreaterThan(0);
    }
    for (const w of map.stairways.filter((s) => s.x > tower.x && s.y > tower.y && s.x < tower.x + tower.width && s.y < tower.y + tower.height)) {
      expect(collides(map, w.bottom.x, w.bottom.y, w.lower)).toBe(false);
      expect(collides(map, w.top.x, w.top.y, w.upper)).toBe(false);
      expect(w.top).not.toEqual(w.bottom);
    }
    expect(collides(map, left - out - PLAYER_RADIUS - 0.01, y)).toBe(false);
    expect(collides(map, left + inside + PLAYER_RADIUS + 0.01, y)).toBe(false);
    expect(collides(map, left + inside + PLAYER_RADIUS - 0.01, y)).toBe(true);
  });
});

describe('kit house walls on floors above the ground', () => {
  it('keeps past the walls solid upstairs, where there is no ground to stand on', () => {
    const map = generateRegion(regionDef('sanctum')!);
    const tower = map.buildings.find((b) => b.style === BELL_TOWER_STYLE)!;
    const y = tower.y + 3.5;
    // Outside the west wall: open ground on the ground floor, thin air above.
    expect(collides(map, tower.x + 0.3, y, 0)).toBe(false);
    expect(collides(map, tower.x + 0.3, y, 1)).toBe(true);
    expect(buildingKit.inKitHouseRing(map, tower.x, tower.y + 3, 1)).toBe(false);
  });
});

describe('kit house towers', () => {
  it('keeps every corner tower solid, where the ring tiles under it no longer block', () => {
    const map = generateRegion(regionDef('sanctum')!);
    const withTowers = map.buildings.filter((b) => kitHouse(b)?.spec.towers?.length);
    expect(withTowers.length).toBeGreaterThan(0);
    for (const b of withTowers) {
      const house = kitHouse(b)!;
      const { left, top, right, bottom } = house.floor;
      const corners: Record<string, [number, number]> = { 'front-left': [right, bottom], 'front-right': [right, top], 'back-left': [left, bottom], 'back-right': [left, top] };
      for (const t of house.spec.towers!) {
        const [cx, cy] = corners[t.corner]!;
        // The ring's corner tile, just outside the floor's corner, is inside the tower.
        const x = cx < left + 1 ? cx - 0.5 : cx + 0.5;
        const y = cy < top + 1 ? cy - 0.5 : cy + 0.5;
        expect(collides(map, x, y), `${b.style} ${t.corner}`).toBe(true);
      }
    }
  });

  it('keeps a big tower\'s hitbox to its building\'s tiles, where the land lets things stand past them', () => {
    const map = generateRegion(regionDef('woods')!);
    const castle = map.buildings.find((b) => (kitHouse(b)?.spec.towers ?? []).some((t) => (t.size ?? 1) > 1))!;
    expect(castle).toBeDefined();
    for (const box of kitWallBoxes(map, castle)) {
      expect(box.x).toBeGreaterThanOrEqual(castle.x);
      expect(box.y).toBeGreaterThanOrEqual(castle.y);
      expect(box.x + box.w).toBeLessThanOrEqual(castle.x + castle.width);
      expect(box.y + box.h).toBeLessThanOrEqual(castle.y + castle.height);
    }
  });

  it('puts no wall bands on another storey that only reaches over a house', () => {
    const map = generateRegion(regionDef('sanctum')!);
    for (const b of map.buildings) {
      for (const s of map.storeys) {
        const own = s.x === b.x && s.y === b.y && s.width === b.width && s.height === b.height;
        if (!own) expect(kitWallBoxes(map, b, s.floor).length === 0 || map.storeys.some((o) => o.floor === s.floor && o.x === b.x && o.y === b.y && o.width === b.width && o.height === b.height)).toBe(true);
      }
    }
  });
});

describe('walking through a kit house doorway', () => {
  it('goes in and out up the middle of either door tile, tick by tick, never wedged', () => {
    const map = blank();
    const house = building(map, 10, 10, 6, 4, 'sanctum-arcanum');
    map.buildings.push(house);
    const southY = house.y + house.height - 1;
    for (const x of [house.door.x + 0.5, house.door.x + 1.5]) {
      let at = { x, y: southY + 1.5, floor: 0 };
      const walk = (dy: number, until: (y: number) => boolean) => {
        for (let tick = 0; tick < 200 && !until(at.y); tick++) {
          at = walkOn(map, at, 0, dy);
          // What the server's unsticking looks at each tick (region/upkeep.ts).
          expect(collides(map, at.x, at.y, at.floor), `${at.x}, ${at.y}`).toBe(false);
        }
      };
      walk(-1, (y) => y <= southY - 1.5);
      expect(at.y, `in at ${x}`).toBeLessThanOrEqual(southY - 1.5);
      walk(1, (y) => y >= southY + 1.5);
      expect(at.y, `out at ${x}`).toBeGreaterThanOrEqual(southY + 1.5);
    }
  });
});
