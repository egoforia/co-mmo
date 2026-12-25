import { describe, expect, it } from 'vitest';
import { mirroredFor } from '../src/world-scene/drawn-facing.ts';

describe('monsters with one picture', () => {
  it('look the way they walk, whichever side they were painted looking', () => {
    // The boar is painted looking left, the Reef Spitter looking right.
    expect(mirroredFor('woods-thornback-boar', 'front-left')).toBe(false);
    expect(mirroredFor('woods-thornback-boar', 'front-right')).toBe(true);
    expect(mirroredFor('shore-reef-spitter', 'front-left')).toBe(true);
    expect(mirroredFor('shore-reef-spitter', 'front-right')).toBe(false);
  });
});
