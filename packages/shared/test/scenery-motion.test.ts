import { describe, expect, it } from 'vitest';
import { DRIFT_BITS, MOST_MOTIONS, motionCopies, motionPose, validateMotions, type SceneryMotion } from '../src/index.ts';

const flame: SceneryMotion = { kind: 'flicker', box: [0.4, 0.1, 0.6, 0.3], strength: 0.5, seconds: 1 };

describe('scenery that moves', () => {
  it('keeps only tidy motions', () => {
    expect(validateMotions([{ ...flame, strength: 5, seconds: 0.01, up: true }])).toEqual([{ ...flame, strength: 1, seconds: 0.3 }]);
    expect(validateMotions([{ ...flame, kind: 'explode' }])).toMatch(/how each part moves/);
    expect(validateMotions([{ ...flame, box: [0.5, 0.5, 0.5, 0.9] }])).toMatch(/box/);
    expect(validateMotions(Array.from({ length: MOST_MOTIONS + 1 }, () => flame))).toMatch(/at most/);
    expect(validateMotions([{ kind: 'drift', box: [0, 0, 1, 1], strength: 0.4, seconds: 3, up: true }])).toEqual([{ kind: 'drift', box: [0, 0, 1, 1], strength: 0.4, seconds: 3, up: true }]);
    expect(validateMotions('no')).toMatch(/list/);
  });

  it('moves a little and comes back each beat', () => {
    for (let t = 0; t < 3; t += 0.1) {
      const q = motionPose(flame, t);
      expect(Math.abs(q.scaleY - 1)).toBeLessThanOrEqual(0.06 + 1e-9);
      expect(Math.abs(q.angle)).toBeLessThanOrEqual(1.5 + 1e-9);
    }
    expect(motionPose(flame, 0.25)).toEqual(motionPose(flame, 1.25));
    // Two pieces of the same picture move out of step.
    expect(motionPose(flame, 0.25, 0, 0.3)).not.toEqual(motionPose(flame, 0.25));
  });

  it('lets drifting bits fall or rise, fading as they go', () => {
    const leaves: SceneryMotion = { kind: 'drift', box: [0.2, 0.2, 0.3, 0.3], strength: 0.5, seconds: 4 };
    expect(motionPose(leaves, 3).dy).toBeGreaterThan(0);
    expect(motionPose({ ...leaves, up: true }, 3).dy).toBeLessThan(0);
    expect(motionPose(leaves, 3.9).alpha).toBeLessThan(motionPose(leaves, 0.5).alpha);
    expect(motionCopies('drift')).toBe(DRIFT_BITS);
    expect(motionCopies('flow')).toBe(2);
    expect(motionCopies('sway')).toBe(1);
  });
});
