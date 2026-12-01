import sharp from 'sharp';

// Soft pictures (a contact-shadow pad, a bank of mist) cannot be cut from a
// magenta backdrop: the cut keeps or drops each pixel, and these are almost
// all soft falloff. So they are painted as one white shape on black, and the
// painted brightness becomes the picture's opacity. The game tints them.

/** Lightness of a pixel, 0 to 255. */
const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Below this lightness a pixel counts as background when measuring the shape. */
const DARK = 24;

/**
 * The free checks for a painted mask: greyscale, fading to black at its
 * edges (so nothing is cut off), and a shape neither tiny nor filling the frame.
 */
export async function maskChecks(png: Buffer): Promise<{ pass: boolean; why?: string }> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let colour = 0, lit = 0, edge = 0, edges = 0;
  const band = Math.max(2, Math.round(Math.min(w, h) * 0.02));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
      colour += Math.max(r, g, b) - Math.min(r, g, b);
      const l = luma(r, g, b);
      if (l > DARK) lit++;
      if (x < band || y < band || x >= w - band || y >= h - band) {
        edges++;
        edge += l;
      }
    }
  }
  const n = w * h;
  if (colour / n > 8) return { pass: false, why: 'the mask has colour in it; it must be plain white on black' };
  if (edge / edges > 12) return { pass: false, why: 'the shape reaches the edge of the picture; it must fade to black before every edge' };
  const share = lit / n;
  if (share < 0.05) return { pass: false, why: 'the shape is too small or too faint' };
  if (share > 0.8) return { pass: false, why: 'the shape fills nearly the whole picture; it needs black all around it' };
  return { pass: true };
}

/**
 * Turns a white-on-black mask into a white picture whose opacity is the
 * painted brightness, trimmed to the shape and fitted, centred, into
 * `width` × `height`.
 */
export async function maskToAlpha(png: Buffer, width: number, height: number): Promise<Buffer> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 4);
  for (let i = 0, o = 0; i < data.length; i += 3, o += 4) {
    out[o] = out[o + 1] = out[o + 2] = 255;
    // Near black is no shape at all: a faint haze over the whole frame would tint the world.
    const l = luma(data[i]!, data[i + 1]!, data[i + 2]!);
    out[o + 3] = l <= 6 ? 0 : Math.round(l);
  }
  const alpha = await sharp(out, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  const trimmed = await sharp(alpha).trim({ threshold: 1 }).png().toBuffer();
  return sharp(trimmed).resize(width, height, { fit: 'contain', background: { r: 255, g: 255, b: 255, alpha: 0 }, kernel: 'lanczos3' }).png().toBuffer();
}
