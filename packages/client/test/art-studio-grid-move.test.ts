import { describe, expect, it } from 'vitest';
import { ISO_TILE } from '@co-mmo/shared';
import { FitDraft, clampFit, fitFromFields, sameFit } from '../src/art-studio/fit-tool.ts';
import { canMove, fromGrid, moveWords, snapOffset, stepOffset, toGrid } from '../src/art-studio/grid-move.ts';

const W = ISO_TILE.width / 2;
const H = ISO_TILE.height / 2;

describe('moving a picture along the isometric grid', () => {
  it('turns screen moves into tiles along the grid and back', () => {
    expect(toGrid(W, H)).toEqual({ east: 1, south: 0 });
    expect(toGrid(-W, H)).toEqual({ east: 0, south: 1 });
    expect(fromGrid(0.25, 0)).toEqual({ x: W / 4, y: H / 4 });
  });

  it('steps a quarter tile, a whole tile, or a pixel, as the game walks', () => {
    const quarter = stepOffset([0, 0], { grid: [1, 0], screen: [1, 0], size: 'quarter' }, 1);
    expect(quarter).toEqual([W / 4, H / 4]);
    // North is up and to the right.
    const north = stepOffset([0, 0], { grid: [0, -1], screen: [0, -1], size: 'tile' }, 1);
    expect(north).toEqual([W, -H]);
    expect(stepOffset([3, 3], { grid: [0, -1], screen: [0, -1], size: 'pixel' }, 0.5)).toEqual([3, 1]);
  });

  it('lands on the grid marks, so presses never drift off it', () => {
    const off: [number, number] = [W * 0.1, H * 0.1];
    const g = toGrid(...stepOffset(off, { grid: [1, 0], screen: [1, 0], size: 'quarter' }, 1));
    expect(g.east).toBeCloseTo(0.25);
    expect(g.south).toBeCloseTo(0);
    const s = toGrid(...snapOffset([W * 0.6, H * 0.6], 1));
    expect(s.east).toBeCloseTo(0.5);
  });

  it('works in picture pixels for a picture drawn smaller', () => {
    const at = stepOffset([0, 0], { grid: [1, 0], screen: [1, 0], size: 'tile' }, 0.25);
    expect(at).toEqual([W * 4, H * 4]);
  });

  it('keeps the quarter when stepping a whole tile', () => {
    const from = stepOffset([0, 0], { grid: [1, 0], screen: [1, 0], size: 'quarter' }, 1);
    const g = toGrid(...stepOffset(from, { grid: [1, 0], screen: [1, 0], size: 'tile' }, 1));
    expect(g.east).toBeCloseTo(1.25);
  });

  it('keeps whole picture pixels, and a pixel step there and back returns to the start', () => {
    for (const scale of [0.4, 0.8, 1.15]) {
      const there = stepOffset([0, 0], { grid: [1, 0], screen: [1, 0], size: 'pixel' }, scale);
      expect(stepOffset(there, { grid: [-1, 0], screen: [-1, 0], size: 'pixel' }, scale)).toEqual([0, 0]);
      const snapped = snapOffset([W * 0.3, H * 0.3], scale);
      expect(snapped.every(Number.isInteger)).toBe(true);
    }
  });

  it('says the move in tiles', () => {
    expect(moveWords([W / 4, H / 4], 1)).toBe('0.25 tiles east');
    expect(moveWords([W, -H], 1)).toBe('1 tile north');
    expect(moveWords([0, 0], 1)).toBe('on its tiles');
  });
});

describe('the "Can be moved" switch', () => {
  it('lets only set pieces and scenery move, and not while switched off', () => {
    expect(canMove('pieces', { })).toBe(true);
    expect(canMove('scenery', { })).toBe(true);
    expect(canMove('spots', { })).toBe(false);
    expect(canMove('stairs', { })).toBe(false);
    expect(canMove('pieces', { fixed: true })).toBe(false);
    expect(canMove('pieces', undefined)).toBe(false);
  });

  it('is kept with the fit and counts as a change', () => {
    const d = new FitDraft({ offset: [0, 0] });
    d.set({ ...d.state, fixed: true });
    expect(d.changed).toBe(true);
    expect(d.fit.fixed).toBe(true);
    expect(clampFit({ offset: [0, 0], scale: 1, fixed: true }).fixed).toBe(true);
    expect(sameFit({ offset: [0, 0], scale: 1 }, { offset: [0, 0], scale: 1, fixed: true })).toBe(false);
  });

  it('is read from its checkbox', () => {
    const box = { checked: false };
    // Only the switch is there; the number fields keep what they had.
    const el = { querySelector: (sel: string) => (sel.includes('fit-movable') ? box : null) } as unknown as HTMLElement;
    expect(fitFromFields(el, { offset: [0, 0], scale: 1 }).fixed).toBe(true);
    box.checked = true;
    expect(fitFromFields(el, { offset: [0, 0], scale: 1, fixed: true }).fixed).toBeUndefined();
  });
});
