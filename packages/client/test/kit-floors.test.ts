import { describe, expect, it, vi } from 'vitest';
import { Tile, generateRegion, regionDef, type RegionMap, type Storey } from '@co-mmo/shared';
import type { HouseArt, KnownHouse } from '../src/kit-house-view.ts';
import type { BuildingView, DrawnRegion } from '../src/world-scene/types.ts';

vi.mock('phaser', () => ({ default: {} }));

const { fillsHouse, standKitFloors } = await import('../src/world-scene/kit-floors.ts');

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
    const v = { building: tower, outside: [outside], kitOutside: { texture: 'out', frame, floor: { left: 0, top: 0, right: 4, bottom: 4 }, storeys: 3 } } as unknown as BuildingView;
    const known: KnownHouse = { frame, outside: 'out', inside: 'in', info: { building: 0, key: 'k', status: 'ready', frame, views: { 'storey-2': { picture: 'p', normal: 'n', glow: 'g' } } }, upper: new Map() };
    const view = vi.fn(() => Promise.resolve('upstairs'));
    const scene = { add: { image: () => picture() }, textures: { exists: () => true } };
    standKitFloors(scene as never, region, v, known, { view } as unknown as HouseArt);
    expect(view, 'nobody is near yet').not.toHaveBeenCalled();
    v.loadFloors!();
    await Promise.resolve();
    expect(view).toHaveBeenCalledWith(known.info, 'storey-2', 1);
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
});
