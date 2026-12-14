import { describe, expect, it } from 'vitest';
import { filmHtml, filmReviewHtml } from '../src/art-studio/scenery-film.ts';

describe('filming scenery in the Studio', () => {
  it('offers a review first, waits while filming, and says why it failed', () => {
    expect(filmHtml({})).toContain('Review filming it');
    expect(filmHtml({ status: { state: 'filming' } })).toMatch(/Filming…[\s\S]*disabled/);
    expect(filmHtml({ status: { state: 'failed', why: 'The day\'s clips are used up.' } })).toContain('clips are used up');
  });

  it('plays a filmed loop as the game will, and can stop it', () => {
    const html = filmHtml({ clip: { file: 'wished-art/scenery-clips/lamp.png?v=1', kind: 'clip', width: 1600, height: 200, frames: 16, cycleSeconds: 5 } });
    expect(html).toContain("url('/wished-art/scenery-clips/lamp.png?v=1')");
    expect(html).toContain('--frames:16');
    expect(html).toContain('aspect-ratio:100 / 200');
    expect(html).toContain('data-film-drop');
    expect(html).toContain('Film it again');
  });

  it('shows everything sent and the price before paying', () => {
    const html = filmReviewHtml({ model: 'minimax/h3-lite', prompt: 'Animate <this>', seconds: 5, estimateUsd: 0.2, first: 'data:image/png;base64,AA', fingerprint: 'f' });
    expect(html).toContain('Animate &#60;this&#62;');
    expect(html).toContain('Film it · about $0.20');
    expect(html).toContain('data:image/png;base64,AA');
  });
});
