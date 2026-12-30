import { describe, expect, it } from 'vitest';
import { CULL_SLICES, apart, cullAll, cullOffscreen, cullSlice, grownView, layerBox, pictureBox } from '../src/world-scene/cull.ts';
import { markScenery } from '../src/world-scene/park.ts';

describe('culling pictures off screen', () => {
  const view = grownView({ x: 0, y: 0, width: 1000, height: 800 });

  it('grows the view by a quarter on each side', () => {
    expect(view).toEqual({ left: -250, top: -200, right: 1250, bottom: 1000 });
  });

  it('places a picture by its origin', () => {
    expect(pictureBox(100, 200, 40, 60, 0.5, 1)).toEqual({ left: 80, top: 140, right: 120, bottom: 200 });
  });

  it('keeps pictures on screen or in the margin, and skips those beyond it', () => {
    expect(apart(pictureBox(500, 400, 100, 100, 0.5, 0.5), view)).toBe(false);
    // A tall wall whose foot is below the view but whose top reaches into the margin.
    expect(apart(pictureBox(500, 1100, 100, 200, 0.5, 1), view)).toBe(false);
    expect(apart(pictureBox(2000, 400, 100, 100, 0.5, 0.5), view)).toBe(true);
    expect(apart(pictureBox(500, -600, 100, 100, 0, 0), view)).toBe(true);
  });

  it('judges every picture at once only after a jump, a zoom or on the first frame', () => {
    const last = { x: 0, y: 0, width: 1000, height: 800 };
    expect(cullAll(undefined, last)).toBe(true);
    // A sweep's worth of walking: well inside the margin.
    expect(cullAll(last, { x: 60, y: -40, width: 1000, height: 800 })).toBe(false);
    // Half of the 250 px margin across.
    expect(cullAll(last, { x: 126, y: 0, width: 1000, height: 800 })).toBe(true);
    expect(cullAll(last, { x: 0, y: 0, width: 2000, height: 1600 })).toBe(true);
  });

  it('judges a slice a frame and goes round the whole list', () => {
    const count = 100;
    const seen = new Set<number>();
    let next = 0;
    for (let frame = 0; frame < CULL_SLICES; frame++) {
      const { from, to } = cullSlice(next, count);
      for (let i = from; i < to; i++) seen.add(i);
      next = to;
    }
    expect(seen.size).toBe(count);
    // Then it starts again, and a list that shrank starts over.
    expect(cullSlice(next, count).from).toBe(0);
    expect(cullSlice(90, 50)).toEqual({ from: 0, to: Math.ceil(50 / CULL_SLICES) });
  });
});

describe('culling ground layers off screen', () => {
  it('boxes a layer round its corner tiles, a tile wider and taller', () => {
    // A 32 by 32 diamond layer of 128 x 64 tiles, its top corner tile at (0, 0).
    const corners = [{ x: 0, y: 0 }, { x: 31 * 64, y: 31 * 32 }, { x: -31 * 64, y: 31 * 32 }, { x: 0, y: 62 * 32 }];
    expect(layerBox(corners, 128, 64)).toEqual({ left: -31 * 64 - 128, top: -128, right: 31 * 64 + 256, bottom: 62 * 32 + 128 });
  });

  it('leaves out a layer wholly beyond the view and keeps one reaching into it', () => {
    const view = grownView({ x: 0, y: 0, width: 1000, height: 800 });
    const far = layerBox([{ x: 4000, y: 0 }, { x: 6000, y: 1000 }], 128, 64);
    const near = layerBox([{ x: 1300, y: 0 }, { x: 3000, y: 1000 }], 128, 64);
    expect(apart(far, view)).toBe(true);
    expect(apart(near, view)).toBe(false);
  });
});

describe('panning over set-aside scenery', () => {
  /** A scene of 10 px pictures, as cullOffscreen reads it. */
  function fakeScene(xs: number[]) {
    const list = {
      list: [] as object[],
      sortChildrenFlag: false,
      addCallback() {},
      queueDepthSort() { this.sortChildrenFlag = true; },
      sortByDepth() { return 0; },
      depthSort() {},
    };
    const pics = xs.map((x) => ({ type: 'Image', x, y: 400, displayWidth: 10, displayHeight: 10, originX: 0, originY: 0, scrollFactorX: 1, scrollFactorY: 1, rotation: 0, cameraFilter: 0, visible: true, _depth: 0, scene: {}, displayList: list }));
    list.list.push(...pics);
    markScenery(pics as never);
    let draw = () => {};
    const worldView = { x: 0, y: 0, width: 1000, height: 800 };
    const scene = { children: list, cameras: { main: { id: 1, worldView } }, events: { on: (_: string, f: () => void) => { draw = f; }, once() {}, off() {} } };
    cullOffscreen(scene as never);
    return { pics, list, worldView, frame: () => draw() };
  }

  it('has every picture drawn by the time it comes into view, at a walk and at a fast pan', () => {
    for (const speed of [5, 20, 60, 110]) {
      const { pics, list, worldView, frame } = fakeScene(Array.from({ length: 600 }, (_, i) => i * 13));
      let aside = 0;
      for (let n = 0; n < 6000 / speed; n++) {
        frame();
        const drawn = new Set(list.list);
        aside = Math.max(aside, pics.length - drawn.size);
        const { x, width } = worldView;
        const missing = pics.filter((p) => p.x + 10 > x && p.x < x + width && (!drawn.has(p) || p.cameraFilter & 1));
        expect(missing.map((p) => p.x), `speed ${speed}, frame ${n}`).toEqual([]);
        worldView.x += speed;
      }
      expect(aside).toBeGreaterThan(300);
    }
  });
});
