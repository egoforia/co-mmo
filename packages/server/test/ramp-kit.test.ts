import { describe, expect, it } from 'vitest';
import { RAMP_ARTS, artFootprint } from '@co-mmo/shared';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { raiseRamp, raisedLength } from '../src/assets/ramp-raise.ts';
import { shortenRamp } from '../src/assets/ramp-shorten.ts';
import { RAMP_KIT, rampBox } from '../src/assets/ramp-kit.ts';
import { kitPieces } from '../src/assets/sea-cave-kit.ts';
import { pictureName } from '../src/assets/names.ts';
import { SPRITE_FRAMING, buildPrompt } from '../src/assets/style.ts';

describe('the ramp pictures', () => {
  it('are 15: three looks, three lengths, rising away or toward the camera, one tile long only away', () => {
    expect(RAMP_KIT.map((a) => a.id)).toEqual(RAMP_ARTS.map((r) => r.id));
    expect(RAMP_KIT).toHaveLength(15);
    expect(RAMP_KIT.map((a) => a.id)).toContain('ramp-wood-2-toward');
    expect(pictureName('ramp-stone-3-away')).toBe('Stone ramp, 3 long, rising away');
  });

  it('are painted standing on their tiles, 1 across and their length deep, low end and high end where the game puts them', () => {
    expect(artFootprint('ramp-earth-2-away')).toEqual({ width: 1, height: 2 });
    expect(artFootprint('ramp-woods-stone-3-toward')).toEqual({ width: 1, height: 3 });
    const away = buildPrompt(RAMP_KIT.find((a) => a.id === 'ramp-stone-3-away')!, artFootprint('ramp-stone-3-away'));
    expect(away).toContain(SPRITE_FRAMING);
    expect(away).toContain('A straight ramp 3 tiles long and one tile wide');
    expect(away).toContain('Its low end is at the front corner');
    expect(away).toContain('Footprint: it stands on a diamond-shaped patch of ground one tile from the left corner down to the front corner, and 3 tiles from the front corner up to the right corner.');
    expect(buildPrompt(RAMP_KIT.find((a) => a.id === 'ramp-stone-3-toward')!)).toContain('Its high end is at the front corner');
  });

  it('are listed in the Art tab, waiting to be painted', () => {
    expect(kitPieces().filter((a) => a.id.startsWith('ramp-'))).toHaveLength(15);
    expect(rampBox('ramp-wood-3-away')).toEqual({ width: 192, height: 224 });
    expect(rampBox('galleon-deck')).toBeUndefined();
  });

  it('makes the pictures one tile long from the painted ones two long, as shipped', async () => {
    const art = resolve(import.meta.dirname, '../../client/public/art');
    for (const look of ['stone', 'wood', 'earth']) {
      const made = await shortenRamp(await readFile(resolve(art, `ramp-${look}-2-away.png`)), 2, 1);
      const { width } = await sharp(made).metadata();
      expect(width).toBe(160);
      const pixels = (png: Buffer) => sharp(png).ensureAlpha().raw().toBuffer();
      const same = (await pixels(made)).equals(await pixels(await readFile(resolve(art, `ramp-${look}-1-away.png`))));
      expect(same, `${look}: run npm run shorten-ramps`).toBe(true);
    }
  });

  it('raises a ramp painted half a storey high to the floor above, its foot staying put', async () => {
    // A plain ramp 3 tiles long rising 80 pixels, levelling out for its last tile.
    const [width, height] = [320, 240];
    const data = Buffer.alloc(width * height * 4);
    for (let x = 0; x < width; x++) {
      const at = (x + 0.5) / 80;
      const v = Math.min(3, at);
      const top = height - 40 + (at - v) * 40 - v * 40 - 80 * Math.min(1, v / 2);
      const bottom = at < 1 ? height - 40 + at * 40 : height - (at - 1) * 40;
      for (let y = Math.max(0, Math.round(top)); y < bottom; y++) data.fill(255, (y * width + x) * 4, (y * width + x) * 4 + 4);
    }
    const flat = await sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
    const raised = await raiseRamp(flat, 3);
    const { data: out, info } = await sharp(raised).raw().toBuffer({ resolveWithObject: true });
    const solid = (x: number) => Array.from({ length: info.height }, (_, y) => y).filter((y) => out[(y * width + x) * 4 + 3]! >= 128).map((y) => info.height - y);
    // The head's far corner: 40 + 3 * 40 above the picture's bottom, and a storey up.
    expect(Math.max(...solid(239))).toBeCloseTo(160 + 160, -1);
    expect(Math.min(...solid(319))).toBeCloseTo(120, -1);
    expect(Math.max(...solid(2))).toBeCloseTo(41, -1);
    expect(await raiseRamp(raised, 3)).toBe(raised);
    expect(raisedLength('ramp-woods-stone-3-away')).toBe(3);
    expect(raisedLength('ramp-stone-3-toward')).toBeUndefined();
  });

  it('ships every ramp rising away with its head at the floor above', async () => {
    const art = resolve(import.meta.dirname, '../../client/public/art');
    for (const { id } of RAMP_KIT) {
      const length = raisedLength(id);
      if (!length) continue;
      const { height = 0 } = await sharp(resolve(art, `${id}.png`)).metadata();
      expect(height, id).toBeGreaterThanOrEqual(40 + length * 40 + 160 - 12);
      const shipped = await readFile(resolve(art, `${id}.png`));
      expect((await raiseRamp(shipped, length)) === shipped, `${id} is left alone`).toBe(true);
    }
  });
});
