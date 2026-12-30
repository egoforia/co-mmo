import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: {} }));

const { HouseArt } = await import('../src/kit-house-view.ts');
const { hashString } = await import('@co-mmo/shared');

/** A picture that loads when the test says so. */
class SlowImage {
  static waiting: (() => void)[] = [];
  src = '';
  decode(): Promise<void> {
    return new Promise((done) => SlowImage.waiting.push(done));
  }
}

/** Just enough of a Phaser scene's textures to see what is added and removed. */
function fakeScene() {
  const textures = new Map<string, unknown>();
  const removed: string[] = [];
  const scene = {
    textures: {
      exists: (key: string) => textures.has(key),
      remove: (key: string) => (removed.push(key), textures.delete(key)),
      addImage: (key: string, img: unknown) => textures.set(key, img),
    },
  };
  return { scene, textures, removed };
}

const info = { key: 'temple-stone-6x9-abc', views: { outside: { picture: '/p.png', normal: '/n.png' } } };
/** The texture a view's picture is loaded as: named by the house, the view and the picture. */
const outside = `kit-house-temple-stone-6x9-abc-outside-${hashString('/p.png').toString(36)}`;

/** Lets every load finish, a step at a time (the normal map goes first, then the picture). */
async function finishLoads(): Promise<void> {
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => setTimeout(r, 0));
    SlowImage.waiting.splice(0).forEach((done) => done());
  }
}

describe('kit house pictures', () => {
  it('loads a house look once when two regions ask for it at the same time', async () => {
    vi.stubGlobal('Image', SlowImage);
    const { scene, textures, removed } = fakeScene();
    const art = new HouseArt(scene as never);
    const first = art.view(info as never, 'outside');
    const second = art.view(info as never, 'outside');
    await finishLoads();
    expect(await first).toBe(outside);
    expect(await second).toBe(outside);
    expect(removed, 'a picture in use was swapped out').toEqual([]);
    expect([...textures.keys()].sort()).toEqual([outside, `${outside}-normal`]);
    vi.unstubAllGlobals();
  });

  it('loads a new picture of a house as a texture of its own, never in place of the one standing', async () => {
    vi.stubGlobal('Image', SlowImage);
    const { scene, textures, removed } = fakeScene();
    const art = new HouseArt(scene as never);
    const first = art.view(info as never, 'outside');
    await finishLoads();
    const repainted = { ...info, views: { outside: { picture: '/p2.png', normal: '/n2.png' } } };
    const second = art.view(repainted as never, 'outside');
    await finishLoads();
    expect(await second).not.toBe(await first);
    expect(removed, 'a picture in use was swapped out').toEqual([]);
    expect(textures.has(outside)).toBe(true);
    vi.unstubAllGlobals();
  });

  it('remembers a house whose pictures loaded, while they stay loaded', () => {
    const { scene, textures } = fakeScene();
    const art = new HouseArt(scene as never);
    const known = { frame: { width: 10, height: 10, origin: [5, 9] as [number, number], u: 4 }, outside: 'a', inside: 'b', info: info as never, upper: new Map<number, string>() };
    expect(art.recall('house')).toBeUndefined();
    art.remember('house', known);
    expect(art.recall('house'), 'its pictures are not loaded').toBeUndefined();
    textures.set('a', {}).set('b', {});
    expect(art.recall('house')).toEqual(known);
    textures.delete('b');
    expect(art.recall('house'), 'a picture was let go').toBeUndefined();
  });
});
