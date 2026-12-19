import { describe, expect, it } from 'vitest';
import { batchBarHtml, shippedBackIds } from '../src/art-studio/batch.ts';
import { olderNoticeHtml, olderSplit, olderWalks } from '../src/art-studio/older-notice.ts';
import { cardBadges, needsAttention } from '../src/art-ui/item-card.ts';
import type { ArtItem } from '../src/art-ui/state.ts';

const item = (id: string, more: Partial<ArtItem> = {}): ArtItem => ({
  id, name: id, source: 'redone', place: { tab: 'monsters', page: 'Frostpeak' }, estimateUsd: 0.047, repaintable: true, takesNote: true, ...more,
} as ArtItem);
const older = (id: string, kind = 'monster') => ({ id, kind, paintedAt: 1, shippedAt: 2 });

describe('pictures painted here that hide a newer shipped one', () => {
  const shipped = { url: '/art/x.png' };
  const items = [item('frostpeak-snow-hare', { shipped, shippedNewer: true }), item('sanctum-meadow', { shipped }), item('wished-thing')];

  it('flags the card and keeps it under Needs attention', () => {
    expect(cardBadges(items[0]!, false).map((b) => b.text)).toContain('older than shipped');
    expect(needsAttention(items[0]!)).toBe(true);
    expect(cardBadges(items[1]!, false).map((b) => b.text)).not.toContain('older than shipped');
  });

  it('tells the Owner how many there are on the Paint and Animate workspaces, and names the walks apart', () => {
    const list = [older('frostpeak-snow-hare'), older('bramble-ursine-walk-front-left', 'walk')];
    expect(olderSplit(items, list)).toEqual({ cards: ['frostpeak-snow-hare'], others: [list[1]] });
    const html = olderNoticeHtml({ id: 'paint' }, items, list);
    expect(html).toContain('2 pictures painted here are older than the picture the game ships now.');
    expect(html).toContain('Pick it for the batch');
    expect(html).toContain('1 walk or other picture without a card');
    expect(html).toMatch(/data-older="walks" data-walks="[^"]*bramble-ursine-walk-front-left[^"]*">Use the shipped walk</);
    expect(olderWalks(list)).toEqual([{ id: 'bramble-ursine-walk-front-left', walker: 'bramble-ursine', direction: 'front-left', paintedAt: 1 }]);
    expect(html).toContain('bramble-ursine-walk-front-left');
    // "Keep mine" carries every listed picture with the shipped time the Owner saw.
    const keep = /data-older="keep" data-keep="([^"]*)">Keep mine for all 2</.exec(html)?.[1];
    expect(JSON.parse(keep!.replace(/&#34;/g, '"'))).toEqual([{ id: 'frostpeak-snow-hare', shippedAt: 2 }, { id: 'bramble-ursine-walk-front-left', shippedAt: 2 }]);
    expect(olderNoticeHtml({ id: 'animate' }, items, list)).toContain('older-notice');
    expect(olderNoticeHtml({ id: 'sound' }, items, list)).toBe('');
    expect(olderNoticeHtml({ id: 'paint' }, [item('a')], [])).toBe('');
  });

  it('offers the shipped picture back for the picked repaints that have one', () => {
    expect(shippedBackIds(items, ['frostpeak-snow-hare', 'sanctum-meadow', 'wished-thing'])).toEqual(['frostpeak-snow-hare', 'sanctum-meadow']);
    expect(batchBarHtml(items, ['frostpeak-snow-hare', 'wished-thing'])).toContain('Use the shipped picture for 1');
    expect(batchBarHtml(items, ['wished-thing'])).not.toContain('Use the shipped picture');
  });
});
