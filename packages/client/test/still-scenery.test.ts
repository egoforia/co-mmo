import { describe, expect, it, vi } from 'vitest';

// What Phaser's own GameObject does when it is let go (its destroy, in Phaser's src/gameobjects/GameObject.js),
// down to hiding it by setting `visible`: Phaser itself needs a browser to load.
vi.mock('phaser', () => {
  class GameObject {
    active = true;
    declare visible: boolean;
    constructor(public scene: unknown, public type: string) {}
    destroy(): void {
      this.active = false;
      this.visible = false;
      this.scene = undefined;
    }
  }
  return { default: { WEBGL: 2, BlendModes: { NORMAL: 0 }, GameObjects: { GameObject }, Scenes: { Events: { SHUTDOWN: 'shutdown' } } } };
});
vi.mock('../src/still-pipeline.ts', () => ({ LIT_STILL: 'still', STILL_PAGE: 4 }));

const { stillGroup } = await import('../src/world-scene/still-scenery.ts');

/** A scene with one picture in it, and the stills last sent to its graphics card. */
function fakeScene() {
  const sent: { tint: number }[][] = [];
  const node = { room: 100, send: (stills: { tint: number }[]) => sent.push([...stills]) };
  const main = { worldView: { left: 0, right: 100, top: 0, bottom: 100 } };
  const cameras = { main, getVisibleChildren: (children: unknown[]) => children };
  const events = { on: vi.fn(), once: vi.fn(), off: vi.fn() };
  const scene = {
    cameras, events, lights: { active: true },
    game: { renderer: { type: 2, renderNodes: { getNode: () => node } } },
    textures: { getFrame: () => ({ realWidth: 10, realHeight: 10 }) },
  };
  return { scene: scene as never, sent, frame: () => cameras.getVisibleChildren.call(cameras, [], ...([main] as unknown as [])) as unknown[] };
}

const HERE = { x: 50, y: 50, originX: 0.5, originY: 1, scale: 1, flip: false, depth: 1 };

describe('the trees and rocks of a chunk', () => {
  it('are let go with the chunk, and the rest are still drawn', () => {
    const { scene, sent, frame } = fakeScene();
    const [near, far] = [stillGroup(scene)!, stillGroup(scene)!];
    near.stand('land', 'tree', HERE);
    far.stand('land', 'tree', HERE);
    expect(frame()).toHaveLength(1);
    expect(sent.at(-1)).toHaveLength(2);
    far.destroy();
    expect(frame()).toHaveLength(1);
    expect(sent.at(-1)).toHaveLength(1);
    near.destroy();
    expect(frame()).toHaveLength(0);
  });

  it('hide and come back as one', () => {
    const { scene, frame } = fakeScene();
    const group = stillGroup(scene)!;
    group.stand('land', 'tree', HERE);
    group.visible = false;
    expect(frame()).toHaveLength(0);
    group.setVisible(true);
    expect(frame()).toHaveLength(1);
  });
});
