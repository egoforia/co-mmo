import { describe, expect, it } from 'vitest';
import { repeatHtml, repeatScene } from '../src/art-studio/repeat-preview.ts';

const all = ['woods-moss', 'woods-path', 'woods-pool'].map((id) => ({ id, name: id, status: 'painted' as const, thumb: `/art/${id}.png` }));

describe('repeat preview', () => {
  it('lays a ground beside its land’s other ground and water', () => {
    const scene = repeatScene({ id: 'woods-path', land: 'whispering-woods', name: 'Path' }, '/art/woods-path.png', all);
    expect(scene.map((p) => p.url)).toEqual(['/art/woods-path.png', '/art/woods-moss.png', '/art/woods-pool.png']);
  });

  it('lays water as a pool in its land’s ground, and a floor alone', () => {
    expect(repeatScene({ id: 'woods-pool', land: 'whispering-woods', name: 'Pool' }, '/art/woods-pool.png', all).map((p) => [p.url, p.w])).toEqual([['/art/woods-moss.png', 14], ['/art/woods-pool.png', 6]]);
    expect(repeatScene({ id: 'woods-cave-floor', land: 'whispering-woods', name: 'Floor' }, '/art/f.png', all)).toHaveLength(1);
  });

  it('turns the square plane into the game’s 2:1 diamonds', () => {
    const html = repeatHtml(repeatScene({ id: 'x-floor', name: 'X' }, '/art/x.png', []), 0.5);
    expect(html).toContain('width:1120px;height:560px');
  });
});
