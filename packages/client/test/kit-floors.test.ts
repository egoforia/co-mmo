import { describe, expect, it, vi } from 'vitest';
import { Tile, generateRegion, regionDef, type RegionMap, type Storey } from '@co-mmo/shared';
import type { HouseArt, KnownHouse } from '../src/kit-house-view.ts';
import type { BuildingView, DrawnRegion } from '../src/world-scene/types.ts';

vi.mock('phaser', () => ({ default: {} }));

const { standKitFloors } = await import('../src/world-scene/kit-floors.ts');
const { fillsHouse, liftAt, tileSeen } = await import('../src/world-scene/floor-height.ts');
const { HOUSE_RETRY_MS } = await import('../src/world-scene/types.ts');
const { PROJECTION } = await import('../src/projection.ts');
const { floorLift } = await import('../src/world-scene/depth.ts');

/** Just enough of a picture standing in a scene. */
function picture(data: Record<string, unknown> = {}) {
  const o = {
    active: true,
    y: 0,
    depth: 0,
    texture: '',
    getData: (k: string) => data[k],
    setData: (k: string, v: unknown) => ((data[k] = v), o),
    destroy: () => { o.active = false; },
    setDepth: (d: number) => ((o.depth = d), o),
    setOrigin: () => o,
    setScale: () => o,
    setCrop: () => o,
    setVisible: () => o,
    setLighting: () => o,
  };
  return o;
}

const map: RegionMap = generateRegion(regionDef('sanctum')!);
const tower = map.buildings.find((b) => b.style === 'sanctum-bell-tower')!;
const ringers = map.storeys.find((s) => s.floor === 1 && s.style === tower.style)!;

describe('the height of floors', () => {
  it('is the house\'s own storey height inside a kit house drawn storey by storey, and the land\'s elsewhere', () => {
    // The tower's floors lie at its painted string courses; a storey of the kit is 313 pixels, where the land's floors rise 160.
    expect([1, 2].map((f) => liftAt(map, tower.x + 2, tower.y + 2, f))).toEqual([412, 774]);
    const cathedral = map.buildings.find((b) => b.style === 'sanctum-cathedral')!;
    expect(liftAt(map, cathedral.x + 2, cathedral.y + 2, 1)).toBe(323);
    expect(liftAt(map, tower.x + 2, tower.y + 2, 0)).toBe(0);
    expect(liftAt(map, tower.x - 3, tower.y, 1)).toBe(floorLift(1));
    const inn = map.buildings.find((b) => b.style === 'sanctum-inn')!;
    expect(liftAt(map, inn.x + 2, inn.y + 2, 1), 'its floor is another shape').toBe(floorLift(1));
  });

  it('is one height all over a storey: one beside the house or reaching past its walls keeps the land\'s', () => {
    const terrace = (x: number, width: number): Storey => ({ ...ringers, x, y: tower.y + 1, width, height: 3, floor: 3, open: true, tiles: new Uint8Array(width * 3).fill(Tile.Floor) });
    const past = { ...map, storeys: [...map.storeys, terrace(tower.x + 1, 8)] };
    for (const x of [tower.x + 1, tower.x + 7]) expect(liftAt(past, x, tower.y + 1, 3)).toBe(floorLift(3));
    const beside = { ...map, storeys: [...map.storeys, terrace(tower.x + tower.width, 3)] };
    expect(liftAt(beside, tower.x + tower.width, tower.y + 1, 3)).toBe(floorLift(3));
  });

  it('is undone when a point of the screen is turned back into a tile', () => {
    for (const [x, y, floor] of [[tower.x + 2.5, tower.y + 3.5, 1], [tower.x + 3.5, tower.y + 2.5, 2], [tower.x - 6.5, tower.y + 4.5, 1], [10.5, 12.5, 0]] as const) {
      const at = PROJECTION.toScreen(100 + x, 200 + y);
      const seen = tileSeen(map, { x: 100, y: 200 }, floor, { x: at.x, y: at.y - liftAt(map, x, y, floor) });
      expect(seen.x).toBeCloseTo(100 + x);
      expect(seen.y).toBeCloseTo(200 + y);
    }
  });
});

describe('the upper floors of a kit house', () => {
  it('are drawn in the house\'s cutaway only when they are one room over the whole of it', () => {
    expect(fillsHouse(ringers, tower)).toBe(true);
    const walled: Storey = { ...ringers, tiles: Uint8Array.from(ringers.tiles) };
    walled.tiles[2 * walled.width + 2] = Tile.Wall;
    expect(fillsHouse(walled, tower), 'a wall of its own inside').toBe(false);
    expect(fillsHouse({ ...ringers, open: true }, tower), 'an open terrace').toBe(false);
    expect(fillsHouse({ ...ringers, width: ringers.width - 1 }, tower), 'smaller than the house').toBe(false);
  });

  it('stand in the cutaway in place of the plain room once someone comes near, keeping their furniture', async () => {
    const [room, chair, outside] = [picture({ room: true }), picture(), picture()];
    const floor = { storey: ringers, objects: [room, chair] };
    const region = { map, floors: [floor], objects: [room, chair, outside] } as unknown as DrawnRegion;
    const frame = { width: 64, height: 40, origin: [32, 36] as [number, number], u: 10 };
    const v = { building: tower, outside: [outside], kitOutside: { texture: 'out', frame, floor: { left: 0, top: 0, right: 4, bottom: 4 }, spec: tower.kit } } as unknown as BuildingView;
    const known: KnownHouse = { frame, outside: 'out', inside: 'in', info: { building: 0, key: 'k', status: 'ready', frame, views: { 'storey-2': { picture: 'p', normal: 'n', glow: 'g' } } }, upper: new Map() };
    const view = vi.fn(() => Promise.resolve('upstairs'));
    const scene = { add: { image: () => picture() }, textures: { exists: () => true } };
    standKitFloors(scene as never, region, v, known, { view } as unknown as HouseArt);
    expect(view, 'nobody is near yet').not.toHaveBeenCalled();
    v.loadFloors!();
    await new Promise((r) => setTimeout(r, 0));
    expect(view).toHaveBeenCalledWith(known.info, 'storey-2', expect.any(Number));
    expect(v.loadFloors, 'asked for once').toBeUndefined();
    expect(room.active).toBe(false);
    expect(floor.objects).toContain(chair);
    expect(floor.objects).toHaveLength(3);
    expect(region.objects).not.toContain(room);
    // Drawn again, the land stands it at once from what is loaded.
    const again = { storey: ringers, objects: [picture({ room: true })] };
    standKitFloors(scene as never, { map, floors: [again], objects: [] } as unknown as DrawnRegion, v, known, { view } as unknown as HouseArt);
    expect(again.objects).toHaveLength(2);
    expect(view).toHaveBeenCalledTimes(1);
  });

  it('keep the plain room when the picture will not load, and ask again a little later', async () => {
    vi.useFakeTimers();
    const room = picture({ room: true });
    const region = { map, floors: [{ storey: ringers, objects: [room] }], objects: [room] } as unknown as DrawnRegion;
    const frame = { width: 64, height: 40, origin: [32, 36] as [number, number], u: 10 };
    const v = { building: tower, outside: [picture()], kitOutside: { texture: 'out', frame, floor: { left: 0, top: 0, right: 4, bottom: 4 }, spec: tower.kit } } as unknown as BuildingView;
    const known: KnownHouse = { frame, outside: 'out', inside: 'in', info: { building: 0, key: 'k', status: 'ready', frame, views: { 'storey-2': { picture: 'p', normal: 'n', glow: 'g' } } }, upper: new Map() };
    standKitFloors({ textures: { exists: () => true } } as never, region, v, known, { view: () => Promise.resolve(undefined) } as unknown as HouseArt);
    v.loadFloors!();
    await vi.advanceTimersByTimeAsync(1);
    expect(room.active).toBe(true);
    expect(v.loadFloors, 'not every frame').toBeUndefined();
    await vi.advanceTimersByTimeAsync(HOUSE_RETRY_MS);
    expect(v.loadFloors).toBeTypeOf('function');
    vi.useRealTimers();
  });
});
