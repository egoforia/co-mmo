import { describe, expect, it } from 'vitest';
import { BIOMES, type BiomeId } from '@co-mmo/shared';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { COUNT_SCREEN, LIT_GAIN, biomeParticleSpec, layerCount, litTint, weatherLayerSpec, wrapSpan } from '../src/world-scene/atmosphere.ts';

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

  it('brightens a lit layer\'s colour so the light it gets keeps it about as bright, never past full', () => {
    expect(LIT_GAIN).toBeGreaterThan(1);
    expect(litTint(0x203040)).toBe((Math.round(0x20 * LIT_GAIN) << 16) | (Math.round(0x30 * LIT_GAIN) << 8) | Math.round(0x40 * LIT_GAIN));
    expect(litTint(0xffffff)).toBe(0xffffff);
    expect(litTint(0xa0c0e0) & 0xff).toBe(255);
  });

  it('draws as many particles per screen area on a phone as on a desktop, capped by the pool, and half with reduced motion', () => {
    expect(layerCount(26, COUNT_SCREEN, 32, false)).toBe(26);
    expect(layerCount(26, 390 * 844, 32, false)).toBe(8);
    expect(layerCount(26, 2560 * 1440, 32, false)).toBe(32);
    expect(layerCount(26, COUNT_SCREEN, 32, true)).toBe(13);
    expect(layerCount(0, COUNT_SCREEN, 32, false)).toBe(0);
  });
});

// The world's pictures are painted, never drawn in code (CLAUDE.md). The wish
// guard checks this only on wish branches, so an ordinary change once drew the
// atmosphere with canvas gradients; this keeps the world scene honest.
describe('the world scene draws no art in code', () => {
  /** The wish guard's drawing calls (scripts/wish-guard.mjs, DRAWING), and Phaser's shape objects. */
  const DRAWING = /\b(getContext\s*\(|fillRect|strokeRect|beginPath|quadraticCurveTo|bezierCurveTo|roundRect|createLinearGradient|createRadialGradient|add\.graphics|generateTexture|add\.(ellipse|circle|arc|star|polygon|triangle))\b|\.(arc|ellipse)\s*\(/;
  const dir = join(import.meta.dirname, '../src/world-scene');

  it('has no canvas drawing, gradients or shapes in world-scene/', () => {
    const drawing = readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) => readFileSync(join(dir, f), 'utf8').split('\n').map((line, i) => ({ at: `${f}:${i + 1}`, line })))
      .filter(({ line }) => DRAWING.test(line) && !line.trim().startsWith('//') && !line.trim().startsWith('*'));
    expect(drawing.map((d) => `${d.at} ${d.line.trim()}`)).toEqual([]);
  });
});

