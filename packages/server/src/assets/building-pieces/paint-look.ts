import sharp from 'sharp';
import { buildingKit, buildingPieces } from '@co-mmo/shared';
import { STYLE } from '../style-profile.ts';
import { composeView, type Sheet } from './compose.ts';
import { rooftopZone, showZone, withRoom } from './extras.ts';

type LookPieces = buildingPieces.LookPieces;
type HouseLayout = buildingPieces.HouseLayout;

// Painting a look: the image model paints one sample house, a view at a
// time, over its own pieces laid out on magenta (the guide), and each piece
// takes its colours from the first painting it shows in. The outside is
// painted first, so the cut wall stubs in a cutaway are copied from the
// painted outside, and a piece reused across houses shows the same painted
// pixels everywhere (its texture lines up wherever it stands). Shapes,
// normals and glow stay the kit's; only colours change.

/** The guide is padded to this shape on magenta, the shape the image model paints. */
const ASPECT = 5 / 4;
/** The image model's own words for that shape. */
export const PAINT_ASPECT = '5:4';

/** A view's place inside the padded guide: the part of it the house covers, with a margin. */
export interface Frame {
  /** The whole view's size. */
  width: number;
  height: number;
  /** The part of the view sent, in view pixels. */
  cx: number;
  cy: number;
  cw: number;
  ch: number;
  /** Where that part sits in the padded guide. */
  left: number;
  top: number;
  /** The padded guide's size. */
  W: number;
  H: number;
}

/** Margin around the house in a guide, as a share of its larger side. */
const MARGIN = 0.06;

/**
 * Where a view of `width` by `height` sits in its guide, cut to the box its
 * pixels cover (all of it when none is given). A cutaway is shorter than the
 * house's frame, and a guide that is mostly magenta makes the image model
 * ignore the layout and paint a room of its own.
 */
export function guideFrame(width: number, height: number, box = { x: 0, y: 0, w: width, h: height }): Frame {
  const m = Math.round(MARGIN * Math.max(box.w, box.h));
  const cx = Math.max(0, box.x - m);
  const cy = Math.max(0, box.y - m);
  const cw = Math.min(width, box.x + box.w + m) - cx;
  const ch = Math.min(height, box.y + box.h + m) - cy;
  const W = Math.round(Math.max(cw, ch * ASPECT));
  const H = Math.round(W / ASPECT);
  return { width, height, cx, cy, cw, ch, W, H, left: Math.floor((W - cw) / 2), top: Math.floor((H - ch) / 2) };
}

/** The guide frame of a composed view (straight RGBA), cut to the pixels it shows. */
export function frameOf(px: Uint8Array, width: number, height: number): Frame {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3]! <= 127) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x1 < 0 ? guideFrame(width, height) : guideFrame(width, height, { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
}

/** The house of a look whose views show the most different pieces: the one to paint first. */
export function sampleHouse(look: LookPieces): string | undefined {
  return paintOrder(look)[0]?.house;
}

/** A house to paint and how many pieces it shows that no house before it does. */
export interface HouseToPaint {
  house: string;
  views: string[];
  fresh: number;
}

/**
 * The houses to paint so that every piece of a look is painted: the one
 * showing the most pieces first, then each one showing the most pieces still
 * unpainted, until none are left. A piece no painting covers keeps the kit's
 * colours, which shows as a patch on the houses it stands in.
 */
export function paintOrder(look: LookPieces): HouseToPaint[] {
  const shows = Object.entries(look.houses).map(([house, h]) => ({ house, views: Object.keys(h.views), pieces: new Set(Object.values(h.views).flat().map(([i]) => i)) }));
  const done = new Set<number>();
  const out: HouseToPaint[] = [];
  for (;;) {
    let best: (typeof shows)[number] | undefined;
    let fresh = 0;
    for (const h of shows) {
      const n = [...h.pieces].filter((i) => !done.has(i)).length;
      if (n > fresh) [best, fresh] = [h, n];
    }
    if (!best) return out;
    for (const i of best.pieces) done.add(i);
    out.push({ house: best.house, views: best.views, fresh });
  }
}

/** A view as a guide shows it: its layout (with room above for rooftop extras outside), its pixels with the rooftop band shown, and that band. */
export interface GuideView {
  layout: HouseLayout;
  px: Uint8Array;
  zone?: Int32Array;
}

/** The view a guide shows: the outside gets room above the roof and the band extras may be painted in. */
export function guideView(look: LookPieces, house: string, view: string, colour: Sheet): GuideView {
  const base = look.houses[house];
  if (!base?.views[view]) throw new Error(`${house} has no ${view} view`);
  if (view !== 'outside') return { layout: base, px: composeView(look, base, view, colour) };
  const layout = withRoom(base);
  const px = composeView(look, layout, view, colour);
  const zone = rooftopZone(look, layout, view, px, colour);
  return { layout, px: showZone(px, zone), zone };
}

/** A house's view from its look's pieces, on flat magenta, padded to the painted shape: what the image model paints over. */
export async function guidePicture(look: LookPieces, house: string, view: string, colour: Sheet): Promise<Buffer> {
  const { layout, px } = guideView(look, house, view, colour);
  const { width, height } = layout.frame;
  const f = frameOf(px, width, height);
  const picture = await sharp(Buffer.from(px), { raw: { width, height, channels: 4 } })
    .extract({ left: f.cx, top: f.cy, width: f.cw, height: f.ch })
    .png()
    .toBuffer();
  return sharp({ create: { width: f.W, height: f.H, channels: 4, background: { r: 255, g: 0, b: 255, alpha: 1 } } })
    .composite([{ input: picture, left: f.left, top: f.top }])
    .flatten({ background: '#ff00ff' })
    .png()
    .toBuffer();
}

/** The words for the outside's rooftop band. */
const ROOFTOP = 'The only thing you may add: one or two small rooftop extras that suit the building, standing right on the highest points of the roof (the top of a gable, a chimney, a tower top), such as a weathervane, a carved finial or a chimney pot, no taller than a door. Nothing else new anywhere, and no shading or colour on the background around them.';

/** The words sent with a guide: the style, the look's materials, and what to keep exactly. */
export function paintWords(lookId: string, view: string, note = ''): string {
  const look = buildingKit.KIT_LOOKS[lookId];
  const name = look?.name.toLowerCase() ?? 'kit building';
  const materials = look ? `Add surface detail only, never new colours: plaster with ${look.words.plaster} Timbers as ${look.words.timber} Roof as ${look.words.roof} Footing as ${look.words.stone}` : '';
  const colours = 'Keep the colour of every surface exactly as it is in the picture. The left walls and the right walls are the same materials, so they come out the same colours and the same brightness: no side is darker, lit or in shade.';
  const keep = 'It is a layout to follow exactly: keep the building at the same place and size, with the same outline and the same camera angle. Every wall corner, roof edge, post, beam, the footing, the door and every window stay exactly where they are; do not move, add or remove any of them.';
  const words = view === 'outside'
    ? [`Repaint this exact picture of a ${name} building as finished game art.`, keep, colours, 'Only the surfaces get richer.', materials, ROOFTOP]
    : [
      `This picture is the same ${name} building with its roof lifted off and its near walls cut just above the floor, so the empty room inside shows. Repaint it as finished game art.`,
      keep,
      'The two near walls (bottom left and bottom right) are cut away down to a low stone footing a hand high: keep them exactly that low, never raise them, and add no railing, panels, posts or beams there. Only the two far walls stand tall.',
      colours,
      'Only the surfaces get richer: floor boards, the inside of the walls, the posts. The room is empty: no furniture, no rugs, no people.',
      materials,
    ];
  return [
    STYLE.base,
    'NO BAKED LIGHTING: every material is one flat base colour on all its facets, the same on the left and the right walls, with no cast shadow, lit side, highlight, gradient or glow; windows are flat glass, not lit from inside.',
    ...words,
    'Keep the flat magenta (#FF00FF) background exactly as it is, and paint nothing on it: no ground, no grass, no shadow, no smoke.',
    ...(note.trim() ? [`Also: ${note.trim().slice(0, 600)}`] : []),
  ].filter(Boolean).join('\n');
}

/** A painting brought back onto its view's frame, as straight RGBA: magenta outside the part that was sent. */
export async function paintingInFrame(picture: Buffer, f: Frame): Promise<Uint8Array> {
  const { data } = await sharp(picture)
    .resize(f.W, f.H, { fit: 'fill' })
    .extract({ left: f.left, top: f.top, width: f.cw, height: f.ch })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = new Uint8Array(f.width * f.height * 4);
  for (let i = 0; i < out.length; i += 4) {
    out[i] = 255;
    out[i + 2] = 255;
    out[i + 3] = 255;
  }
  for (let y = 0; y < f.ch; y++) {
    const from = y * f.cw * 4;
    out.set(data.subarray(from, from + f.cw * 4), ((f.cy + y) * f.width + f.cx) * 4);
  }
  return out;
}

/** Whether a painted pixel is the magenta background (or a fringe of it). */
export const isMagenta = (r: number, g: number, b: number): boolean => r - g > 90 && b - g > 90 && Math.abs(r - b) < 110;

/** Whether a painted pixel is tinted by the magenta background it was painted against: the fringe along an edge. */
export const isFringe = (r: number, g: number, b: number): boolean => r - g > 40 && b - g > 40;

/** How one painting fared: its outline against the guide's, magenta inside the house, and light painted in. */
export interface PaintingReport {
  /** Pixels where both the guide and the painting show the house, over pixels where either does. */
  outline: number;
  /** Pixels inside the house left magenta (taken from the kit instead). */
  magenta: number;
  /** The painting's mean brightness over the guide's, inside the house: 1 when it kept the guide's values. */
  brightness: number;
  /** How much warmer (red over blue, in 0-255 steps) the painting came out than the guide, inside the house: 0 when it kept the guide's hues. */
  warmth: number;
  /** How much brighter the painting made walls facing right than walls facing left, against the guide: 1 when it painted no light. */
  sides: number;
  /** Pixels painted in the rooftop band: the extras it adds. */
  extras: number;
  /** Plain words for each check that failed. */
  problems: string[];
}

/** The least outline overlap a painting may have. */
export const MIN_OUTLINE = 0.97;
/** How far the right-to-left brightness may drift from the guide's before it counts as painted light. */
const MAX_SIDES = 1.2;
/** How far a painting's mean brightness may drift from its guide's: a darker or lit-up room does not match the views painted before it. */
const MAX_BRIGHTNESS = 1.35;
/** How far a painting may turn warmer or colder than its guide: a blue-lit room next to a warm outside does not match (tried: 42 for a moonlit room, under 17 for matching ones). */
const MAX_WARMTH = 25;

const luma = (px: ArrayLike<number>, i: number) => 0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]!;

/** Checks a painting (in its frame) against the guide view and its normals. */
export function checkPainting(painted: Uint8Array, guide: Uint8Array, normal: Uint8Array, zone?: Int32Array): PaintingReport {
  let both = 0;
  let either = 0;
  let magenta = 0;
  let extras = 0;
  const mean = { guide: 0, painted: 0, warmth: 0, n: 0 };
  const side = { guide: [0, 0, 0, 0], painted: [0, 0, 0, 0] }; // left sum, left n, right sum, right n
  for (let i = 0; i < guide.length; i += 4) {
    const inPainting = !isMagenta(painted[i]!, painted[i + 1]!, painted[i + 2]!);
    // The rooftop band is free to paint in or leave: only what is painted there counts.
    if (zone?.[i / 4]) {
      if (inPainting) extras++;
      continue;
    }
    const inGuide = guide[i + 3]! > 127;
    if (inGuide && inPainting) both++;
    if (inGuide || inPainting) either++;
    if (!inGuide) continue;
    if (!inPainting) {
      magenta++;
      continue;
    }
    mean.guide += luma(guide, i);
    mean.painted += luma(painted, i);
    mean.warmth += painted[i]! - painted[i + 2]! - (guide[i]! - guide[i + 2]!);
    mean.n++;
    // Walls facing the viewer's left or right (the normal map's red channel).
    const nx = normal[i]! / 127.5 - 1;
    const k = nx < -0.4 ? 0 : nx > 0.4 ? 2 : -1;
    if (k < 0) continue;
    side.guide[k]! += luma(guide, i);
    side.guide[k + 1]!++;
    side.painted[k]! += luma(painted, i);
    side.painted[k + 1]!++;
  }
  const ratio = (s: number[]) => (s[1]! && s[3]! ? (s[2]! / s[3]! + 1) / (s[0]! / s[1]! + 1) : 1);
  const sides = ratio(side.painted) / ratio(side.guide);
  const outline = either ? both / either : 1;
  const brightness = (mean.painted + 1) / (mean.guide + 1);
  const warmth = mean.n ? mean.warmth / mean.n : 0;
  const problems: string[] = [];
  if (outline < MIN_OUTLINE) problems.push(`Its outline matches the layout only ${(outline * 100).toFixed(1)}% (needs ${MIN_OUTLINE * 100}%): something was moved, added or left out.`);
  if (sides > MAX_SIDES || sides < 1 / MAX_SIDES) problems.push(`One side of the building came out ${Math.round(Math.abs(sides - 1) * 100)}% brighter than the other: light was painted in.`);
  if (brightness > MAX_BRIGHTNESS || brightness < 1 / MAX_BRIGHTNESS) problems.push(`It came out ${Math.round(Math.abs(brightness - 1) * 100)}% ${brightness > 1 ? 'brighter' : 'darker'} than the layout, so it would not match the rest of the look.`);
  if (Math.abs(warmth) > MAX_WARMTH) problems.push(`It came out much ${warmth > 0 ? 'warmer' : 'colder'} than the layout, as if lit by ${warmth > 0 ? 'fire' : 'moonlight'}, so it would not match the rest of the look.`);
  return { outline, magenta, brightness, warmth, sides, extras, problems };
}

/** A painting a look's pieces take colours from: one view of one house, in its frame. */
export interface PaintingInFrame {
  house: string;
  view: string;
  px: Uint8Array;
}

/**
 * A new colour sheet: each piece takes its colours from the first painting it
 * shows in (outside before cutaways, as given), pixel for pixel where it
 * covers the frame; edges painted magenta keep the kit's colour. Returns the
 * sheet and how many pieces were painted.
 */
export function paintPieces(look: LookPieces, colour: Sheet, paintings: PaintingInFrame[]): { data: Uint8Array; painted: number } {
  const data = Uint8Array.from(colour.data);
  const done = new Set<number>();
  for (const p of paintings) {
    const layout = look.houses[p.house];
    const placed = layout?.views[p.view];
    if (!layout || !placed) continue;
    const { width: W, height: H } = layout.frame;
    const places = new Map<number, [number, number][]>();
    for (const [index, px, py] of placed) if (!done.has(index)) places.set(index, [...(places.get(index) ?? []), [px, py]]);
    for (const [index, at] of places) {
      const piece = look.pieces[index];
      if (!piece) continue;
      done.add(index);
      // The painted pixel of the piece at one place, or undefined where the painting left magenta or the frame ends.
      const read = ([px, py]: [number, number], x: number, y: number): number | undefined => {
        const fx = px + x;
        const fy = py + y;
        if (fx < 0 || fx >= W || fy < 0 || fy >= H) return undefined;
        const f = (fy * W + fx) * 4;
        return isMagenta(p.px[f]!, p.px[f + 1]!, p.px[f + 2]!) ? undefined : f;
      };
      const [px, py] = typical(at, piece, colour, p.px, read);
      for (let y = 0; y < piece.h; y++) {
        for (let x = 0; x < piece.w; x++) {
          const s = ((piece.y + y) * colour.width + piece.x + x) * 4;
          if (!data[s + 3]) continue;
          const f = read([px, py], x, y);
          if (f === undefined) continue;
          // A magenta fringe keeps the kit's colour, unless the kit is that colour itself.
          if (isFringe(p.px[f]!, p.px[f + 1]!, p.px[f + 2]!) && !isFringe(data[s]!, data[s + 1]!, data[s + 2]!)) continue;
          data.set(p.px.subarray(f, f + 3), s);
        }
      }
    }
  }
  return { data, painted: done.size };
}

/**
 * Of the places a piece stands in one painting, the one painted most like
 * the rest: the nearest to their middle colour, pixel by pixel. Something
 * painted once over a repeated piece (the foot of a weathervane on one ridge
 * bay) then stays where it was painted instead of repeating along the roof.
 */
function typical(at: [number, number][], piece: buildingPieces.Piece, colour: Sheet, px: Uint8Array, read: (at: [number, number], x: number, y: number) => number | undefined): [number, number] {
  if (at.length < 3) return at[0]!;
  const score = new Float64Array(at.length);
  const values: number[] = [];
  for (let y = 0; y < piece.h; y += 2) {
    for (let x = 0; x < piece.w; x += 2) {
      if (!colour.data[((piece.y + y) * colour.width + piece.x + x) * 4 + 3]) continue;
      for (let c = 0; c < 3; c++) {
        values.length = 0;
        const seen = at.map((a) => read(a, x, y));
        for (const f of seen) if (f !== undefined) values.push(px[f + c]!);
        if (values.length < 3) continue;
        values.sort((a, b) => a - b);
        const middle = values[values.length >> 1]!;
        seen.forEach((f, k) => (score[k]! += f === undefined ? 255 : Math.abs(px[f + c]! - middle)));
      }
    }
  }
  let best = 0;
  for (let k = 1; k < at.length; k++) if (score[k]! < score[best]!) best = k;
  return at[best]!;
}
