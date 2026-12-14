import { describe, expect, it } from 'vitest';
import { cardBadges, itemHtml, needsAttention, shortModel } from '../src/art-ui/item-card.ts';
import type { ArtItem } from '../src/art-ui/state.ts';

const item = (more: Partial<ArtItem> = {}): ArtItem => ({
  id: 'spot-flax',
  name: 'Flax Patch',
  url: '/art/spot-flax.png',
  source: 'redone',
  place: { tab: 'biomes', page: 'Sanctum' },
  recipe: { steps: [{ model: 'openai/gpt-image-2' }] },
  estimateUsd: 0.047,
  repaintable: true,
  takesNote: true,
  versions: [{ id: 'v1', url: '/art/old.png' }],
  normalPaintable: true,
  ...more,
} as ArtItem);

describe('the tidy picture card', () => {
  it('names the model short, with the full words on hover', () => {
    expect(shortModel('openai/gpt-image-2')).toBe('gpt-image-2');
    expect(shortModel('gemini-3.1-flash-image')).toBe('gemini-3.1-flash-image');
    expect(cardBadges(item(), false)[0]).toEqual({ text: 'gpt-image-2', title: 'painted again here · openai/gpt-image-2' });
  });

  it('shows checks, versions and the queue as badges', () => {
    const words = cardBadges(item({ check: { pass: false, why: 'too bright', tries: 2 } }), true).map((b) => b.text);
    expect(words).toEqual(['gpt-image-2', '✗ check', '2 versions', 'in queue']);
  });

  it('has one paint button and puts the rest in the ⋯ menu, with no normal map on the card', () => {
    const html = itemHtml(item());
    expect(html.match(/<button/g)?.length).toBe(3);
    expect(html).toContain('Paint again · $0.047');
    expect(html).toContain('<details class="card-more">');
    expect(html).not.toContain('normal map');
    expect(html).not.toContain('Preview the light');
  });

  it('marks the cards that need the Owner\'s eye', () => {
    expect(needsAttention(item())).toBe(false);
    expect(needsAttention(item({ source: 'missing' }))).toBe(true);
    expect(needsAttention(item({ standIn: { id: 'rock' } }))).toBe(true);
    expect(needsAttention(item({ check: { pass: false, tries: 1 } }))).toBe(true);
    expect(itemHtml(item({ source: 'missing' }))).toContain('class="art-item missing needs"');
  });
});
