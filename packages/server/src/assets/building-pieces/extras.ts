import { buildingPieces } from '@co-mmo/shared';
import type { Sheet } from './compose.ts';

type LookPieces = buildingPieces.LookPieces;
type HouseLayout = buildingPieces.HouseLayout;

// Rooftop extras (a weathervane, a carved finial, a chimney pot): painted in
// a marked band just above the roof of a look's outside, and kept only
// there. Each extra belongs to the piece it stands on, and only to a piece
// at a high point of the roof line (a gable peak, a chimney, a tower top), so
// a ridge piece repeated along a roof never sprouts a row of weathervanes. In a house it is drawn only
// where the frame is empty, so it never covers the house. Plain 2D.

/** Pixels of room added above a house's frame for extras (the frame keeps a little margin of its own). */
export const ROOM = 60;
/** How far above the roof the band reaches, in pixels. */
export const ZONE = 110;
/**
 * The band's colour in a guide: the background's own magenta. A marked band
 * (tried in dark purple) made the model paint a purple wash over the roof;
 * unmarked, the words name the places and only the band's pixels are kept.
 */
export const ZONE_COLOUR = { r: 255, g: 0, b: 255 } as const;
/** The files a painted look keeps its extras in. */
export const EXTRA_FILES = { index: 'extras.json', colour: 'pieces-extras.png' } as const;
/** How far either side a column looks for a higher roof line, and how much higher it may be, before the column is not a high point. */
const REACH = 60;
const PEAK = 12;
/** How sharply the roof line must turn down for a corner to count as a high point, in pixels over REACH either side. */
const CORNER = 10;
/** Notches in the roof line narrower than twice this are filled before its shape is read. */
const NOTCH = 30;
/** How far either side of a high point the band reaches. */
const WIDEN = 30;
/** The fewest painted pixels that count as an extra; fewer are specks. */
const MIN_PIXELS = 24;

/** One piece's extra: where it stands from the piece's top-left corner, and its place in the extras sheet. */
export interface Extra {
  dx: number;
  dy: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A look's extras by piece number, and the room they need above each frame. */
export interface LookExtras {
  room: number;
  extras: Record<string, Extra>;
}

/** A house's layout with `room` more pixels above it: the frame taller, the corner and every piece lower by that much. */
export function withRoom(layout: HouseLayout, room = ROOM): HouseLayout {
  const { frame } = layout;
  const views = Object.fromEntries(Object.entries(layout.views).map(([v, placed]) => [v, placed.map(([i, x, y]) => [i, x, y + room] as const)]));
  return { frame: { ...frame, height: frame.height + room, origin: [frame.origin[0], frame.origin[1] + room] }, views };
}

/**
 * The rooftop band of a view composed from `layout` (straight RGBA): for
 * each pixel, 1 + the number of the piece an extra there would stand on, or
 * 0 outside the band. The band is the empty air up to ZONE pixels above each
 * column's top, where that top is a high point of the roof line: an extra
 * belongs to the piece there, so a ridge or slope piece repeated along a
 * roof never carries one.
 */
export function rooftopZone(look: LookPieces, layout: HouseLayout, view: string, px: Uint8Array, colour: Sheet): Int32Array {
  const { width: W, height: H } = layout.frame;
  const zone = new Int32Array(W * H);
  const placed = layout.views[view] ?? [];
  const tops = new Int32Array(W).fill(H);
  for (let x = 0; x < W; x++) {
    let top = 0;
    while (top < H && px[(top * W + x) * 4 + 3]! <= 127) top++;
    tops[x] = top;
  }
  // The roof line with small notches filled (battlement gaps, finials), so only its shape counts.
  const line = tops.map((_, x) => {
    let t = H;
    for (let n = Math.max(0, x - NOTCH); n < Math.min(W, x + NOTCH + 1); n++) t = Math.min(t, tops[n]!);
    return t;
  });
  // Then evened out, so a battlement's steps read as the straight line they climb.
  const soft = line.map((t, x) => {
    if (t >= H) return H;
    let sum = 0;
    let n = 0;
    for (let k = Math.max(0, x - NOTCH); k < Math.min(W, x + NOTCH + 1); k++) if (line[k]! < H) (sum += line[k]!), n++;
    return sum / n;
  });
  for (let x = 0; x < W; x++) {
    const top = tops[x]!;
    if (top >= H || top > line[x]! + NOTCH / 2) continue;
    // Only a high point of the roof line (a gable peak, a chimney top, a merlon), never part way up a slope.
    let near = soft[x]!;
    for (let n = Math.max(0, x - REACH); n < Math.min(W, x + REACH + 1); n++) near = Math.min(near, soft[n]!);
    const left = soft[x - REACH] ?? H;
    const right = soft[x + REACH] ?? H;
    // A corner the roof line turns down at, such as a gable's top where the ridge ends, counts too.
    const corner = left < H && right < H && left + right - 2 * soft[x]! >= CORNER;
    if (soft[x]! > near + PEAK && !corner) continue;
    const owner = placed.find(([i, sx, sy]) => {
      const p = look.pieces[i];
      if (!p || x < sx || x >= sx + p.w || top < sy || top >= sy + p.h) return false;
      return colour.data[((p.y + top - sy) * colour.width + p.x + x - sx) * 4 + 3]! > 0;
    });
    if (!owner) continue;
    // A little wider than the peak itself, so a vane's arm or a flag fits, but never down over the house.
    for (let n = Math.max(0, x - WIDEN); n < Math.min(W, x + WIDEN + 1); n++) {
      for (let y = Math.max(0, top - ZONE); y < Math.min(top, tops[n]!); y++) if (!zone[y * W + n]) zone[y * W + n] = owner[0] + 1;
    }
  }
  return zone;
}

/** A guide view with its band kept in the picture (so the guide is cut around it too): the band's pixels in ZONE_COLOUR, opaque. */
export function showZone(px: Uint8Array, zone: Int32Array): Uint8Array {
  const out = Uint8Array.from(px);
  for (let i = 0; i < zone.length; i++) {
    if (!zone[i]) continue;
    out.set([ZONE_COLOUR.r, ZONE_COLOUR.g, ZONE_COLOUR.b, 255], i * 4);
  }
  return out;
}

/** One extra cut from a painting, before it is packed: its pixels as straight RGBA. */
export interface CutExtra {
  piece: number;
  dx: number;
  dy: number;
  w: number;
  h: number;
  data: Uint8Array;
}

/** The extras a painting (in its view's roomy frame) put in the band, one per piece, each cut to what was painted. */
export function cutExtras(layout: HouseLayout, view: string, painted: Uint8Array, zone: Int32Array, isBackground: (r: number, g: number, b: number) => boolean): CutExtra[] {
  const W = layout.frame.width;
  const boxes = new Map<number, { x0: number; y0: number; x1: number; y1: number; n: number }>();
  for (let i = 0; i < zone.length; i++) {
    const owner = zone[i]! - 1;
    if (owner < 0 || isBackground(painted[i * 4]!, painted[i * 4 + 1]!, painted[i * 4 + 2]!)) continue;
    const x = i % W;
    const y = Math.floor(i / W);
    const b = boxes.get(owner) ?? { x0: x, y0: y, x1: x, y1: y, n: 0 };
    boxes.set(owner, { x0: Math.min(b.x0, x), y0: Math.min(b.y0, y), x1: Math.max(b.x1, x), y1: Math.max(b.y1, y), n: b.n + 1 });
  }
  const out: CutExtra[] = [];
  for (const [piece, b] of boxes) {
    if (b.n < MIN_PIXELS) continue;
    const at = layout.views[view]?.find(([i]) => i === piece);
    if (!at) continue;
    const w = b.x1 - b.x0 + 1;
    const h = b.y1 - b.y0 + 1;
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const f = ((b.y0 + y) * W + b.x0 + x) * 4;
        if (zone[f / 4] !== piece + 1 || isBackground(painted[f]!, painted[f + 1]!, painted[f + 2]!)) continue;
        data.set([painted[f]!, painted[f + 1]!, painted[f + 2]!, 255], (y * w + x) * 4);
      }
    }
    out.push({ piece, dx: b.x0 - at[1], dy: b.y0 - at[2], w, h, data });
  }
  return out;
}

/** Packs cut extras side by side into one sheet, with each extra's place in it. */
export function packExtras(cut: CutExtra[]): { index: LookExtras; sheet: Sheet } {
  const width = Math.max(1, cut.reduce((n, e) => n + e.w + 2, 0));
  const height = Math.max(1, ...cut.map((e) => e.h));
  const data = new Uint8Array(width * height * 4);
  const extras: Record<string, Extra> = {};
  let x = 0;
  for (const e of cut) {
    for (let y = 0; y < e.h; y++) data.set(e.data.subarray(y * e.w * 4, (y + 1) * e.w * 4), (y * width + x) * 4);
    extras[e.piece] = { dx: e.dx, dy: e.dy, x, y: 0, w: e.w, h: e.h };
    x += e.w + 2;
  }
  return { index: { room: ROOM, extras }, sheet: { width, height, data } };
}

/** The flat normal extras are lit with: facing the viewer, as the kit's normals put it. */
const FACING = [128, 128, 255] as const;

/**
 * Draws a view's extras into its composed picture (straight RGBA, the roomy
 * frame), only on pixels still empty and in this view's rooftop band for the
 * piece (so a piece that is a peak in one house and part of a ridge in
 * another carries its extra only where it is the peak): their colours from the extras sheet,
 * or for the normal map the facing normal in their shape. Glow maps take none.
 */
export function drawExtras(out: Uint8Array, layout: HouseLayout, view: string, index: LookExtras, sheet: Sheet, map: 'colour' | 'normal', zone: Int32Array): void {
  const { width: W, height: H } = layout.frame;
  for (const [piece, px, py] of layout.views[view] ?? []) {
    const e = index.extras[piece];
    if (!e) continue;
    for (let y = 0; y < e.h; y++) {
      const fy = py + e.dy + y;
      if (fy < 0 || fy >= H) continue;
      for (let x = 0; x < e.w; x++) {
        const fx = px + e.dx + x;
        if (fx < 0 || fx >= W) continue;
        const d = (fy * W + fx) * 4;
        const s = ((e.y + y) * sheet.width + e.x + x) * 4;
        if (out[d + 3] || zone[d / 4] !== piece + 1 || !sheet.data[s + 3]) continue;
        if (map === 'colour') out.set(sheet.data.subarray(s, s + 4), d);
        else out.set([...FACING, 255], d);
      }
    }
  }
}
