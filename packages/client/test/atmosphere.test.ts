import { describe, expect, it } from 'vitest';
import { BIOMES, type BiomeId } from '@co-mmo/shared';
import { biomeParticleSpec, weatherLayerSpec, wrapSpan } from '../src/world-scene/atmosphere.ts';

describe('world atmosphere', () => {
  it('defines ambient particle profiles for every canonical biome', () => {
    for (const id of Object.keys(BIOMES) as BiomeId[]) {
      const spec = biomeParticleSpec(id);
      expect(spec.colors.length).toBeGreaterThanOrEqual(2);
      expect(spec.count).toBeGreaterThanOrEqual(16);
      expect(spec.alpha[1]).toBeGreaterThan(spec.alpha[0]);
      expect(spec.scale[1]).toBeGreaterThan(spec.scale[0]);
    }
    expect(biomeParticleSpec('unknown-wished-biome')).toEqual(biomeParticleSpec('sanctum'));
  });

  it('drives rain streaks, puddle ripples, snow, dust and creeping mist from weather and floor', () => {
    const rain = weatherLayerSpec('rain', 0.2, 0);
    expect(rain.rainCount).toBeGreaterThan(0);
    expect(rain.rippleCount).toBeGreaterThan(0);

    const storm = weatherLayerSpec('storm', 0.5, 0);
    expect(storm.rainCount).toBeGreaterThan(rain.rainCount);
    expect(storm.rippleCount).toBeGreaterThan(rain.rippleCount);

    const fog = weatherLayerSpec('fog', 0, 0);
    expect(fog.mistCount).toBeGreaterThanOrEqual(12);
    expect(fog.rainCount).toBe(0);

    const snow = weatherLayerSpec('snow', 0.4, 0);
    expect(snow.snowCount).toBeGreaterThan(0);

    const sand = weatherLayerSpec('sandstorm', 0.1, 0);
    expect(sand.dustCount).toBeGreaterThan(0);

    // Subterranean floors (< 0) suppress outdoor precipitation completely.
    const crypt = weatherLayerSpec('storm', 1, -1);
    expect(crypt.rainCount).toBe(0);
    expect(crypt.rippleCount).toBe(0);
    expect(crypt.snowCount).toBe(0);
    expect(crypt.dustCount).toBe(0);
  });

  it('wraps camera-relative coordinates cleanly across negative and positive world coordinates', () => {
    expect(wrapSpan(150, 100, 200)).toBe(150);
    expect(wrapSpan(320, 100, 200)).toBe(120);
    expect(wrapSpan(-50, 100, 200)).toBe(150);
    expect(wrapSpan(-1050, -1000, 400)).toBe(-650);
  });
});
