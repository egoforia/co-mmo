import { describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({ default: { WEBGL: 2 } }));
vi.mock('../src/world-scene/atmosphere.ts', () => ({ CONTACT_SHADOW_KEY: 'pad', SHOWN: { shadow: { tint: 0x0b0a12, alpha: 0.4 } } }));

const { addGroundShadows, shadowsBox } = await import('../src/world-scene/ground-shadows.ts');

/** A scene that remembers the layer it was asked for. */
function fakeScene(type: number, painted: boolean) {
  const members: { x: number; scaleX: number; scaleY: number; alpha: number }[] = [];
  const layer = { frame: { realWidth: 200, realHeight: 100 }, members, addMember(m: never) { members.push(m); return layer; }, setData: () => layer, setDepth: vi.fn(() => layer) };
  return { layer, scene: { game: { renderer: { type } }, textures: { exists: () => painted }, add: { spriteGPULayer: vi.fn(() => layer) } } };
}

const TWO = [{ x: 100, y: 50, width: 80 }, { x: 300, y: 90, width: 40 }];

describe('the shadows under a chunk\'s trees and rocks', () => {
  it('lie in a box round them all, each half as tall as it is wide', () => {
    expect(shadowsBox(TWO)).toEqual({ left: 60, top: 30, right: 320, bottom: 100 });
  });

  it('go in one layer, each at its place and size', () => {
    const { scene, layer } = fakeScene(2, true);
    expect(addGroundShadows(scene as never, TWO, -7)).toBe(layer);
    expect(scene.add.spriteGPULayer).toHaveBeenCalledWith('pad', 2);
    expect(layer.members.map(({ x, scaleX, scaleY, alpha }) => ({ x, scaleX, scaleY, alpha }))).toEqual([
      { x: 100, scaleX: 0.4, scaleY: 0.4, alpha: 0.4 },
      { x: 300, scaleX: 0.2, scaleY: 0.2, alpha: 0.4 },
    ]);
    expect(layer.setDepth).toHaveBeenCalledWith(-7);
  });

  it('are left out without WebGL, before the pad is painted, or with nothing to stand on them', () => {
    expect(addGroundShadows(fakeScene(1, true).scene as never, TWO, 0)).toBeUndefined();
    expect(addGroundShadows(fakeScene(2, false).scene as never, TWO, 0)).toBeUndefined();
    expect(addGroundShadows(fakeScene(2, true).scene as never, [], 0)).toBeUndefined();
  });
});
