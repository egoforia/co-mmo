import { describe, expect, it } from 'vitest';
import {
  ARCH_TESTBED_REGION,
  BUILDING_STYLES,
  EDIT_KINDS,
  Tile,
  checkEdit,
  collides,
  copyArea,
  copyDraft,
  everyOtherWindow,
  firstDoor,
  floorChecks,
  generateRegion,
  landChecks,
  outsideEdges,
  pasteArea,
  pickAt,
  planProblems,
  removeDraft,
  stampEdit,
  storeyAt,
  tileAt,
  tileBuildingAt,
  wallBetween,
  wallOn,
  type PlanTile,
  type RegionMap,
  type StoreyPlan,
  type WorldEdit,
  type WorldEditDraft,
} from '../src/index.ts';

// Buildings drawn tile by tile: any outline, a storey at a time, with the
// walls, doorway, windows, floors and stairs worked out from the tiles.

const look = Object.values(BUILDING_STYLES).find((s) => s.kit)!.id;
const rect = (x: number, y: number, w: number, h: number): PlanTile[] => Array.from({ length: w * h }, (_, i): PlanTile => [x + (i % w), y + Math.floor(i / w)]);
/** An L: a 4 × 4 block with a 4 × 3 arm running east from its south end. */
const L = [...rect(160, 100, 4, 4), ...rect(160, 104, 8, 3)];
/** A ring round a 2 × 2 courtyard. */
const ring = rect(160, 100, 8, 8).filter(([x, y]) => !(x >= 163 && x < 165 && y >= 103 && y < 105));
const planOf = (tiles: PlanTile[]): StoreyPlan => {
  const door = firstDoor(tiles)!;
  return { tiles, doors: [door], windows: everyOtherWindow(tiles, [door]) };
};
const building = (...storeys: StoreyPlan[]): WorldEditDraft => ({ kind: 'tile-building', style: look, storeys });

/** The testbed with drafts laid over it, each checked first, as the editor lays them. */
function lay(...drafts: WorldEditDraft[]): RegionMap {
  const edits: WorldEdit[] = [];
  let map = generateRegion(ARCH_TESTBED_REGION);
  drafts.forEach((d, i) => {
    expect(checkEdit(map, d, {})).toBeUndefined();
    edits.push(stampEdit(d, { id: `t${i}`, by: 'Test', made: 0 }, {}));
    map = generateRegion({ ...ARCH_TESTBED_REGION, edits });
  });
  expect(map.unlaid ?? []).toEqual([]);
  return map;
}

describe('a building\'s outline', () => {
  it('walls every outside edge, round courtyards too', () => {
    expect(outsideEdges({ tiles: rect(0, 0, 3, 2) })).toHaveLength(10);
    // 32 round the outside and 8 round the courtyard.
    expect(outsideEdges({ tiles: ring })).toHaveLength(40);
    const fills = outsideEdges(planOf(L)).map((e) => e.fill);
    expect(fills.filter((f) => f === 'door-start')).toHaveLength(1);
    expect(fills.filter((f) => f === 'door-end')).toHaveLength(1);
    expect(fills).toContain('window');
  });

  it('says in plain words what does not hold together', () => {
    const why = (...s: StoreyPlan[]) => planProblems(s)[0];
    expect(why(planOf(L))).toBeUndefined();
    expect(why({ tiles: [] })).toMatch(/no tiles yet/);
    expect(why({ tiles: rect(0, 0, 3, 3) })).toBe('It has no doorway yet.');
    expect(why({ tiles: [...rect(0, 0, 2, 2), ...rect(5, 0, 2, 2)] })).toMatch(/must be one piece/);
    expect(why({ tiles: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]].filter(([x, y]) => !(x === 1 && y === 0) && !(x === 2 && y === 1)) as PlanTile[] })).toMatch(/one piece/);
    // A ring whose corner is taken out: its two arms meet only at a corner across the gap.
    expect(why({ tiles: rect(0, 0, 3, 3).filter(([x, y]) => !(x === 1 && y === 1) && !(x === 2 && y === 2)) })).toMatch(/only at a corner/);
    expect(why({ tiles: rect(0, 0, 3, 3), doors: [[1, 1, 'south']] })).toMatch(/straight outside wall/);
    expect(why({ tiles: rect(0, 0, 3, 3), doors: [[2, 2, 'south']] })).toMatch(/straight outside wall/);
    expect(why({ tiles: rect(0, 0, 3, 3), doors: [[0, 2, 'south']], windows: [[1, 2, 'south']] })).toMatch(/share one wall/);
    expect(why({ tiles: ring, doors: [[163, 102, 'south']] })).toMatch(/courtyard/);
    expect(why(planOf(L), { tiles: rect(160, 100, 5, 3) })).toBeUndefined();
    expect(why(planOf(L), { tiles: rect(160, 100, 4, 3), doors: [[160, 102, 'south']] })).toMatch(/ground storey only/);
  });

  it('gives it a doorway in its longest south wall, and windows clear of the corners and the doorway', () => {
    expect(firstDoor(L)).toEqual([163, 106, 'south']);
    const windows = everyOtherWindow(L, [[163, 106, 'south']]);
    expect(windows).toContainEqual([161, 106, 'south']);
    expect(windows).not.toContainEqual([163, 106, 'south']);
    expect(windows).not.toContainEqual([165, 106, 'south']);
  });
});

describe('storeys that hang over', () => {
  const corners: PlanTile[] = [[160, 100], [165, 100], [160, 105], [165, 105]];
  const lifted = (pillars = corners): StoreyPlan[] => [{ tiles: [], pillars }, { tiles: rect(160, 100, 6, 6), windows: [[162, 105, 'south']] }];

  it('reach two tiles past what holds them up, and further on pillars', () => {
    const why = (...s: StoreyPlan[]) => planProblems(s)[0];
    const room = planOf(rect(160, 100, 4, 4));
    expect(why(room, { tiles: rect(158, 98, 8, 8) })).toBeUndefined();
    expect(why(room, { tiles: rect(160, 100, 9, 4) })).toMatch(/hangs over too far/);
    expect(why({ ...room, pillars: [[167, 101], [167, 103]] }, { tiles: rect(160, 100, 9, 4) })).toBeUndefined();
    expect(why({ ...room, pillars: [[170, 101]] }, { tiles: rect(160, 100, 4, 4) })).toMatch(/nothing above it/);
    expect(why({ ...room, pillars: [[161, 104]] }, { tiles: rect(160, 100, 4, 6) })).toMatch(/way of the doorway/);
    expect(why(...lifted())).toBeUndefined();
    expect(why({ tiles: [] }, { tiles: rect(160, 100, 6, 6) })).toMatch(/no tiles yet/);
    expect(why(room, { tiles: room.tiles, pillars: [[165, 101]] }, { tiles: rect(160, 100, 6, 4) })).toMatch(/stands on nothing/);
  });

  it('stand on pillars over open ground, with stairs up from under them', () => {
    const before = floorChecks(generateRegion(ARCH_TESTBED_REGION));
    const map = lay(building(...lifted()));
    expect(tileAt(map, 160, 100)).toBe(Tile.Blocked);
    expect(tileBuildingAt(map, 162, 102)).toBeUndefined();
    expect(tileBuildingAt(map, 162, 102, 1)).toBeDefined();
    expect(map.edgeWalls!.some((w) => w.building && !w.floor)).toBe(false);
    const flight = map.stairways.find((s) => tileBuildingAt(map, s.x, s.y, 1))!;
    expect(flight).toMatchObject({ lower: 0, upper: 1 });
    expect(collides(map, flight.bottom.x, flight.bottom.y)).toBe(false);
    expect(floorChecks(map)).toEqual(before);
    // Another building keeps clear of the part in the air too.
    expect(checkEdit(map, building(planOf(rect(166, 102, 3, 3))), {})).toMatch(/Another building/);
    const gone = lay(building(...lifted()), removeDraft(pickAt(map, [164, 104], 1)!));
    expect(tileAt(gone, 160, 100)).toBe(Tile.Ground);
    expect(gone.stairways).toHaveLength(generateRegion(ARCH_TESTBED_REGION).stairways.length);
  });
});

describe('a tile building on a land', () => {
  it('stands walls round its outline that stop bodies, with a doorway to walk through', () => {
    const map = lay(building(planOf(L)));
    const b = tileBuildingAt(map, 161.5, 101.5)!;
    expect(b.id).toBe('t0:tile-building:0');
    // The notch of the L is outside it, and open ground.
    expect(tileBuildingAt(map, 166, 101)).toBeUndefined();
    expect(tileAt(map, 166, 101)).not.toBe(Tile.Floor);
    expect(tileAt(map, 161, 101)).toBe(Tile.Floor);
    expect(wallBetween(map, 163, 101, 1, 0)).toBe(true);
    expect(wallBetween(map, 163, 106, 0, 1)).toBe(false);
    expect(wallBetween(map, 164, 106, 0, 1)).toBe(false);
    expect(wallBetween(map, 165, 106, 0, 1)).toBe(true);
    // No wall inside, where the arm meets the block.
    expect(wallBetween(map, 161, 103, 0, 1)).toBe(false);
    expect(landChecks(map).walks.filter((w) => w.includes('way into the building at (160, 100)'))).toEqual([]);
  });

  it('stacks smaller storeys that cover only their own tiles, joined by stairs', () => {
    const before = floorChecks(generateRegion(ARCH_TESTBED_REGION));
    const map = lay(building(planOf(L), { tiles: rect(160, 100, 4, 7) }));
    expect(storeyAt(map, 161, 101, 1)).toBeDefined();
    expect(storeyAt(map, 166, 105, 1)).toBeUndefined();
    const flight = map.stairways.find((s) => tileBuildingAt(map, s.x, s.y))!;
    expect(flight).toMatchObject({ lower: 0, upper: 1 });
    expect(collides(map, flight.top.x, flight.top.y, 1)).toBe(false);
    expect(tileBuildingAt(map, flight.top.x, flight.top.y, 1)).toBeDefined();
    // The stairs open no hole in the building's own walls.
    expect(map.edgeWalls!.filter((w) => w.building && w.floor === 1)).toHaveLength(22);
    expect(floorChecks(map)).toEqual(before);
  });

  it('refuses storeys with no room for stairs, and a spot too near another building', () => {
    const map = lay(building(planOf(L)));
    const thin = rect(190, 100, 2, 2);
    expect(checkEdit(map, building(planOf(thin), { tiles: thin }), {})).toMatch(/no room for stairs/);
    expect(checkEdit(map, building(planOf(rect(168, 104, 4, 4))), {})).toMatch(/Another building/);
    // The notch has room for a small one, a tile clear of both arms.
    expect(checkEdit(map, building(planOf(rect(165, 99, 3, 4))), {})).toBeUndefined();
    expect(checkEdit(map, { kind: 'house', at: [165, 99], floor: [4, 4], style: look }, {})).toMatch(/Another building/);
    expect(checkEdit(map, { ...building(planOf(thin)), style: 'bramble-cottage' } as WorldEditDraft, {})).toMatch(/building kit/);
  });

  it('is picked as one thing on every storey, and taken away whole', () => {
    const two = lay(building(planOf(L), { tiles: rect(160, 100, 4, 7) }));
    for (const level of [0, 1]) expect(pickAt(two, [160, 103], level, [0.05, 0.5])).toMatchObject({ kind: 'tile-building', id: 't0:tile-building:0' });
    const gone = lay(building(planOf(L), { tiles: rect(160, 100, 4, 7) }), removeDraft(pickAt(two, [162, 105], 1)!));
    expect(gone.tileBuildings).toEqual([]);
    expect(gone.edgeWalls?.some((w) => w.building)).toBeFalsy();
    expect(storeyAt(gone, 161, 101, 1)).toBeUndefined();
    expect(tileAt(gone, 161, 101)).toBe(Tile.Ground);
  });

  it('is drawn again in its place, keeping its name and the furniture still inside', () => {
    const bed = { kind: 'furniture', asset: 'sanctum-arcanum-furniture-stool', at: [161.5, 102], footprint: [1, 1] } as WorldEditDraft;
    const far = { ...bed, at: [166.5, 106] } as WorldEditDraft;
    const map = lay(building(planOf(L)), bed, far, { ...building(planOf(rect(160, 100, 4, 7))), target: 't0:tile-building:0' } as WorldEditDraft);
    expect(map.tileBuildings).toHaveLength(1);
    expect(map.tileBuildings![0]!.id).toBe('t0:tile-building:0');
    expect(tileAt(map, 161, 101)).toBe(Tile.Blocked);
    expect(map.landmarks.filter((l) => l.asset.endsWith('stool') && l.y > 100 && l.y < 107)).toHaveLength(1);
    expect(tileAt(map, 166, 105)).toBe(Tile.Ground);
    expect(wallBetween(map, 163, 105, 1, 0)).toBe(true);
  });

  it('is copied by Select and with an area, its storeys and stairs with it', () => {
    const map = lay(building(planOf(L), { tiles: rect(160, 100, 4, 7) }));
    const copy = copyDraft(map, pickAt(map, [162, 105], 0)!, [200, 100])!;
    expect(copy).toMatchObject({ kind: 'tile-building' });
    expect(checkEdit(map, copy, {})).toBeUndefined();
    const area = copyArea(map, [159, 99], [169, 108])!;
    expect(area.drafts.filter((d) => d.kind !== 'paint').map((d) => d.kind)).toEqual(['tile-building']);
    const pasted = pasteArea(area, [200, 99]).find((d) => d.kind === 'tile-building')!;
    expect(pasted).toEqual({ ...copy, storeys: (copy as Extract<WorldEditDraft, { kind: 'tile-building' }>).storeys.map((s) => ({ ...s, tiles: s.tiles.map(([x, y]) => [x + 1, y]), ...(s.doors ? { doors: s.doors.map(([x, y, side]) => [x + 1, y, side]) } : {}), ...(s.windows ? { windows: s.windows.map(([x, y, side]) => [x + 1, y, side]) } : {}) })) });
  });

  it('keeps its walls from the Wall tool', () => {
    const map = lay(building(planOf(L)));
    const down: WorldEditDraft = { kind: 'wall', side: 'east', tiles: [[163, 101]], style: look, height: 'full', down: true };
    expect(checkEdit(map, down, {})).toMatch(/changes with the building/);
    expect(wallOn(map, 163, 101, 'east')?.building).toBeDefined();
  });

  it('comes from a stroke of the Building tool', () => {
    const draft = EDIT_KINDS['tile-building'].make({ at: [160, 100], tiles: L }, { style: look, storeys: 1, windows: true });
    expect(draft).toEqual(building(planOf(L)));
  });
});
