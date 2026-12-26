import { describe, expect, it } from 'vitest';
import {
  ARCH_TESTBED_REGION,
  BUILDING_STYLES,
  EDIT_KINDS,
  checkEdit,
  editWords,
  generateRegion,
  planProblems,
  spacedWindows,
  stampEdit,
  type FieldValue,
  type PlanTile,
  type RegionMap,
  type StoreyPlan,
  type ToolUse,
  type WorldEditDraft,
} from '../src/index.ts';
import { applyEdit } from '../src/world-edits/registry.ts';

// The Building tool a stroke at a time: each stroke on a building is read as
// the whole building changed, and laid in its place.

const kind = EDIT_KINDS['tile-building'];
const style = Object.values(BUILDING_STYLES).find((s) => s.kit)!.id;
const rect = (x: number, y: number, w: number, h: number): PlanTile[] => Array.from({ length: w * h }, (_, i): PlanTile => [x + (i % w), y + Math.floor(i / w)]);

/** A blank land the tool is used on, one stroke after another. */
class Site {
  readonly map: RegionMap = generateRegion(ARCH_TESTBED_REGION);
  private made = 0;

  /** What a stroke makes: a draft, or why not. */
  read(tiles: PlanTile[], v: Record<string, FieldValue>, level = 0, more: Partial<ToolUse> = {}): WorldEditDraft | string {
    return kind.reads!(this.map, { at: tiles[0]!, from: tiles[0]!, tiles, level, ...more }, { style, storeys: 1, windows: true, side: 'south', ...v });
  }

  /** Lays a stroke; the building as it then stands. */
  draw(tiles: PlanTile[], v: Record<string, FieldValue>, level = 0, more: Partial<ToolUse> = {}): StoreyPlan[] {
    const draft = this.read(tiles, v, level, more);
    if (typeof draft === 'string') throw new Error(draft);
    expect(checkEdit(this.map, draft, {})).toBeUndefined();
    expect(applyEdit(this.map, stampEdit(draft, { id: `s${this.made++}`, by: 'Test', made: 0 }, {}))).toBe(true);
    return this.map.tileBuildings!.at(-1)!.storeys;
  }
}

/** A site with a 6 × 6 room of one storey on it. */
function withRoom(): Site {
  const site = new Site();
  site.draw(rect(160, 100, 6, 6), { part: 'building' });
  return site;
}

describe('the Building tool', () => {
  it('adds tiles to the storey shown, with windows in the new walls, and keeps the building\'s name', () => {
    const site = withRoom();
    const { id } = site.map.tileBuildings![0]!;
    const [ground] = site.draw(rect(166, 100, 4, 4), { part: 'add' });
    expect(ground!.tiles).toHaveLength(52);
    expect(ground!.windows).toEqual(spacedWindows(ground!.tiles, ground!.doors));
    expect(site.map.tileBuildings).toHaveLength(1);
    expect(site.map.tileBuildings![0]!.id).toBe(id);
  });

  it('leaves windows placed by hand alone when the outline changes elsewhere', () => {
    const site = withRoom();
    const [ground] = site.draw([[160, 100]], { part: 'window', side: 'west' });
    expect(ground!.windows).toContainEqual([160, 100, 'west']);
    const [wider] = site.draw(rect(166, 100, 4, 4), { part: 'add' });
    expect(wider!.windows).toContainEqual([160, 100, 'west']);
    expect(wider!.windows!.some(([x, , side]) => x === 169 && side === 'east')).toBe(true);
  });

  it('draws the next storey on the floor above, on pillars where it hangs over too far', () => {
    const site = withRoom();
    const storeys = site.draw(rect(160, 100, 12, 6), { part: 'add' }, 1);
    expect(storeys).toHaveLength(2);
    expect(storeys[0]!.pillars).toEqual([[171, 100], [171, 105], [168, 100], [168, 105]]);
    expect(site.read(rect(160, 100, 6, 6), { part: 'add' }, 3)).toMatch(/2 storeys so far/);
    // A room built round a pillar takes its place.
    const [ground] = site.draw(rect(166, 100, 6, 6), { part: 'add' });
    expect(ground!.pillars).toBeUndefined();
  });

  it('takes tiles away: a courtyard, a storey, and never the last of it', () => {
    const site = withRoom();
    const [ring] = site.draw(rect(162, 102, 2, 2), { part: 'cut' });
    expect(ring!.tiles).toHaveLength(32);
    const two = withRoom();
    two.draw(rect(160, 100, 6, 6), { part: 'add' }, 1);
    expect(two.draw(rect(160, 100, 6, 6), { part: 'cut' }, 1)).toHaveLength(1);
    expect(two.read(rect(160, 100, 6, 6), { part: 'cut' })).toMatch(/whole building away/);
    expect(two.read(rect(166, 100, 2, 2), { part: 'cut' })).toMatch(/nothing of a building/);
  });

  it('gives a room that loses its doorway wall another way in', () => {
    const site = withRoom();
    const door = site.map.tileBuildings![0]!.storeys[0]!.doors![0]!;
    const [ground] = site.draw([[door[0], door[1]]], { part: 'cut' });
    expect(ground!.doors).toHaveLength(1);
    expect(ground!.doors![0]).not.toEqual(door);
  });

  it('puts doorways and pillars in, and takes them away with a second click', () => {
    const site = withRoom();
    const first = site.map.tileBuildings![0]!.storeys[0]!.doors![0]!;
    expect(site.read([[first[0], first[1]]], { part: 'door' })).toMatch(/only way in/);
    // At the end of a wall the doorway takes the tile before.
    const [ground] = site.draw([[165, 105]], { part: 'door', side: 'east' });
    expect(ground!.doors).toEqual([first, [165, 104, 'east']]);
    expect(ground!.windows).not.toContainEqual([165, 104, 'east']);
    expect(site.draw([[first[0], first[1]]], { part: 'door' })[0]!.doors).toEqual([[165, 104, 'east']]);
    expect(site.read([[163, 103]], { part: 'door' })).toMatch(/outside wall/);
    site.draw(rect(160, 100, 6, 6), { part: 'add' }, 1);
    expect(site.draw([[163, 104]], { part: 'pillar' })[0]!.pillars).toEqual([[163, 104]]);
    expect(site.draw([[163, 104]], { part: 'pillar' })[0]!.pillars).toBeUndefined();
    expect(site.read([[163, 104]], { part: 'pillar' }, 1)).toMatch(/holds up the storey above/);
  });

  it('takes away the windows of a stroke that starts on one', () => {
    const site = withRoom();
    const west = rect(160, 100, 1, 6);
    const windows = (s: StoreyPlan[]) => (s[0]!.windows ?? []).filter(([x, , side]) => x === 160 && side === 'west').map((w) => w[1]);
    const start = windows(site.map.tileBuildings![0]!.storeys)[0]!;
    const fromWindow = west.slice(start - 100);
    expect(windows(site.draw(fromWindow, { part: 'window', side: 'west' }))).toEqual([]);
    expect(windows(site.draw(west, { part: 'window', side: 'west' }))).toHaveLength(6);
  });

  it('lifts a new building on pillars', () => {
    const site = new Site();
    const storeys = site.draw(rect(160, 100, 9, 6), { part: 'building', lifted: true });
    expect(storeys).toHaveLength(2);
    expect(storeys[0]!.tiles).toEqual([]);
    expect(storeys[0]!.pillars).toEqual(expect.arrayContaining([[160, 100], [168, 100], [160, 105], [168, 105]]));
    expect(planProblems(storeys)).toEqual([]);
  });

  it('changes the look and storeys of a picked building', () => {
    const site = withRoom();
    const target = site.map.tileBuildings![0]!.id;
    const draft = site.read([[160, 100]], { storeys: 3 }, 0, { target });
    expect(typeof draft === 'string' ? draft : editWords(draft)).toMatch(/changed, 36 tiles, 3 storeys/);
    expect(site.draw([[160, 100]], { storeys: 3 }, 0, { target })).toHaveLength(3);
    expect(site.draw([[160, 100]], { storeys: 1 }, 0, { target })).toHaveLength(1);
  });

  it('slopes a roof and stands a chimney on it, which goes when its slope does', () => {
    const site = withRoom();
    expect(site.draw([[162, 102]], { part: 'roof' })[0]!.roof).toBe('hip');
    // On the middle of its south slope, not where two slopes meet.
    expect(site.read([[165, 105]], { part: 'chimney' })).toMatch(/one slope/);
    expect(site.draw([[162, 105]], { part: 'chimney' })[0]!.chimneys).toEqual([[162, 105]]);
    // A new storey over it takes its place and wears the same roof.
    const storeys = site.draw(rect(160, 100, 6, 6), { part: 'add' }, 1);
    expect(storeys[0]!.chimneys).toBeUndefined();
    expect(storeys[1]!.roof).toBe('hip');
    expect(site.read([[162, 102]], { part: 'roof' })).toMatch(/covers all of this one/);
    const target = site.map.tileBuildings![0]!.id;
    expect(site.draw([[160, 100]], { storeys: 2, roof: 'flat' }, 0, { target }).map((s) => s.roof)).toEqual([undefined, undefined]);
  });

  it('says where to start when a stroke is on no building', () => {
    expect(new Site().read([[160, 100]], { part: 'add' })).toMatch(/on or beside a building/);
    expect(new Site().read([[160, 100]], { part: 'building' }, 1)).toMatch(/stands on the ground/);
  });
});
