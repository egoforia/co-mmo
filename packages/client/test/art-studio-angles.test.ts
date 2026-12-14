import { describe, expect, it } from 'vitest';
import { angleSlot, anglesBodyHtml } from '../src/art-studio/angles-panel.ts';
import { batchBarHtml, farSideEntries } from '../src/art-studio/batch.ts';
import type { ArtItem } from '../src/art-ui/state.ts';

describe("the Studio's Angles section", () => {
  it('shows the mirror for free, away only once painted', () => {
    expect(angleSlot('mirrored', '/art/b.png', {})).toEqual({ src: '/art/b.png', flip: true, note: 'Mirrored, free' });
    expect(angleSlot('behind', '/art/b.png', {}).src).toBeUndefined();
    expect(angleSlot('behind-mirrored', '/art/b.png', { behind: '/w/b--behind.png' })).toMatchObject({ src: '/w/b--behind.png', flip: true });
    expect(angleSlot('mirrored', '/art/b.png', { mirrored: '/w/b--mirrored.png' })).toMatchObject({ src: '/w/b--mirrored.png', flip: false });
  });

  it('offers a reviewed paint beside every way but the picture itself', () => {
    const html = anglesBodyHtml('sea-cave-boulder', '/art/b.png', {}, 0.047);
    expect(html.match(/data-art-review/g)).toHaveLength(3);
    expect(html).toContain('sea-cave-boulder--behind');
    expect(html).toContain('class="flipped"');
  });
});

describe('painting the far side of a batch', () => {
  const item = (id: string, kind: string): ArtItem => ({ id, name: id, kind, url: `/art/${id}.png`, source: 'shipped', place: { tab: 'biomes', page: 'Sea cave' }, estimateUsd: 0.047, repaintable: true, takesNote: true } as ArtItem);
  it('queues set pieces and props seen from behind, not items', () => {
    const items = [item('boulder', 'set-piece'), item('sword', 'item')];
    expect(farSideEntries(items, ['boulder', 'sword'])).toEqual([
      { kind: 'paint', targetId: 'boulder--behind', label: 'Paint boulder from behind', category: 'Sea cave', estimateUsd: 0.047, ask: { kind: 'paint', asset: 'boulder--behind' } },
    ]);
    expect(batchBarHtml(items, ['boulder'])).toContain('Paint 1 from behind');
  });
});
