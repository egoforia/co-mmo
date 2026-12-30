import { describe, expect, it } from 'vitest';
import { BUILDING_STYLES, CREATURES, Tile, WORLD_REGIONS, checkEdit, generateRegion, landmarkAt, landmarkBox, thingById, type RegionMap, type TilePoint, type WorldEdit, type WorldEditDraft } from '../src/index.ts';

// Turning a piece already standing, from the Select tool (kinds/turn.ts).

const sanctumDef = WORLD_REGIONS.find((r) => r.id === 'sanctum')!;
let n = 0;
const stamp = (d: WorldEditDraft): WorldEdit => ({ ...d, id: `t${++n}`, by: 'Ego', made: 0 }) as WorldEdit;
const edited = (...edits: WorldEdit[]): RegionMap => generateRegion({ ...structuredClone(sanctumDef), edits });
const blocked = (map: RegionMap) => map.tiles.filter((t) => t === Tile.Blocked).length;
const plain = generateRegion(sanctumDef);

describe('turning a piece', () => {
  it('turns a landmark the land was made with, by its name, keeping its foot and name', () => {
    const stones = plain.landmarks.find((l) => l.asset === 'sanctum-standing-stones')!;
    expect(stones.id).toMatch(/^gen:landmark:/);
    const box = landmarkBox(stones);
    const at: TilePoint = [box.left, box.top];
    expect(checkEdit(plain, { kind: 'turn', at, angle: 'behind', target: stones.id }, CREATURES)).toBeUndefined();
    const map = edited(stamp({ kind: 'turn', at, angle: 'behind', target: stones.id }));
    const turned = thingById(map, stones.id);
    expect(turned?.kind).toBe('landmark');
    expect(turned?.thing).toMatchObject({ asset: 'sanctum-standing-stones', x: stones.x, y: stones.y, angle: 'behind', footprint: stones.footprint });
    expect(blocked(map)).toBe(blocked(plain));
    // Back as painted, it keeps no way at all, as before.
    const back = edited(stamp({ kind: 'turn', at, angle: 'behind', target: stones.id }), stamp({ kind: 'turn', at, angle: 'painted', target: stones.id }));
    expect(thingById(back, stones.id)?.thing).not.toHaveProperty('angle');
  });

  it('swaps the tiles a mirrored piece blocks, and back', () => {
    const fountain = plain.landmarks.find((l) => l.asset === 'sanctum-fountain')!;
    const at: TilePoint = [Math.floor(fountain.x), Math.floor(fountain.y - 0.01)];
    const { width, height } = fountain.footprint;
    const mirrored = edited(stamp({ kind: 'turn', at, angle: 'mirrored' }));
    const piece = landmarkAt(mirrored, at)!;
    expect(piece).toMatchObject({ asset: 'sanctum-fountain', angle: 'mirrored', footprint: { width: height, height: width }, x: fountain.x, y: fountain.y });
    // Mirrored then away and mirrored: still mirrored, so the tiles stay swapped once.
    const twice = edited(stamp({ kind: 'turn', at, angle: 'mirrored' }), stamp({ kind: 'turn', at, angle: 'behind-mirrored' }));
    expect(landmarkAt(twice, at)!.footprint).toEqual({ width: height, height: width });
    const back = edited(stamp({ kind: 'turn', at, angle: 'mirrored' }), stamp({ kind: 'turn', at, angle: 'painted' }));
    expect(landmarkAt(back, at)!.footprint).toEqual({ width, height });
    expect(blocked(back)).toBe(blocked(plain));
  });

  it('refuses a turn onto something else, a way it does not know, or bare ground', () => {
    const fountain = plain.landmarks.find((l) => l.asset === 'sanctum-fountain')!;
    const at: TilePoint = [Math.floor(fountain.x), Math.floor(fountain.y - 0.01)];
    const old = landmarkBox(fountain);
    const next = landmarkBox({ ...fountain, footprint: { width: fountain.footprint.height, height: fountain.footprint.width } });
    // A rock on a tile it would turn onto, and not on one it stands on now.
    let rock: TilePoint | undefined;
    for (let y = next.top; y < next.top + next.height && !rock; y++) {
      for (let x = next.left; x < next.left + next.width && !rock; x++) {
        if (x < old.left || x >= old.left + old.width || y < old.top || y >= old.top + old.height) rock = [x, y];
      }
    }
    const rocky = edited(stamp({ kind: 'paint', tile: 'rock', tiles: [rock!] }));
    expect(checkEdit(rocky, { kind: 'turn', at, angle: 'mirrored' }, CREATURES)).toMatch(/something else/);
    // Turned away it stands on the same tiles, so it still fits.
    expect(checkEdit(rocky, { kind: 'turn', at, angle: 'behind' }, CREATURES)).toBeUndefined();
    expect(checkEdit(plain, { kind: 'turn', at, angle: 'sideways' as never }, CREATURES)).toMatch(/which way/);
    expect(checkEdit(plain, { kind: 'turn', at: [1, 1], angle: 'behind' }, CREATURES)).toMatch(/no set piece/);
  });

  it('refuses a turn across a wall stood with the Wall tool, or on another floor', () => {
    const fountain = plain.landmarks.find((l) => l.asset === 'sanctum-fountain')!;
    const at: TilePoint = [Math.floor(fountain.x), Math.floor(fountain.y - 0.01)];
    const next = landmarkBox({ ...fountain, footprint: { width: fountain.footprint.height, height: fountain.footprint.width } });
    expect(next.height).toBeGreaterThan(1);
    const style = Object.keys(BUILDING_STYLES)[0]!;
    const walled = edited(stamp({ kind: 'wall', side: 'south', tiles: [[next.left, next.top]], style, height: 'full' }));
    expect(checkEdit(walled, { kind: 'turn', at, angle: 'mirrored' }, CREATURES)).toMatch(/wall/);
    expect(checkEdit(plain, { kind: 'turn', at, angle: 'behind', target: fountain.id, level: 1 }, CREATURES)).toMatch(/another floor|floor/);
  });

  it('leaves furniture that can be walked through walkable', () => {
    const stones = plain.landmarks.find((l) => l.asset === 'sanctum-standing-stones')!;
    const spot: TilePoint = [Math.floor(stones.x) + 6, Math.floor(stones.y) + 6];
    const asset = Object.entries(BUILDING_STYLES).flatMap(([id, st]) => Object.keys(st.furniture).map((k) => `${id}-furniture-${k}`))[0]!;
    const put = stamp({ kind: 'furniture', asset, at: [spot[0] + 0.5, spot[1] + 1], footprint: [1, 1], walkable: true });
    const before = edited(put);
    const map = edited(put, stamp({ kind: 'turn', at: spot, angle: 'behind' }));
    expect(landmarkAt(map, spot)?.angle).toBe('behind');
    expect(map.tiles[spot[1] * map.width + spot[0]]).toBe(before.tiles[spot[1] * before.width + spot[0]]);
    expect(map.tiles[spot[1] * map.width + spot[0]]).not.toBe(Tile.Blocked);
  });
});
