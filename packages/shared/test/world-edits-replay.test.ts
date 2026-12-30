import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ARCH_TESTBED_REGION, GALLEON_MOD, Tile, WORLD_REGIONS, generateRegion, hashString, switchMod, type RegionDef, type RegionMap, type TilePoint, type WorldEdit, type WorldEditDraft } from '../src/index.ts';

// Every kind of edit, laid on every shipped land: the maps must come out the
// same as they did before the editor's code was reorganised, tile for tile.
// The fingerprints below were taken on main before the edit kinds registry.

/** Tiles the edits below can be laid on. */
const OPEN: Tile[] = [Tile.Ground, Tile.Path];

/** Open ground with room around it, the same spot every run; the middle when there is none (edits that do not fit are passed over, which is tested too). */
function openSpot(map: RegionMap): TilePoint {
  for (let y = 10; y < map.height - 10; y++) {
    for (let x = 10; x < map.width - 10; x++) {
      let clear = true;
      for (let j = -6; j <= 7 && clear; j++) for (let i = -6; i <= 6 && clear; i++) clear = OPEN.includes(map.tiles[(y + j) * map.width + x + i] as Tile);
      if (clear) return [x, y];
    }
  }
  return [Math.floor(map.width / 2), Math.floor(map.height / 2)];
}

/** One of each kind, around a spot. */
function everyKind([x, y]: TilePoint): WorldEditDraft[] {
  return [
    { kind: 'paint', tile: 'tree', tiles: [[x - 6, y - 6], [x - 5, y - 6]] },
    { kind: 'paint', tile: 'water', tiles: [[x + 6, y - 6], [x + 6, y - 5], [x + 5, y - 5]] },
    { kind: 'paint', tile: 'path', tiles: [[x + 6, y - 5]] },
    { kind: 'move', from: [x - 6, y - 6], to: [x - 6, y + 6] },
    { kind: 'move', from: [x - 5, y - 6], to: null },
    { kind: 'road', from: [x - 6, y + 6], to: [x + 6, y + 6] },
    { kind: 'house', at: [x - 2, y - 5], floor: [4, 4], style: 'sanctum-inn' },
    { kind: 'floors', at: [x, y - 3], up: 1, down: 1 },
    { kind: 'spawn', creature: 'walking-mushroom', at: [x + 4, y + 3], count: 3 },
    { kind: 'clear', at: [x + 4, y + 3], radius: 1 },
    { kind: 'piece', piece: 'sea-cave-boulder', at: [x - 5, y + 3] },
    { kind: 'footprint', at: [x - 5, y + 3], footprint: [3, 2] },
    { kind: 'spot', spot: 'sanctum-sage', at: [x + 2, y + 3] },
    { kind: 'spot', spot: null, at: [x + 2, y + 3] },
    { kind: 'spot', spot: 'sanctum-sage', at: [x + 3, y + 4] },
  ];
}

/** A map's whole shape as one number; the names things were given later, the list of edits passed over, the bookmarks, each monster's spawn and the camps' monsters (new since) are left out. */
function fingerprint(map: RegionMap): number {
  const unnamed = (list: { id?: string }[]) => list.map(({ id: _, ...t }) => t);
  const { def: _, tiles, storeys, unlaid: __, bookmarks: ___, ...rest } = map;
  const named = rest as Record<string, unknown>;
  for (const key of ['landmarks', 'buildings', 'stairways']) named[key] = unnamed(named[key] as { id?: string }[]);
  // The spawn each monster belongs to is newer still, and so are the camps (camps.ts), which add monsters and move no tile.
  named.creatures = (named.creatures as { spawn?: string; camp?: string }[]).filter((c) => !c.camp).map(({ spawn: _s, ...c }) => c);
  return hashString(JSON.stringify({ tiles: [...tiles], storeys: unnamed(storeys).map((s) => ({ ...s, tiles: [...(s as { tiles: Uint8Array }).tiles] })), ...named }));
}

const LANDS: RegionDef[] = [...WORLD_REGIONS, ARCH_TESTBED_REGION];

// Fingerprints updated: open outdoor terraces in Sanctum, Frostpeak and Arch-Testbed now use
// 100% walkable Tile.Floor and native cutaway edge walls along their perimeter.
// Updated again: the undead were renamed (Brine-Corsair, Jackal Sentinel, Ossuary Antler-Warden), which the
// creatures' names and pictures carry; no tile moved.
// Updated again: Mirage Desert's Tomb of the Sun King split its two 2x1 canopic-jars into four 1x1 jars on the same
// tiles, the left pair turned (piece-angles.ts) to face the central aisle.
// Updated again: Frostpeak's boulders east of the Eyrie stand as the Crag Ridge, a mountain of three tiers with
// tunnels and ramps (floors/mountains.ts); then its tiers turned solid under the next, and its west ramp moved.
// Updated again: the ridge's ramps are one tile long, with open ground beside them.
const EXPECTED: Record<string, number> = {
  sanctum: 4142453700,
  woods: 868971857,
  shore: 4214622821,
  desert: 1522541777,
  frostpeak: 2498001082,
  'mushroom-hollow': 3079168074,
  'arch-testbed': 2836699154,
};

describe('world edits replay', () => {
  // With the galleon (wish #273) off, every land is laid exactly as before it.
  beforeAll(() => switchMod(GALLEON_MOD, false));
  afterAll(() => switchMod(GALLEON_MOD, true));
  for (const def of LANDS) {
    it(`lays every kind of edit on ${def.name} as before`, () => {
      const plain = generateRegion(def);
      const at = openSpot(plain);
      const edits: WorldEdit[] = everyKind(at).map((d, i) => ({ ...d, id: `e${i}`, by: 'Test', made: 0 }) as WorldEdit);
      const map = generateRegion({ ...def, edits });
      const print = fingerprint(map);
      if (process.env.PRINT_FINGERPRINTS) console.log(`FP '${def.id}': ${print},`);
      expect(print).not.toBe(fingerprint(plain));
      expect(print).toBe(EXPECTED[def.id]);
    });
  }
});
