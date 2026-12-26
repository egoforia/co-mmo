import { describe, expect, it } from 'vitest';
import {
  NPC_GEAR,
  NPC_SILHOUETTE_NOTES,
  gearPlacement,
  projectCarrySide,
  walkerGear,
} from '../src/assets/npc-gear.ts';
import { LOOK_GEAR, waysSheetPrompt } from '../src/assets/walk-video.ts';

describe('3D carry-side projection and NPC gear placement', () => {
  it('projects anatomical left/right sides to rigid 3D viewer coordinates across all four IsoWays', () => {
    expect(projectCarrySide('front-left', 'left')).toEqual({ viewerSide: 'right', near: true, behind: false });
    expect(projectCarrySide('front-left', 'right')).toEqual({ viewerSide: 'left', near: false, behind: true });

    expect(projectCarrySide('front-right', 'left')).toEqual({ viewerSide: 'right', near: false, behind: true });
    expect(projectCarrySide('front-right', 'right')).toEqual({ viewerSide: 'left', near: true, behind: false });

    expect(projectCarrySide('back-left', 'left')).toEqual({ viewerSide: 'left', near: true, behind: false });
    expect(projectCarrySide('back-left', 'right')).toEqual({ viewerSide: 'right', near: false, behind: true });

    expect(projectCarrySide('back-right', 'left')).toEqual({ viewerSide: 'left', near: false, behind: true });
    expect(projectCarrySide('back-right', 'right')).toEqual({ viewerSide: 'right', near: true, behind: false });
  });

  it('keeps flank-fore-aft depth accurate for Watcher Vail bow on the left flank', () => {
    const vail = NPC_GEAR['frostpeak-vail']!;
    expect(vail.some((g) => g.item.includes('longbow') && g.side === 'left' && g.carryAxis === 'flank-fore-aft')).toBe(true);

    const fl = gearPlacement(vail, 'front-left');
    const bl = gearPlacement(vail, 'back-left');
    const fr = gearPlacement(vail, 'front-right');
    const br = gearPlacement(vail, 'back-right');

    expect(fl).toContain("viewer's RIGHT");
    expect(fl).toContain('IN FRONT of the body and cloak');

    expect(bl).toContain("viewer's LEFT");
    expect(bl).toContain('IN FRONT of the body and cloak');

    expect(fr).toContain("viewer's RIGHT");
    expect(fr).toContain('BEHIND the body and cloak');

    expect(br).toContain("viewer's LEFT");
    expect(br).toContain('BEHIND the body and cloak');
  });

  it('applies symmetric flank-fore-aft depth for a right-side elongated prop', () => {
    const rightSpear = [{ item: 'long spear', side: 'right' as const, carryAxis: 'flank-fore-aft' as const }];

    expect(gearPlacement(rightSpear, 'front-right')).toContain('IN FRONT of the body and cloak');
    expect(gearPlacement(rightSpear, 'back-right')).toContain('IN FRONT of the body and cloak');
    expect(gearPlacement(rightSpear, 'front-left')).toContain('BEHIND the body and cloak');
    expect(gearPlacement(rightSpear, 'back-left')).toContain('BEHIND the body and cloak');
  });

  it('enforces Sir Alder helmet plume, front-only oak-leaf crest, and plain back cape', () => {
    const alder = NPC_GEAR['woods-old-knight']!;

    const fl = gearPlacement(alder, 'front-left');
    expect(fl).toContain("viewer's RIGHT");
    expect(fl).toContain('sweeping dark forest-green feather plume arching from the helmet');
    expect(fl).toContain('golden tarnished-brass oak-leaf crest on the breastplate');
    expect(fl).toContain('IN FRONT of the body');

    const br = gearPlacement(alder, 'back-right');
    expect(br).toContain('MUST NOT be painted on the back or cape');
    expect(br).toContain(NPC_SILHOUETTE_NOTES['woods-old-knight']!);
    expect(br).toContain('fully seen on the back');
  });

  it('prevents duplicating Sister Amala single-hip lantern onto the opposite hip', () => {
    const amala = NPC_GEAR['sanctum-pilgrim']!;

    const fl = gearPlacement(amala, 'front-left');
    expect(fl).toContain("single item on wearer's left only");
    expect(fl).toContain('do NOT duplicate or mirror onto the right side');

    const bl = gearPlacement(amala, 'back-left');
    expect(bl).toContain("viewer's LEFT");
    expect(bl).toContain('do NOT duplicate or mirror onto the right side');
  });

  it('preserves Ysolde sleeveless A-line cape silhouette invariant in all views', () => {
    const ysolde = NPC_GEAR['frostpeak-ysolde']!;
    const note = NPC_SILHOUETTE_NOTES['frostpeak-ysolde']!;

    expect(gearPlacement(ysolde, 'front-left')).toContain(`garment silhouette: ${note}`);
    expect(gearPlacement(ysolde, 'back-right')).toContain(`garment silhouette: ${note}`);
  });

  it('keeps LOOK_GEAR empty while exposing all 14 NPC anchors via walkerGear and waysSheetPrompt', () => {
    expect(Object.keys(LOOK_GEAR)).toEqual([]);
    expect(Object.keys(NPC_GEAR).length).toBe(14);
    expect(walkerGear('unknown-player-look')).toEqual([]);
    expect(walkerGear('frostpeak-vail')).toEqual(NPC_GEAR['frostpeak-vail']);

    const sheetPrompt = waysSheetPrompt('Watcher Vail', walkerGear('frostpeak-vail'));
    expect(sheetPrompt).toContain('fore-and-aft along the near left flank');
    expect(sheetPrompt).toContain('fore-and-aft along the far left flank');
    expect(sheetPrompt).toContain('dark roc-feathered arrow fletchings rising above the shoulder');
  });
});
