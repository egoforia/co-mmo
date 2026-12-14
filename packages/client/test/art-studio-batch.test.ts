import { describe, expect, it } from 'vitest';
import { batchBarHtml, batchEntries } from '../src/art-studio/batch.ts';
import { spendLevel, spendMeterHtml } from '../src/art-studio/spend-meter.ts';
import type { ArtItem } from '../src/art-ui/state.ts';

const item = (id: string, more: Partial<ArtItem> = {}): ArtItem => ({
  id, name: id, source: 'redone', place: { tab: 'items', page: 'Weapons' }, estimateUsd: 0.047, repaintable: true, takesNote: true, ...more,
} as ArtItem);

describe('painting several pictures at once', () => {
  const items = [item('sword'), item('axe', { source: 'missing' }), item('shared', { repaintable: false })];

  it('queues only the pictures that can be painted, each as its own paint', () => {
    expect(batchEntries(items, ['sword', 'axe', 'shared', 'gone'])).toEqual([
      { kind: 'paint', targetId: 'sword', label: 'Repaint sword', category: 'Weapons', estimateUsd: 0.047 },
      { kind: 'paint', targetId: 'axe', label: 'Paint axe', category: 'Weapons', estimateUsd: 0.047 },
    ]);
  });

  it('shows how many are picked and the total price', () => {
    const bar = batchBarHtml(items, ['sword', 'axe', 'shared']);
    expect(bar).toContain('3 picked');
    expect(bar).toContain('Add 2 to the queue · about $0.094');
    expect(batchBarHtml(items, [])).toBe('');
    expect(batchBarHtml(items, ['shared'])).toContain('None of these can be painted here.');
  });
});

describe('the spend meter', () => {
  const b = { spentUsd: 10, monthlyUsd: 70, warn: false, todayUsd: 1, dailyUsd: 10 };
  it('says today against its cap and the month against the budget', () => {
    expect(spendMeterHtml(b)).toContain('Today $1.00/$10 · Month $10.00/$70');
    expect(spendMeterHtml(undefined)).toBe('');
  });

  it('turns amber near a limit and red when painting is paused', () => {
    expect(spendLevel(b)).toBe('calm');
    expect(spendLevel({ ...b, todayUsd: 8.5 })).toBe('near');
    expect(spendLevel({ ...b, warn: true })).toBe('near');
    expect(spendLevel({ ...b, paused: true })).toBe('spent');
  });
});
