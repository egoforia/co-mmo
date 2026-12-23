import { describe, expect, it } from 'vitest';
import type { ArtManifest } from '@co-mmo/shared';
import { artWaves, landOf } from '../src/world-scene/art-waves.ts';

// The world's pictures come in two waves: our land and every figure first,
// other lands' scenery after.

const entry = (kind: ArtManifest[string]['kind']) => ({ file: 'art/x.png', kind, width: 1, height: 1 });

describe('art waves', () => {
  it('knows the land of a picture by its id, stairs and ramps included', () => {
    expect(landOf('desert-rock')).toBe('mirage-desert');
    expect(landOf('stairs-mushroom-hollow-east-down')).toBe('mushroom-hollow');
    expect(landOf('ramp-woods-north')).toBe('whispering-woods');
    expect(landOf('item-tonic')).toBeUndefined();
  });

  it('keeps our land, figures and items in the first wave and other lands scenery for later', () => {
    const art: ArtManifest = {
      'sanctum-rock': entry('prop'),
      'desert-rock': entry('prop'),
      'desert-scarab': entry('monster'),
      'stairs-frostpeak-east-up': entry('set-piece'),
      'item-tonic': entry('item'),
      'bramble-cottage-floor': entry('tile'),
    };
    const { now, later } = artWaves(art, 'sanctum');
    expect(Object.keys(now).sort()).toEqual(['bramble-cottage-floor', 'desert-scarab', 'item-tonic', 'sanctum-rock']);
    expect(Object.keys(later).sort()).toEqual(['desert-rock', 'stairs-frostpeak-east-up']);
  });
});
