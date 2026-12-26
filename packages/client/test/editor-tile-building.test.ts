import { describe, expect, it } from 'vitest';
import { ARCH_TESTBED_REGION, applyEdits, generateRegion, stampEdit, type RegionMap, type TilePoint } from '@co-mmo/shared';
import { EditorCore } from '../src/editor/core.ts';

// The Building tool in the editor: strokes on a building change it, the
// outline and what is wrong show while the stroke is drawn, and Select's
// card leads back to the tool.

const land = 'arch-testbed';

/** A land with a 6 × 6 building drawn by the tool itself. */
function drawn(): { map: RegionMap; core: EditorCore } {
  const map = generateRegion(ARCH_TESTBED_REGION);
  const core = new EditorCore();
  core.choose('tile-building');
  const { draft } = stroke(core, map, [160, 100], [165, 105]);
  applyEdits(map, [stampEdit(draft!, { id: 'b', by: 'Test', made: 0 }, {})]);
  return { map, core };
}

function stroke(core: EditorCore, map: RegionMap, from: TilePoint, to: TilePoint, level = 0) {
  core.press(land, map, from, level);
  core.drag(land, map, to);
  return core.release();
}

describe('the Building tool in the editor', () => {
  it('shows only the settings of the part being drawn, and how to draw it', () => {
    const core = new EditorCore();
    core.choose('tile-building');
    expect(core.settingsHtml()).toContain('name="storeys"');
    expect(core.turns()).toBe(false);
    core.set('part', 'door');
    expect(core.redraws('part')).toBe(true);
    expect(core.settingsHtml()).not.toContain('name="storeys"');
    expect(core.settingsHtml()).toContain('A doorway takes two tiles');
    expect(core.turns()).toBe(true);
    expect(core.turn(1)).toContain('East');
  });

  it('draws the outline the building will have, and says what is wrong, before the pointer is let go', () => {
    const { map, core } = drawn();
    core.set('part', 'add');
    core.press(land, map, [166, 100], 0);
    core.drag(land, map, [168, 103]);
    // The building stays open from where the stroke started.
    expect(core.worksAt([168, 103])).toEqual([166, 100]);
    expect(core.aimAt(map, [168, 103], 0)).toEqual({ character: false });
    // Its new east wall, as a thin line along the tiles.
    expect(core.outlines(land, map, [168, 103], 0)).toContainEqual({ x: 168.8, y: 101, w: 0.2, h: 1, tone: 'held' });
    core.cancel();
    core.press(land, map, [180, 100], 0);
    expect(core.aimAt(map, [180, 100], 0)?.problem).toContain('on or beside a building');
    expect(core.release()).toEqual({ say: expect.stringContaining('on or beside a building') as string });
  });

  it('is reached from a picked building, whose card changes its look and storeys', () => {
    const { map, core } = drawn();
    core.choose('select');
    core.press(land, map, [162, 102], 0);
    const card = core.settingsHtml();
    expect(card).toContain('data-pick="draw"');
    expect(card).not.toContain('insp.tile-building.part');
    core.set('insp.tile-building.storeys', '2');
    expect(core.pickAction('apply:tile-building').draft).toMatchObject({ kind: 'tile-building', target: 'b:tile-building:0', storeys: [{}, {}] });
    core.pickAction('draw');
    expect(core.current().id).toBe('tile-building');
    expect(core.settings().part).toBe('add');
  });
});
