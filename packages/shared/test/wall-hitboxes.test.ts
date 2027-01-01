import { describe, expect, it } from 'vitest';
import { BUILDING_WALL_THICKNESS, PLAYER_RADIUS, WALL_THICKNESS, WORLD_REGIONS, buildingKit, building, collides, generateRegion, regionDef, standWall, touchesEdgeWall, wallBox, type RegionMap } from '../src/index.ts';
import { BELL_TOWER_STYLE } from '../src/world/bell-tower.ts';
import { TILE_BAYS, TILE_KIT } from '../src/building-kit/tile-kit/sizes.ts';

const { BAY_TILES, K, KIT_WALL_FACES, BELL_TOWER_WALL_FACES, kitWallBoxes, inKitHouseRing } = buildingKit;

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
    // The south wall's band is open across the doorway as wide as the kit draws it.
    const doorMid = house.door.x + 1;
    const southY = house.y + house.height - 1;
    const half = (K.doorW * BAY_TILES) / 2;
    expect(collides(map, doorMid, southY)).toBe(false);
    expect(collides(map, doorMid - half + PLAYER_RADIUS + 0.01, southY)).toBe(false);
    expect(collides(map, doorMid - half + PLAYER_RADIUS - 0.01, southY)).toBe(true);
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
