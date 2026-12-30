import { WORLD_REGIONS, generateRegion, landmarkBox } from '@co-mmo/shared';
import { describe, expect, it } from 'vitest';
import { EditorCore } from '../src/editor/core.ts';
import { keyAction } from '../src/editor/edit-keys.ts';

// Select a piece standing in the land, then turn it: the inspector's Way it
// stands fold, and R / Shift R turning the pick at once (kinds/turn.ts).

const key = (k: string, more: Partial<KeyboardEvent> = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...more }) as KeyboardEvent;
const map = generateRegion(WORLD_REGIONS.find((r) => r.id === 'sanctum')!);
const stones = map.landmarks.find((l) => l.asset === 'sanctum-standing-stones')!;
const box = landmarkBox(stones);

describe('turning a picked piece', () => {
  it('shows how it stands now in a Way it stands fold', () => {
    const core = new EditorCore();
    core.press('sanctum', map, [box.left, box.top], 0);
    const html = core.settingsHtml();
    expect(html).toContain('Way it stands');
    expect(html).toContain('Turn it');
    expect(core.inspector.value('turn', 'angle')).toBe('painted');
  });

  it('turns it by name with the fold\'s button, and with R and Shift R at once', () => {
    const core = new EditorCore();
    expect(keyAction(key('r'), core, {})).toBeUndefined();
    core.press('sanctum', map, [box.left, box.top], 0);
    expect(keyAction(key('r'), core, {})).toEqual({ turn: 1 });
    expect(core.turnPick(1)).toEqual({ draft: { kind: 'turn', at: [box.left, box.top], angle: 'mirrored', target: stones.id, level: 0 }, region: 'sanctum' });
    expect(core.turnPick(-1)?.draft).toMatchObject({ kind: 'turn', angle: 'painted' });
    expect(core.turnPick(-1)?.draft).toMatchObject({ kind: 'turn', angle: 'behind-mirrored' });
    core.set('insp.turn.angle', 'behind');
    expect(core.pickAction('apply:turn').draft).toMatchObject({ kind: 'turn', angle: 'behind', target: stones.id });
  });
});
