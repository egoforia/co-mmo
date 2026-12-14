import { describe, expect, it } from 'vitest';
import type { SceneryMotion } from '@co-mmo/shared';
import { partPose, partStyle, sceneryPageHtml } from '../src/art-studio/scenery-page.ts';
import type { StudioAsset } from '../src/art-studio/browser.ts';

const flame: SceneryMotion = { kind: 'flicker', box: [0.4, 0.1, 0.6, 0.3], strength: 0.5, seconds: 1 };

describe('the Scenery motion page', () => {
  it('shows each part as its box of the painted picture, turning from its base', () => {
    const style = partStyle(flame);
    expect(style).toContain('left:40%;top:10%;width:20%;height:20%');
    expect(style).toContain('background-size:500% 500%');
    expect(style).toContain('background-position:50% 12.5%');
    expect(style).toContain('transform-origin:50% 100%');
  });

  it('poses the preview as the game does', () => {
    expect(partPose(flame, 0, 0).transform).toMatch(/^translate\(0%, 0%\) rotate\(0deg\) scale\(/);
    expect(Number(partPose({ ...flame, kind: 'drift' }, 0.9, 0).opacity)).toBeLessThan(0.2);
  });

  it('lists the parts with their settings, and offers to stop it moving once saved', () => {
    const a = { id: 'lamp', name: 'Lamp', group: 'pieces', thumb: '/art/lamp.png', status: 'painted' } as StudioAsset;
    const html = sceneryPageHtml(a, 'make it flicker', [flame, { ...flame, kind: 'drift', up: true }], 1, true);
    expect(html.match(/class="motion-part"/g)).toHaveLength(4);
    expect(html).toContain('make it flicker');
    expect(html).toContain('data-part-up checked');
    expect(html).toContain('data-motion-clear');
    expect(sceneryPageHtml(a, '', [], 0, false)).toContain('No moving parts yet.');
  });
});
