import { describe, expect, it } from 'vitest';
import { recolourAllWords, batchBarHtml, batchEntries } from '../src/art-studio/batch.ts';
import { fromHsl, paletteOf, recolour, recolourWords, shiftedHex, toHsl } from '../src/art-studio/palette.ts';
import type { ArtItem } from '../src/art-ui/state.ts';

/** RGBA pixels: `n` of each colour, plus clear and magenta ones that never count. */
function pixels(colours: [number, number, number, number][]): number[] {
  const out: number[] = [0, 0, 0, 0, 255, 0, 255, 255];
  for (const [r, g, b, n] of colours) for (let i = 0; i < n; i++) out.push(r, g, b, 255);
  return out;
}

describe("a picture's palette", () => {
  it('lists its main colours, most used first, joining near ones', () => {
    const swatches = paletteOf(pixels([[200, 40, 40, 60], [205, 44, 42, 10], [30, 60, 200, 30]]));
    expect(swatches.map((s) => s.hex)).toEqual(['#c92928', '#1e3cc8']);
    expect(swatches[0]!.share).toBeCloseTo(0.7);
  });

  it('turns colours round the hue wheel and back', () => {
    const [h, s, l] = toHsl(200, 40, 40);
    expect(fromHsl(h, s, l).map(Math.round)).toEqual([200, 40, 40]);
    expect(shiftedHex('#c82828', { hue: 120, saturation: 0, lightness: 0 })).toBe('#28c828');
  });

  it('changes only the pixels near the picked colours, in the preview copy', () => {
    const data = pixels([[200, 40, 40, 2], [30, 60, 200, 2]]);
    expect(recolour(data, ['#c82828'], { hue: 120, saturation: 0, lightness: 0 })).toBe(2);
    expect(data.slice(8, 11)).toEqual([40, 200, 40]);
    expect(data.slice(16, 19)).toEqual([30, 60, 200]);
  });

  it('asks the repaint for each change, with the preview as a guide', () => {
    const words = recolourWords(['#c82828'], { hue: 120, saturation: 0, lightness: 0 });
    expect(words).toContain('#c82828 to #28c828');
    expect(words).toContain('first reference picture');
  });
});

describe('recolouring a batch', () => {
  const item = (id: string, more: Partial<ArtItem> = {}): ArtItem => ({
    id, name: id, source: 'redone', url: `/art/${id}.png`, place: { tab: 'items', page: 'Herbs' }, estimateUsd: 0.047, repaintable: true, takesNote: true, ...more,
  } as ArtItem);
  const items = [item('flax'), item('wished:herb'), item('nettle', { url: undefined })];

  it('queues each picture painted from itself, told the colour words', () => {
    expect(batchEntries(items, ['flax', 'wished:herb', 'nettle'], 'autumn reds')).toEqual([
      { kind: 'paint', targetId: 'flax', label: 'Recolour flax', category: 'Herbs', estimateUsd: 0.047, ask: { kind: 'paint', asset: 'flax', note: recolourAllWords('autumn reds') } },
    ]);
    expect(batchBarHtml(items, ['flax', 'nettle'])).toContain('Recolour 1');
    expect(batchBarHtml(items, ['nettle'])).not.toContain('Recolour');
  });
});
