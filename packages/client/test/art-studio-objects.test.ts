import { describe, expect, it } from 'vitest';
import { groupObjects, objectsBodyHtml, objectsPanelHtml } from '../src/art-studio/objects-panel.ts';
import type { StudioAsset } from '../src/art-studio/browser.ts';

const list = {
  model: 'gemini-3.8-flash',
  usd: 0.001,
  objects: [
    { name: 'flower', box: [0.1, 0.1, 0.2, 0.3] as [number, number, number, number] },
    { name: 'border', box: [0, 0.5, 1, 1] as [number, number, number, number] },
    { name: 'flower', box: [0.5, 0.1, 0.6, 0.3] as [number, number, number, number] },
  ],
};

describe('the Objects section', () => {
  it('groups alike things by name, first seen first', () => {
    expect(groupObjects(list.objects)).toEqual([{ name: 'flower', indexes: [0, 2] }, { name: 'border', indexes: [1] }]);
  });

  it('offers to find them, then lists them with a box each on the picture', () => {
    expect(objectsBodyHtml('/p.png', undefined)).toContain('Find its objects · under $0.01');
    const html = objectsBodyHtml('/p.png', list);
    expect(html).toContain('<span>flower</span> <small>×2</small>');
    expect(html).toContain('data-objs="0,2"');
    expect(html).toContain('left:10%;top:10%;width:10%;height:20%');
  });

  it('is offered only for pictures of their own, not walkers or sounds', () => {
    const a = { id: 'x', group: 'scenery', status: 'painted', thumb: '/x.png' } as StudioAsset;
    expect(objectsPanelHtml(a)).toContain('data-objects-for="x"');
    expect(objectsPanelHtml({ ...a, group: 'monsters' })).toBe('');
    expect(objectsPanelHtml({ ...a, status: 'stand-in' })).toBe('');
    expect(objectsPanelHtml({ ...a, thumb: undefined })).toBe('');
  });
});
