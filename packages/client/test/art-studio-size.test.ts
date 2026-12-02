import { describe, expect, it } from 'vitest';
import { inspectorHtml } from '../src/art-studio/inspector.ts';
import { sizePanelHtml } from '../src/art-studio/size-tool.ts';
import type { StudioAsset } from '../src/art-studio/browser.ts';

const person = { id: 'sanctum-pilgrim', name: 'Pilgrim', group: 'characters', status: 'painted', place: { tab: 'characters', walker: 'sanctum-pilgrim' }, sizes: [{ npc: 'sister-amala', name: 'Sister Amala' }, { npc: 'brother-paul', name: 'Brother Paul', size: 'small' }] } as StudioAsset;
const wolf = { id: 'woods-thorn-wolf', name: 'Thorn Wolf', group: 'monsters', status: 'painted', place: { tab: 'monsters', walker: 'woods-thorn-wolf' }, sizes: [{ creature: 'thorn-wolf', name: 'Thorn Wolf', size: 'high', own: 'medium' }] } as StudioAsset;

describe("the Inspector's Size", () => {
  it('offers each person drawn with a picture the five sizes, standing as painted until one is chosen', () => {
    const html = sizePanelHtml(person);
    expect(html).toContain('data-npc="sister-amala"');
    expect(html).toContain('data-npc="brother-paul"');
    expect(html).toContain('data-art="sanctum-pilgrim"');
    expect(html.match(/As painted \(not chosen yet\)<\/option>/g)).toHaveLength(1);
    expect(html).toContain('<option value="small" selected>');
    expect(html.match(/<option value="\w+"/g)).toHaveLength(10);
    expect(html).toContain('Players always stand');
    expect(inspectorHtml(person)).toContain('Save size');
  });

  it("picks a monster's size now and marks the one it comes with", () => {
    const html = sizePanelHtml(wolf);
    expect(html).toContain('data-creature="thorn-wolf"');
    expect(html).toContain('<option value="high" selected>');
    expect(html).toContain('(its own)');
    expect(html).not.toContain('As painted');
  });

  it('is left out for things that do not walk', () => {
    expect(sizePanelHtml({ ...wolf, group: 'pieces', sizes: undefined } as StudioAsset)).toBe('');
  });
});
