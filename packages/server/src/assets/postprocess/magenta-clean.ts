// Helpers for cleaning small enclosed #FF00FF magenta pockets that survive
// CIELAB hole-filling while preserving 1–2px dark cords (bowstrings, staves,
// fishing lines) tainted by JPEG 4:2:0 magenta chroma bleed.

export interface RgbKey {
  r: number;
  g: number;
  b: number;
}

/** True when a backdrop key is vivid magenta (high R and B, low G). */
export function isVividMagentaKey(key: RgbKey): boolean {
  return key.r > 180 && key.b > 180 && key.g < 90;
}

/**
 * True for subject hues that must never be cleared as enclosed magenta:
 * warm reds/ambers/oranges/golds, cool slates/blues, greens/cyans, and bright
 * creams/whites.
 */
export function isProtectedSubjectColor(r: number, g: number, b: number): boolean {
  // Warm reds, ambers, oranges, and golds.
  if (b < 95 && r > b + 40) return true;
  if (r > b + 35 && g >= b - 5) return true;
  // Cool slates and blues.
  if (b > r + 14 && r - g < 32) return true;
  // Greens and cyans.
  if (g > r + 16) return true;
  // Bright creams and whites.
  if (g >= 150 && Math.min(r, b) - g < 35) return true;
  return false;
}

const AXES: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

function isFlankBackdrop(data: Buffer, w: number, h: number, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= w || y >= h) return false;
  const o = (y * w + x) * 4;
  if (data[o + 3]! < 180) return true;
  const r = data[o]!, g = data[o + 1]!, b = data[o + 2]!;
  return r > 170 && b > 170 && Math.min(r - g, b - g) > 60;
}

/**
 * Detects 1–2px-wide dark lines/cords (e.g. bowstrings, staves, fishing lines)
 * where JPEG 4:2:0 subsampling bled #FF00FF chroma into the dark core: low
 * green channel (`g < 55`), bounded chroma (`min(r, b) < 155`), flanked by
 * transparent or bright magenta pixels within ±1..2px along any cardinal or
 * diagonal axis.
 */
export function isThinDarkRidge(data: Buffer, w: number, h: number, idx: number): boolean {
  const o = idx * 4;
  const a = data[o + 3]!;
  if (a === 0) return false;
  const r = data[o]!, g = data[o + 1]!, b = data[o + 2]!;
  if (g >= 55 || Math.min(r, b) >= 155) return false;

  const x = idx % w;
  const y = (idx - x) / w;
  for (const [dx, dy] of AXES) {
    const neg = isFlankBackdrop(data, w, h, x - dx, y - dy) || isFlankBackdrop(data, w, h, x - dx * 2, y - dy * 2);
    if (!neg) continue;
    const pos = isFlankBackdrop(data, w, h, x + dx, y + dy) || isFlankBackdrop(data, w, h, x + dx * 2, y + dy * 2);
    if (pos) return true;
  }
  return false;
}

function isPocketCandidate(data: Buffer, w: number, h: number, idx: number): boolean {
  const o = idx * 4;
  if (data[o + 3]! === 0) return false;
  const r = data[o]!, g = data[o + 1]!, b = data[o + 2]!;
  if (r <= 145 || b <= 145) return false;
  if (Math.min(r - g, b - g) < 48) return false;
  if (isProtectedSubjectColor(r, g, b)) return false;
  return !isThinDarkRidge(data, w, h, idx);
}

/**
 * In-place cleanup after flood-fill/edge-unmixing on a vivid magenta key:
 * 1. Neutralizes JPEG 4:2:0 magenta chroma bleed on 1–2px dark ridges while
 *    preserving their alpha so bowstrings and thin cords survive.
 * 2. Clears small enclosed hot-magenta pockets (≥2 connected pixels) and
 *    softly despills their immediate 1px opaque rim neighbors.
 */
export function cleanEnclosedMagentaPocketsAndCords(data: Buffer, w: number, h: number, key: RgbKey): void {
  if (!isVividMagentaKey(key)) return;
  const size = w * h;
  const snap = Buffer.from(data);

  // 1. Neutralize thin dark cords tainted by magenta chroma bleed.
  const cordMask = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    if (!isThinDarkRidge(snap, w, h, i)) continue;
    cordMask[i] = 1;
    const o = i * 4;
    const r = data[o]!, g = data[o + 1]!, b = data[o + 2]!;
    if (Math.min(r - g, b - g) > 8) {
      const cap = Math.min(255, g + 6);
      data[o] = Math.min(r, cap);
      data[o + 2] = Math.min(b, cap);
    }
  }

  // 2. Flood-fill and clear enclosed hot-magenta pockets (2px and up).
  const seen = new Uint8Array(size);
  const cleared = new Uint8Array(size);
  for (let start = 0; start < size; start++) {
    if (seen[start] || cordMask[start] || !isPocketCandidate(snap, w, h, start)) continue;
    const region = [start];
    seen[start] = 1;
    for (let k = 0; k < region.length; k++) {
      const i = region[k]!;
      const x = i % w;
      for (const n of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (n < 0 || n >= size || seen[n] || cordMask[n] || !isPocketCandidate(snap, w, h, n)) continue;
        seen[n] = 1;
        region.push(n);
      }
    }
    if (region.length < 2) continue;
    for (const i of region) {
      cleared[i] = 1;
      data[i * 4 + 3] = 0;
    }
  }

  // 3. Softly despill immediate 1px non-transparent rim neighbors of cleared pockets.
  for (let i = 0; i < size; i++) {
    if (!cleared[i]) continue;
    const x = i % w;
    const y = (i - x) / w;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const xx = x + dx;
        const yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const n = yy * w + xx;
        if (cleared[n] || cordMask[n]) continue;
        const o = n * 4;
        if (data[o + 3]! === 0) continue;
        const r = data[o]!, g = data[o + 1]!, b = data[o + 2]!;
        if (isProtectedSubjectColor(r, g, b)) continue;
        const excess = Math.min(r - g, b - g);
        if (excess > 12) {
          const cap = Math.min(255, g + 12);
          data[o] = Math.min(r, cap);
          data[o + 2] = Math.min(b, cap);
        }
      }
    }
  }
}
