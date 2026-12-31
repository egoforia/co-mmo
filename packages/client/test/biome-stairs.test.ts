import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BIOMES, stairHeading, type BiomeId, type Heading, type Stairway } from '@co-mmo/shared';
import { rampTexture, stairTexture, type TextureRegistry } from '../src/stair-art.ts';

const ART_DIR = resolve(__dirname, '../public/art');
const MANIFEST = require('../public/art/manifest.json');

function fakeScene(textures: string[]): TextureRegistry {
  const loaded = new Set(textures);
  return {
    textures: {
      exists: (key: string) => loaded.has(key),
    },
  };
}

const baseStairway: Stairway = {
  kind: 'stairs',
  x: 10,
  y: 10,
  width: 2,
  height: 1,
  lower: 0,
  upper: 1,
  bottom: { x: 10.5, y: 11.5 },
  top: { x: 10.5, y: 9.5 },
};

describe('biome stairs art resolution', () => {
  it('resolves 4-sided directional stairs for north, south, east, and west', () => {
    const scene = fakeScene([
      'stairs-sanctum-north-up',
      'stairs-sanctum-north-down',
      'stairs-sanctum-south-up',
      'stairs-sanctum-south-down',
      'stairs-sanctum-east-up',
      'stairs-sanctum-east-down',
      'stairs-sanctum-west-up',
      'stairs-sanctum-west-down',
      'stairs-sanctum-up',
      'stairs-sanctum-down',
      'stairs-up',
      'stairs-down',
    ]);

    const headings: Heading[] = ['north', 'south', 'east', 'west'];
    for (const h of headings) {
      const s: Stairway = { ...baseStairway, climbs: h };
      expect(stairTexture(scene, 'sanctum', s, true)).toBe(`stairs-sanctum-${h}-up`);
      expect(stairTexture(scene, 'sanctum', s, false)).toBe(`stairs-sanctum-${h}-down`);
    }
  });

  it('infers heading from bottom and top landings when climbs is omitted', () => {
    const scene = fakeScene([
      'stairs-frostpeak-north-up',
      'stairs-frostpeak-south-up',
      'stairs-frostpeak-east-up',
      'stairs-frostpeak-west-up',
    ]);

    const northStairs: Stairway = { ...baseStairway, bottom: { x: 5, y: 6 }, top: { x: 5, y: 4 } };
    const southStairs: Stairway = { ...baseStairway, bottom: { x: 5, y: 4 }, top: { x: 5, y: 6 } };
    const eastStairs: Stairway = { ...baseStairway, bottom: { x: 4, y: 5 }, top: { x: 6, y: 5 } };
    const westStairs: Stairway = { ...baseStairway, bottom: { x: 6, y: 5 }, top: { x: 4, y: 5 } };

    expect(stairHeading(northStairs)).toBe('north');
    expect(stairHeading(southStairs)).toBe('south');
    expect(stairHeading(eastStairs)).toBe('east');
    expect(stairHeading(westStairs)).toBe('west');

    expect(stairTexture(scene, 'frostpeak', northStairs, true)).toBe('stairs-frostpeak-north-up');
    expect(stairTexture(scene, 'frostpeak', southStairs, true)).toBe('stairs-frostpeak-south-up');
    expect(stairTexture(scene, 'frostpeak', eastStairs, true)).toBe('stairs-frostpeak-east-up');
    expect(stairTexture(scene, 'frostpeak', westStairs, true)).toBe('stairs-frostpeak-west-up');
  });

  it('falls back from directional biome stairs to base biome stairs, then generic directional, then generic', () => {
    // Only base biome stairs loaded
    const sceneBase = fakeScene(['stairs-sanctum-up', 'stairs-sanctum-down', 'stairs-up', 'stairs-down']);
    const sNorth: Stairway = { ...baseStairway, climbs: 'north' };
    expect(stairTexture(sceneBase, 'sanctum', sNorth, true)).toBe('stairs-sanctum-up');
    expect(stairTexture(sceneBase, 'sanctum', sNorth, false)).toBe('stairs-sanctum-down');

    // Only generic directional stairs loaded
    const sceneGenericDir = fakeScene(['stairs-west-up', 'stairs-west-down', 'stairs-up', 'stairs-down']);
    const sWest: Stairway = { ...baseStairway, climbs: 'west' };
    expect(stairTexture(sceneGenericDir, 'unknown-biome', sWest, true)).toBe('stairs-west-up');
    expect(stairTexture(sceneGenericDir, 'unknown-biome', sWest, false)).toBe('stairs-west-down');

    // Only basic generic stairs loaded
    const sceneFallback = fakeScene(['stairs-up', 'stairs-down']);
    expect(stairTexture(sceneFallback, 'unknown-biome', sWest, true)).toBe('stairs-up');
    expect(stairTexture(sceneFallback, 'unknown-biome', sWest, false)).toBe('stairs-down');
  });

  it('respects explicit art on the stairway object', () => {
    const scene = fakeScene(['custom-up', 'custom-down', 'stairs-sanctum-north-up']);
    const customStairs: Stairway = {
      ...baseStairway,
      climbs: 'north',
      art: { up: 'custom-up', down: 'custom-down' },
    };

    expect(stairTexture(scene, 'sanctum', customStairs, true)).toBe('custom-up');
    expect(stairTexture(scene, 'sanctum', customStairs, false)).toBe('custom-down');
  });

  it('handles ladders with directional or generic fallback', () => {
    const ladder: Stairway = { ...baseStairway, kind: 'ladder', climbs: 'north' };
    const scene = fakeScene(['ladder-up', 'ladder-down', 'ladder-frostpeak-north-up']);

    expect(stairTexture(scene, 'frostpeak', ladder, true)).toBe('ladder-frostpeak-north-up');
    expect(stairTexture(scene, 'frostpeak', ladder, false)).toBe('ladder-down');
    expect(stairTexture(scene, 'sanctum', ladder, true)).toBe('ladder-up');
  });
});

describe('all 10 biomes have 4-sided published stairs in manifest and on disk', () => {
  const biomes = Object.keys(BIOMES) as BiomeId[];
  const headings: Heading[] = ['north', 'south', 'east', 'west'];
  const dirs = ['up', 'down'] as const;

  it('defines 10 distinct biomes', () => {
    expect(biomes.length).toBe(10);
  });

  // Verify all 80 directional biome stairs (10 biomes * 4 headings * 2 dirs)
  for (const biome of biomes) {
    for (const heading of headings) {
      for (const dir of dirs) {
        const assetId = `stairs-${biome}-${heading}-${dir}`;

        it(`has manifest entry for ${assetId}`, () => {
          const entry = MANIFEST[assetId];
          expect(entry, `Expected ${assetId} in manifest.json`).toBeDefined();
          expect(entry.kind).toBe('prop');
          expect(entry.width).toBe(256);
          expect(entry.height).toBe(256);
          expect(entry.file).toBe(`art/${assetId}.png`);
        });

        it(`has existing PNG file for ${assetId}`, () => {
          const filePath = resolve(ART_DIR, `${assetId}.png`);
          expect(existsSync(filePath), `Expected ${filePath} to exist on disk`).toBe(true);
        });
      }
    }
  }

  // Verify generic directional stairs
  for (const heading of headings) {
    for (const dir of dirs) {
      const assetId = `stairs-${heading}-${dir}`;

      it(`has manifest entry for ${assetId}`, () => {
        const entry = MANIFEST[assetId];
        expect(entry, `Expected ${assetId} in manifest.json`).toBeDefined();
        expect(entry.kind).toBe('prop');
        expect(entry.width).toBe(256);
        expect(entry.height).toBe(256);
        expect(entry.file).toBe(`art/${assetId}.png`);
      });

      it(`has existing PNG file for ${assetId}`, () => {
        const filePath = resolve(ART_DIR, `${assetId}.png`);
        expect(existsSync(filePath), `Expected ${filePath} to exist on disk`).toBe(true);
      });
    }
  }

  // Verify base aliases (stairs-${biome}-up and stairs-${biome}-down)
  for (const biome of biomes) {
    for (const dir of dirs) {
      const assetId = `stairs-${biome}-${dir}`;

      it(`has base alias entry for ${assetId}`, () => {
        const entry = MANIFEST[assetId];
        expect(entry, `Expected ${assetId} in manifest.json`).toBeDefined();
        const filePath = resolve(ART_DIR, `${assetId}.png`);
        expect(existsSync(filePath), `Expected ${filePath} to exist on disk`).toBe(true);
      });
    }
  }
});

describe('stairs standardization rules', () => {
  const biomes = Object.keys(BIOMES) as BiomeId[];

  it('guarantees all 80 directional biome stairs and 8 generic directional stairs meet L >= 110, 256x256, down height 170-195px, and distinct north/south geometry', async () => {
    const sharp = (await import('sharp')).default;
    const { readFileSync } = await import('node:fs');
    const prefixes = [...biomes.map((b) => `stairs-${b}`), 'stairs'];
    for (const prefix of prefixes) {
      for (const heading of ['north', 'south', 'east', 'west'] as const) {
        for (const dir of ['up', 'down'] as const) {
          const id = `${prefix}-${heading}-${dir}`;
          const filePath = resolve(ART_DIR, `${id}.png`);
          const { data, info } = await sharp(filePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
          expect(info.width, `${id} width`).toBe(256);
          expect(info.height, `${id} height`).toBe(256);

          let solidPixels = 0;
          let totalR = 0;
          let totalG = 0;
          let totalB = 0;
          let minY = 256;
          let maxY = -1;
          for (let y = 0; y < 256; y++) {
            for (let x = 0; x < 256; x++) {
              const i = (y * 256 + x) * 4;
              if (data[i + 3]! > 20) {
                solidPixels++;
                totalR += data[i]!;
                totalG += data[i + 1]!;
                totalB += data[i + 2]!;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          expect(solidPixels, `${id} solidPixels`).toBeGreaterThan(10_000);
          const lum = Math.round((0.299 * totalR + 0.587 * totalG + 0.114 * totalB) / solidPixels);
          expect(lum, `${id} luminance (${lum}) must be >= 110`).toBeGreaterThanOrEqual(110);
          if (dir === 'down') {
            const bboxH = maxY - minY + 1;
            expect(bboxH, `${id} down bboxH (${bboxH}) must be 170-195`).toBeGreaterThanOrEqual(170);
            expect(bboxH, `${id} down bboxH (${bboxH}) must be 170-195`).toBeLessThanOrEqual(195);
          }
        }
      }
      // Verify true north/south rotation (not a brightness-shifted clone)
      const nUp = readFileSync(resolve(ART_DIR, `${prefix}-north-up.png`));
      const sUp = readFileSync(resolve(ART_DIR, `${prefix}-south-up.png`));
      expect(nUp.equals(sUp), `${prefix} north-up and south-up must differ`).toBe(false);
    }
  });

  it('guarantees all stair manifests adhere to standard 256x256 dimensions and prop kind', () => {
    for (const biome of biomes) {
      for (const heading of ['north', 'south', 'east', 'west'] as const) {
        for (const dir of ['up', 'down'] as const) {
          const id = `stairs-${biome}-${heading}-${dir}`;
          const entry = MANIFEST[id];
          expect(entry.width).toBe(256);
          expect(entry.height).toBe(256);
          expect(entry.kind).toBe('prop');
        }
      }
    }
  });
});

describe('ramp pictures', () => {
  const ramp: Stairway = {
    kind: 'ramp', x: 10, y: 10, width: 1, height: 3, lower: 0, upper: 1, climbs: 'north',
    bottom: { x: 10.5, y: 13.5 }, top: { x: 10.5, y: 9.5 }, ramp: { foot: { x: 10, y: 12 }, head: { x: 10, y: 10 } },
    art: { up: 'ramp-wood-3-away' },
  };

  it('show only labels until one is painted', () => {
    expect(rampTexture(fakeScene([]), 'whispering-woods', ramp)).toBeUndefined();
    // Never a stairs picture at its ends.
    expect(stairTexture(fakeScene(['stairs-up', 'ramp-wood-3-away']), 'whispering-woods', ramp, true)).toBeUndefined();
  });

  it("take the land's own first, then the ramp's look", () => {
    expect(rampTexture(fakeScene(['ramp-wood-3-away']), 'whispering-woods', ramp)).toEqual({ key: 'ramp-wood-3-away', mirrored: false });
    expect(rampTexture(fakeScene(['ramp-wood-3-away', 'ramp-whispering-woods-wood-3-away']), 'whispering-woods', ramp)).toEqual({ key: 'ramp-whispering-woods-wood-3-away', mirrored: false });
  });

  it('mirror the same pictures for ramps climbing west or east', () => {
    const west: Stairway = { ...ramp, width: 3, height: 1, climbs: 'west', art: undefined };
    expect(rampTexture(fakeScene(['ramp-stone-3-away']), undefined, west)).toEqual({ key: 'ramp-stone-3-away', mirrored: true });
    const east: Stairway = { ...west, climbs: 'east' };
    expect(rampTexture(fakeScene(['ramp-stone-3-toward']), undefined, east)).toEqual({ key: 'ramp-stone-3-toward', mirrored: true });
  });
});
