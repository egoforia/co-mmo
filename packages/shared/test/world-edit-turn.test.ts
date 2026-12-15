import { describe, expect, it } from 'vitest';
import { CREATURES, Tile, WORLD_REGIONS, checkEdit, generateRegion, landmarkAt, landmarkBox, thingById, type RegionMap, type TilePoint, type WorldEdit, type WorldEditDraft } from '../src/index.ts';

// Turning a piece already standing, from the Select tool (kinds/turn.ts).

const sanctumDef = WORLD_REGIONS.find((r) => r.id === 'sanctum')!;
let n = 0;
const stamp = (d: WorldEditDraft): WorldEdit => ({ ...d, id: `t${++n}`, by: 'Ego', made: 0 }) as WorldEdit;
const edited = (...edits: WorldEdit[]): RegionMap => generateRegion({ ...structuredClone(sanctumDef), edits });
const blocked = (map: RegionMap) => map.tiles.filter((t) => t === Tile.Blocked).length;
const plain = generateRegion(sanctumDef);

describe('turning a piece', () => {
  it('turns a landmark the land was made with, by its name, keeping its foot and name', () => {
    const tower = plain.landmarks.find((l) => l.asset === 'sanctum-bell-tower')!;
    expect(tower.id).toMatch(/^gen:landmark:/);
    const box = landmarkBox(tower);
    const at: TilePoint = [box.left, box.top];
    expect(checkEdit(plain, { kind: 'turn', at, angle: 'behind', target: tower.id }, CREATURES)).toBeUndefined();
    const map = edited(stamp({ kind: 'turn', at, angle: 'behind', target: tower.id }));
    const turned = thingById(map, tower.id);
    expect(turned?.kind).toBe('landmark');
    expect(turned?.thing).toMatchObject({ asset: 'sanctum-bell-tower', x: tower.x, y: tower.y, angle: 'behind', footprint: tower.footprint });
    expect(blocked(map)).toBe(blocked(plain));
    // Back as painted, it keeps no way at all, as before.
    const back = edited(stamp({ kind: 'turn', at, angle: 'behind', target: tower.id }), stamp({ kind: 'turn', at, angle: 'painted', target: tower.id }));
    expect(thingById(back, tower.id)?.thing).not.toHaveProperty('angle');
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
});
