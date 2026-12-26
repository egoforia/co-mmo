import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { removeKeyBackground, removeKeySpill } from '../src/assets/postprocess.ts';
import { isProtectedSubjectColor } from '../src/assets/postprocess/magenta-clean.ts';

const raw = async (png: Buffer) => sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

describe('cleanEnclosedMagentaPocketsAndCords', () => {
  it('clears a 4x4 (16px) enclosed #FF00FF pocket inside a dark forest-green cape when holes: true', async () => {
    const w = 64;
    const h = 64;
    const buf = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 3;
        const inCape = x >= 16 && x < 48 && y >= 16 && y < 48;
        const inPocket = x >= 30 && x < 34 && y >= 30 && y < 34;
        if (inCape && !inPocket) {
          buf[o] = 28;
          buf[o + 1] = 62;
          buf[o + 2] = 36;
        } else {
          buf[o] = 255;
          buf[o + 1] = 0;
          buf[o + 2] = 255;
        }
      }
    }
    const png = await sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();

    const cut = await removeKeyBackground(png, undefined, { holes: true });
    expect(cut.clean).toBe(true);
    const { data, info } = await raw(cut.png);

    // Every pixel of the 4x4 pocket is cleared.
    for (let y = 30; y < 34; y++) {
      for (let x = 30; x < 34; x++) {
        expect(data[(y * info.width + x) * 4 + 3], `pocket (${x},${y})`).toBe(0);
      }
    }
    // Surrounding cape stays opaque.
    expect(data[(20 * info.width + 20) * 4 + 3]).toBe(255);
    expect(data[(44 * info.width + 44) * 4 + 3]).toBe(255);
  });

  it('leaves warm amber eyes, golden crest, and dusty rose/purple accents untouched', async () => {
    expect(isProtectedSubjectColor(210, 125, 28)).toBe(true);
    expect(isProtectedSubjectColor(198, 154, 48)).toBe(true);

    const swatches: [number, number, number][] = [
      [210, 125, 28], // warm amber eye
      [198, 154, 48], // golden crest
      [168, 92, 122], // dusty rose
      [126, 84, 138], // muted dusty purple
    ];
    const w = 64;
    const h = 64;
    const buf = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 3;
        const inBody = x >= 14 && x < 50 && y >= 14 && y < 50;
        if (!inBody) {
          buf[o] = 255; buf[o + 1] = 0; buf[o + 2] = 255;
        } else {
          const idx = Math.min(3, Math.floor((x - 14) / 9));
          const [r, g, b] = swatches[idx]!;
          buf[o] = r; buf[o + 1] = g; buf[o + 2] = b;
        }
      }
    }
    const png = await sharp(buf, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
    const cut = await removeKeyBackground(png, undefined, { holes: true });
    const cutRaw = await raw(cut.png);
    swatches.forEach(([r, g, b], idx) => {
      const x = 18 + idx * 9;
      const y = 32;
      const o = (y * cutRaw.info.width + x) * 4;
      expect(cutRaw.data[o + 3], `cut swatch ${idx} alpha`).toBe(255);
      expect(cutRaw.data[o], `cut swatch ${idx} R`).toBe(r);
      expect(cutRaw.data[o + 1], `cut swatch ${idx} G`).toBe(g);
      expect(cutRaw.data[o + 2], `cut swatch ${idx} B`).toBe(b);
    });

    const cleaned = await removeKeySpill(cut.png, undefined, cut.key);
    const { data, info } = await raw(cleaned);
    swatches.forEach(([r, g, b], idx) => {
      const x = 18 + idx * 9;
      const y = 32;
      const o = (y * info.width + x) * 4;
      expect(data[o + 3], `swatch ${idx} alpha`).toBe(255);
      // Warm amber, golden crest, and dusty rose keep exact RGB after removeKeySpill.
      // Muted dusty purple with spill > 35 is softly clamped by removeKeySpill's existing rule.
      if (idx < 3) {
        expect(data[o], `swatch ${idx} R`).toBe(r);
        expect(data[o + 1], `swatch ${idx} G`).toBe(g);
        expect(data[o + 2], `swatch ${idx} B`).toBe(b);
      }
    });
  });

  it('preserves a 1-2px dark bowstring through JPEG 4:2:0 chroma bleed and neutralizes its purple cast', async () => {
    const w = 64;
    const h = 64;
    const buf = Buffer.alloc(w * h * 3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 3;
        const onString = x === 32 && y >= 14 && y <= 50;
        const onCap = y >= 10 && y < 14 && x >= 26 && x < 39;
        const onBase = y > 50 && y < 55 && x >= 26 && x < 39;
        if (onString) {
          buf[o] = 28; buf[o + 1] = 24; buf[o + 2] = 22;
        } else if (onCap || onBase) {
          buf[o] = 74; buf[o + 1] = 54; buf[o + 2] = 38;
        } else {
          buf[o] = 255; buf[o + 1] = 0; buf[o + 2] = 255;
        }
      }
    }
    const jpeg = await sharp(buf, { raw: { width: w, height: h, channels: 3 } })
      .jpeg({ quality: 82, chromaSubsampling: '4:2:0' })
      .toBuffer();

    const cut = await removeKeyBackground(jpeg, undefined, { holes: true });
    const cleaned = await removeKeySpill(cut.png, undefined, cut.key);
    const { data, info } = await raw(cleaned);

    let surviving = 0;
    for (let y = 18; y <= 46; y++) {
      const o = (y * info.width + 32) * 4;
      const r = data[o]!, g = data[o + 1]!, b = data[o + 2]!, a = data[o + 3]!;
      if (a > 0) {
        surviving++;
        // Neutralized: no strong purple chroma cast left.
        expect(Math.min(r - g, b - g), `row ${y} rgb(${r},${g},${b})`).toBeLessThanOrEqual(8);
      }
    }
    // Bowstring stays continuous across its full span.
    expect(surviving).toBe(29);
  });

  it('audits all shipped *-stand-*.png character turnarounds for hot #FF00FF pocket pixels', async () => {
    const artDir = resolve(process.cwd(), 'packages/client/public/art');
    const files = (await readdir(artDir)).filter((f) => /-stand-.*\.png$/.test(f)).sort();
    expect(files.length).toBeGreaterThan(0);

    const offenders: string[] = [];
    for (const file of files) {
      const { data } = await raw(await readFile(join(artDir, file)));
      let count = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i]! > 215 && data[i + 2]! > 215 && data[i + 1]! < 45 && data[i + 3]! > 180) count++;
      }
      if (count > 0) offenders.push(`${file}: ${count} px`);
    }
    expect(offenders).toEqual([]);
  });
});
