// Working out a normal map from a painted picture: plain arithmetic on its
// pixels, kept apart from Phaser so it can run in a worker and be tested on
// its own. See normal-maps.ts for how the maps reach the light.

/** How far in from its outline a picture rounds off, in pixels. */
const ROUND = 6;
/** How much the outline's rounding tilts the surface. */
const RELIEF = 3;
/** How much light and dark paint tilts the surface. */
const DETAIL = 1.2;

/** Index `i` kept within 0..len-1, wrapping round for seamless tiles. */
function edge(i: number, len: number, wrap: boolean): number {
  if (i >= 0 && i < len) return i;
  return wrap ? ((i % len) + len) % len : i < 0 ? 0 : len - 1;
}

/** Blurs `len` values of `v`, `step` apart from `first`, with a box of radius `r`, through `tmp`. */
function blurLine(v: Float32Array, first: number, step: number, len: number, r: number, wrap: boolean, tmp: Float32Array): void {
  let sum = 0;
  for (let i = -r; i <= r; i++) sum += v[first + edge(i, len, wrap) * step]!;
  const scale = 1 / (2 * r + 1);
  for (let i = 0; i < len; i++) {
    tmp[i] = sum * scale;
    sum += v[first + edge(i + r + 1, len, wrap) * step]! - v[first + edge(i - r, len, wrap) * step]!;
  }
  for (let i = 0; i < len; i++) v[first + i * step] = tmp[i]!;
}

/** Blurs `v` (w by h) in place with a box of radius `r`, rows then columns, `wrap` for seamless tiles. */
function boxBlur(v: Float32Array, w: number, h: number, r: number, wrap: boolean): void {
  const tmp = new Float32Array(Math.max(w, h));
  for (let y = 0; y < h; y++) blurLine(v, y * w, 1, w, r, wrap, tmp);
  for (let x = 0; x < w; x++) blurLine(v, x, w, h, r, wrap, tmp);
}

/**
 * Self-illumination weight (0 matte to 1 full glow) for one pixel, packed
 * inverted into the normal map's alpha (`255` = matte, `0` = full self-glow)
 * so existing opaque `<key>-normal` PNGs stay matte with zero overhead.
 * Only high-chroma, high-luminance cores (flames, Wishstuff orbs, runes,
 * potions, bioluminescent spore-veins) self-glow; neutral white fur, bone
 * trim and pale stone stay matte (`chroma < 0.28`).
 */
export function emissiveOf(r: number, g: number, b: number, a: number, scale = 1): number {
  if (scale <= 0 || a <= 32) return 0;
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const lum = rf * 0.299 + gf * 0.587 + bf * 0.114;
  const chroma = Math.max(rf, gf, bf) - Math.min(rf, gf, bf);
  if (lum <= 0.48 || chroma <= 0.28) return 0;
  const lumW = Math.min(1, (lum - 0.48) / 0.34);
  const chromaW = Math.min(1, (chroma - 0.28) / 0.27);
  return Math.min(1, Math.max(0, lumW * chromaW * (a / 255) * scale));
}

/**
 * A normal map for an RGBA picture `w` by `h`, as RGBA: red is how much a
 * pixel faces right, green how much it faces up the picture, blue how much
 * it faces us, and alpha (`255 - emissive * 255`) carries crisp self-lit core
 * weight for `LitPipeline`. Fully opaque pictures (ground and wall tiles) wrap
 * at their edges so their maps stay seamless and default to matte (`alpha = 255`).
 */
export function normalMapOf(rgba: Uint8ClampedArray, w: number, h: number, emissiveScale = 1): Uint8ClampedArray<ArrayBuffer> {
  const n = w * h;
  const shape = new Float32Array(n);
  const paint = new Float32Array(n);
  let opaque = true;
  for (let i = 0, o = 0; i < n; i++, o += 4) {
    const a = rgba[o + 3]! / 255;
    if (a < 1) opaque = false;
    shape[i] = a;
    paint[i] = ((rgba[o]! * 0.3 + rgba[o + 1]! * 0.59 + rgba[o + 2]! * 0.11) / 255) * a;
  }
  // Full-bleed ground and wall tiles stay matte unless explicitly boosted (> 1).
  const glowScale = opaque && emissiveScale <= 1 ? 0 : emissiveScale;
  // Twice over makes the rounding smooth, like a pillow rather than a bevel.
  boxBlur(shape, w, h, ROUND, opaque);
  boxBlur(shape, w, h, ROUND, opaque);
  boxBlur(paint, w, h, 1, opaque);
  const height = shape;
  for (let i = 0; i < n; i++) height[i] = shape[i]! * RELIEF + paint[i]! * DETAIL;
  const out = new Uint8ClampedArray(n * 4);
  for (let y = 0; y < h; y++) {
    const up = edge(y - 1, h, opaque) * w;
    const down = edge(y + 1, h, opaque) * w;
    for (let x = 0; x < w; x++) {
      const dx = height[y * w + edge(x + 1, w, opaque)]! - height[y * w + edge(x - 1, w, opaque)]!;
      const dy = height[down + x]! - height[up + x]!;
      // Rising to the right faces left; rising down the picture faces up it.
      const len = Math.sqrt(dx * dx + dy * dy + 1);
      const o = (y * w + x) * 4;
      const em = glowScale > 0 ? emissiveOf(rgba[o]!, rgba[o + 1]!, rgba[o + 2]!, rgba[o + 3]!, glowScale) : 0;
      out[o] = (-dx / len) * 127.5 + 127.5;
      out[o + 1] = (dy / len) * 127.5 + 127.5;
      out[o + 2] = (1 / len) * 127.5 + 127.5;
      out[o + 3] = Math.round(255 * (1 - em));
    }
  }
  return out;
}
