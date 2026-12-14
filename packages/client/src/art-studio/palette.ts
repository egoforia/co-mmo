// A picture's palette, read in the browser from its pixels, and the code
// colour change the Studio shows as a PREVIEW only (the Owner's rule,
// 2026-12-14): the game never shows a picture whose colours code changed.
// Keeping a colour change means a reviewed repaint that the preview guides.

/** One colour of the palette and its share of the picture's painted pixels (0 to 1). */
export interface Swatch {
  hex: string;
  share: number;
}

/** A colour change: hue turned by degrees, saturation and lightness moved by -1 to 1. */
export interface Shift {
  hue: number;
  saturation: number;
  lightness: number;
}

/** Most swatches shown. */
export const MOST_SWATCHES = 8;
/** How far (0 to 441 in RGB) a pixel may sit from a picked swatch and still change with it. */
export const NEAR = 48;

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')}`;

/** The colour as RGB numbers. */
export function rgbOf(h: string): [number, number, number] {
  const n = Number.parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const distance = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

/**
 * The picture's main colours, most used first: painted pixels (alpha over
 * 128, and not the magenta key) are put in coarse boxes, each box's mean is
 * its colour, and boxes closer than NEAR join the bigger one.
 */
export function paletteOf(data: ArrayLike<number>): Swatch[] {
  const boxes = new Map<number, [number, number, number, number]>();
  let painted = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
    if (data[i + 3]! < 128 || (r > 200 && g < 60 && b > 200)) continue;
    painted++;
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const box = boxes.get(key) ?? [0, 0, 0, 0];
    box[0] += r;
    box[1] += g;
    box[2] += b;
    box[3]++;
    boxes.set(key, box);
  }
  const merged: { rgb: [number, number, number]; count: number }[] = [];
  for (const [r, g, b, count] of [...boxes.values()].sort((x, y) => y[3] - x[3])) {
    const rgb: [number, number, number] = [r / count, g / count, b / count];
    const near = merged.find((m) => distance(m.rgb, rgb) < NEAR);
    if (near) near.count += count;
    else merged.push({ rgb, count });
  }
  return merged
    .sort((a, b) => b.count - a.count)
    .slice(0, MOST_SWATCHES)
    .map((m) => ({ hex: hex(...m.rgb), share: painted ? m.count / painted : 0 }));
}

/** RGB (0 to 255) as hue (degrees), saturation and lightness (0 to 1). */
export function toHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

/** Hue, saturation and lightness back to RGB (0 to 255). */
export function fromHsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

/** One colour with the shift applied. */
export function shifted(rgb: readonly number[], shift: Shift): [number, number, number] {
  const [h, s, l] = toHsl(rgb[0]!, rgb[1]!, rgb[2]!);
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  return fromHsl((((h + shift.hue) % 360) + 360) % 360, clamp(s + shift.saturation), clamp(l + shift.lightness)).map(Math.round) as [number, number, number];
}

/** The swatch's colour after the shift, as hex. */
export function shiftedHex(h: string, shift: Shift): string {
  return hex(...shifted(rgbOf(h), shift));
}

/** Changes the pixels near the picked swatches in place (the preview's copy only). Returns how many changed. */
export function recolour(data: { [i: number]: number; length: number }, picked: readonly string[], shift: Shift): number {
  const targets = picked.map(rgbOf);
  let changed = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! < 16) continue;
    const px = [data[i]!, data[i + 1]!, data[i + 2]!];
    if (!targets.some((t) => distance(t, px) < NEAR)) continue;
    const [r, g, b] = shifted(px, shift);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    changed++;
  }
  return changed;
}

/** What the repaint is asked, with the preview sent as its first reference. */
export function recolourWords(picked: readonly string[], shift: Shift): string {
  const pairs = picked.map((h) => `${h} to ${shiftedHex(h, shift)}`).join(', ');
  return `Change these colours, as the first reference picture (a rough colour preview) shows: ${pairs}. Paint the new colours properly, with the same light, shading and texture as before. Keep everything else exactly the same: the same shape, size, position, angle and the other colours.`;
}
