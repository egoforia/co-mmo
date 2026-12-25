import { execFile } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { TURNTABLE_WAYS, heldBehind, type IsoWay } from '@co-mmo/shared';
import { removeKeyBackground, removeKeySpill } from './postprocess.ts';
import { cut2x2Figures, GRID_2X2_QUADRANTS, GRID_2X2_WAYS, normalizeSheetFigures, type SheetLayout } from './turnaround-grid.ts';
import { countFigures, cutFigures, type Box } from './walk-frames.ts';
import { KEY_COLOR } from './style.ts';
import { STYLE } from './style-profile.ts';

// Walks painted as video: the image model paints a look standing in each
// direction, a video model makes that picture walk in place and come back to
// it, and one walk cycle is cut out of the clip. Every frame comes from the
// same clip, so the walker keeps one look, one size and one grip on what they
// carry, which pictures painted one at a time never managed.

/** Size of the clip's frames; the walker stands in the middle. */
export const VIDEO_FRAME = { width: 1280, height: 720 };
const FIGURE_HEIGHT = 520;
const FOOT_MARGIN = 80;

/** Something a look carries, by the wearer's own side, so each view knows whether it is near or far. */
export interface Carried {
  item: string;
  side: 'right' | 'left' | 'back';
}

/** What the walking looks carry; a wished look adds its own line. */
export const LOOK_GEAR: Record<string, Carried[]> = {
  // The walking looks carry nothing: their weapon or charm is drawn in hand by the game (held items).
};

const SEEN: Record<IsoWay, string> = {
  // The isometric camera's ways: turned exactly halfway, which the model drifts away from unless told both ends.
  // "Turned to the left" reads as the figure's own left (the picture's right), so each is named by the
  // picture's corner and the nearer shoulder instead.
  'front-left': "in a three-quarter view from the front, facing the LOWER-LEFT corner of the picture: the nose, chest and toes point towards the viewer's left, exactly halfway between facing the viewer and a profile facing the left edge of the picture; their LEFT shoulder is nearer to us and their right shoulder further away",
  'front-right': "in a three-quarter view from the front, facing the LOWER-RIGHT corner of the picture: the nose, chest and toes point towards the viewer's right, exactly halfway between facing the viewer and a profile facing the right edge of the picture; their RIGHT shoulder is nearer to us and their left shoulder further away",
  'back-left': "in a three-quarter view from behind, facing the UPPER-LEFT corner of the picture: turned away from us and towards the viewer's left, exactly halfway between seen from behind and a profile facing the left edge of the picture; we see their back and the back of the head, the face hidden; their LEFT shoulder is nearer to us",
  'back-right': "in a three-quarter view from behind, facing the UPPER-RIGHT corner of the picture: turned away from us and towards the viewer's right, exactly halfway between seen from behind and a profile facing the right edge of the picture; we see their back and the back of the head, the face hidden; their RIGHT shoulder is nearer to us",
};

/** Direction descriptions tailored to four-legged animals and mounts, using quadruped anatomy. */
const SEEN_QUADRUPED: Record<IsoWay, string> = {
  'front-left': "in a three-quarter view from the front, facing diagonally toward the LOWER-LEFT corner of the picture: the muzzle, chest and four hooves point towards the viewer's left, exactly halfway between facing the viewer and a profile facing the left edge of the picture; their LEFT flank and front-left leg are nearer to us and their right flank further away",
  'front-right': "in a three-quarter view from the front, facing diagonally toward the LOWER-RIGHT corner of the picture: the muzzle, chest and four hooves point towards the viewer's right, exactly halfway between facing the viewer and a profile facing the right edge of the picture; their RIGHT flank and front-right leg are nearer to us and their left flank further away",
  'back-left': "in a three-quarter view from behind, facing diagonally toward the UPPER-LEFT corner of the picture: turned away from us and towards the viewer's left, exactly halfway between seen from behind and a profile facing the left edge of the picture; we see their back, rump, and the back of the head, the muzzle hidden; their LEFT flank is nearer to us",
  'back-right': "in a three-quarter view from behind, facing diagonally toward the UPPER-RIGHT corner of the picture: turned away from us and towards the viewer's right, exactly halfway between seen from behind and a profile facing the right edge of the picture; we see their back, rump, and the back of the head, the muzzle hidden; their RIGHT flank is nearer to us",
};

/** The mirror of each isometric way, which the image model kept painting instead. */
const WRONG_CORNER: Record<IsoWay, string> = {
  'front-left': 'facing the lower-right corner',
  'front-right': 'facing the lower-left corner',
  'back-left': 'facing the upper-right corner',
  'back-right': 'facing the upper-left corner',
};

/**
 * Where each carried item shows in a view, item by item. Rules about "their
 * left side" in general fail; naming each item and saying in front of or
 * behind the body works.
 */
export function gearPlacement(gear: Carried[], direction: IsoWay): string {
  const where = (g: Carried): string => {
    if (g.side === 'back') return direction.startsWith('back-') ? `the ${g.item} is fully seen on the back` : `the ${g.item} peeks out behind the body`;
    // Turned halfway, the side turned towards the way they face is the far one, as the game draws held items.
    return heldBehind(direction, g.side)
      ? `the ${g.item} is on the far side, BEHIND the body, partly hidden`
      : `the ${g.item} is on the near side, IN FRONT of the body, fully visible`;
  };
  return gear.length ? `In this view: ${gear.map(where).join('; ')}.` : '';
}

/** The prompt for painting a look standing still facing one way, from its front-facing reference. */
export function viewPrompt(name: string, gear: Carried[], direction: IsoWay, references = 1): string {
  const from = references > 1
    ? `from the ${references} reference images alone (all of them show ${name}: take every detail from them, such as how clothes hang seen from different sides)`
    : 'from the reference image alone';
  return [
    STYLE.base,
    `Paint ${name} ${from}, full body, standing in a relaxed pose, ${SEEN[direction]}. Copy exactly how they look: face, hair, clothes, colours, proportions and what they carry.`,
    'Paint them in the style described above, even where the reference images are painted in another style.',
    gearPlacement(gear, direction),
    `Exactly one figure, centred, with wide empty margin all around. Background: one flat pure magenta (${STYLE.keyColor.hex}), with no floor or shadow. No magenta in the character.`,
    `Avoid: ${[...STYLE.negatives, 'second figure', 'turnaround sheet', 'cast shadow', WRONG_CORNER[direction]].join(', ')}.`,
  ].filter(Boolean).join('\n');
}

export interface WaysSheetPromptOptions {
  references?: number;
  order?: readonly IsoWay[];
  hasGuide?: boolean;
  layout?: SheetLayout;
}

/**
 * The prompt for painting a look standing in all four isometric ways at
 * once — either side by side (`1x4` turntable row) or in a `2x2` grid on a `1:1`
 * square canvas (`Top-Left: front-left`, `Top-Right: front-right`,
 * `Bottom-Left: back-left`, `Bottom-Right: back-right`).
 */
export function waysSheetPrompt(
  name: string,
  gear: Carried[],
  referencesOrOptions: number | WaysSheetPromptOptions = 1,
  order?: readonly IsoWay[],
  hasGuide = false,
  layout: SheetLayout = '1x4',
): string {
  const opts: WaysSheetPromptOptions = typeof referencesOrOptions === 'object'
    ? referencesOrOptions
    : { references: referencesOrOptions, order, hasGuide, layout };
  const refs = opts.references ?? 1;
  const guide = opts.hasGuide ?? false;
  const mode = opts.layout ?? '1x4';
  const ways = opts.order ?? (mode === '2x2' ? GRID_2X2_WAYS : TURNTABLE_WAYS);
  const charRefs = guide ? Math.max(1, refs - 1) : refs;
  const from = guide
    ? (charRefs > 1 ? `from the ${charRefs} character reference images` : 'from their character reference image')
    : (refs > 1 ? `from the ${refs} reference images alone (all of them show ${name})` : 'from the reference image alone');
  const copyInstruction = guide
    ? `All four are the same ${name}: copy exactly how they look in their character reference (face, hair, clothes, colours, proportions and what they carry), the same in every view; only the way they face changes to match each isometric angle.`
    : `All four are the same ${name}: copy exactly how they look in the reference (face, hair, clothes, colours, proportions and what they carry), the same in every view; only the way they face changes.`;

  if (mode === '2x2') {
    const avoid2x2 = [...STYLE.negatives, 'a fifth figure', '1x4 single row', 'squashed or narrowed body proportions', 'grid lines or dividing borders', 'figures touching or overlapping', 'labels', 'numbers', 'cast shadow'];
    return [
      STYLE.base,
      `Paint ${name} ${from}, four times arranged in a 2×2 grid on a 1:1 square canvas, full body, standing in a relaxed pose, all four the exact same height and scale, centered within their four quadrants with generous empty pure magenta (${STYLE.keyColor.hex}) horizontal and vertical gutters between quadrants so no two touch:`,
      ...ways.map((way, i) => `- ${GRID_2X2_QUADRANTS[i] ?? `Cell ${i + 1}`} (${way}): ${SEEN[way]}.${gear.length ? ` ${gearPlacement(gear, way)}` : ''}`),
      `Preserve the exact body width-to-height proportions, silhouette bulk, and anatomy of ${name} from the character reference — never squash, narrow, or stretch stout or wide characters.`,
      copyInstruction,
      'Paint them in the style described above, even where the reference images are painted in another style.',
      `Background: one flat pure magenta (${STYLE.keyColor.hex}) behind all four with generous empty ${STYLE.keyColor.hex} gutters between quadrants, with no floor, grid lines, shadow, labels or numbers. No magenta in the character.`,
      `Avoid: ${avoid2x2.join(', ')}.`,
    ].join('\n');
  }

  const guideInstruction = guide
    ? 'Use the 4-way isometric standing guide image as the layout and pose reference: it shows the 4 isometric angles, spacing, and turntable rotation (front-left, front-right, back-right, back-left).'
    : '';
  const sizeAndLine = guide
    ? 'all four the exact same height and scale, standing with feet planted on the same horizontal ground baseline (identical Y coordinate for feet across all four views)'
    : 'all four the same size and standing on the same line';
  const avoidList = guide
    ? [...STYLE.negatives, 'a fifth figure', 'figures touching or overlapping', 'repeating the same facing angle or pose across adjacent figures', 'uneven ground line or floating figures', 'labels', 'numbers', 'cast shadow']
    : [...STYLE.negatives, 'a fifth figure', 'figures touching or overlapping', 'labels', 'numbers', 'cast shadow'];

  return [
    STYLE.base,
    `Paint ${name} ${from}, four times side by side in one row, full body, standing in a relaxed pose, ${sizeAndLine}, evenly spaced with wide empty gaps so no two touch.${guideInstruction ? ` ${guideInstruction}` : ''} From left to right:`,
    ...ways.map((way, i) => `${i + 1}. ${SEEN[way]}.${gear.length ? ` ${gearPlacement(gear, way)}` : ''}`),
    copyInstruction,
    'Paint them in the style described above, even where the reference images are painted in another style.',
    `Background: one flat pure magenta (${STYLE.keyColor.hex}) behind all four, with no floor, shadow, labels or numbers. No magenta in the character.`,
    `Avoid: ${avoidList.join(', ')}.`,
  ].join('\n');
}

/**
 * Directional verification for sliced turnaround figures.
 * For bilateral/symmetrical characters, opposite angles are horizontal mirrors of each other:
 * diff(FL, flop(FR)) < diff(FL, FR) confirms genuine opposite diagonals rather than duplicate poses.
 */
export async function verifySheetDirections(figures: Record<IsoWay, Buffer>): Promise<{
  frontsOpposite: boolean;
  backsOpposite: boolean;
  frontDiffSame: number;
  frontDiffFlop: number;
  backDiffSame: number;
  backDiffFlop: number;
}> {
  const toBuf = async (b: Buffer, flop = false) => {
    let s = sharp(b);
    if (flop) s = s.flop();
    return s.resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).raw().toBuffer();
  };
  const diffBufs = (a: Buffer, b: Buffer) => {
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += Math.abs(a[i]! - b[i]!);
    return sum / a.length;
  };
  const [fl, fr, frFlop, br, bl, blFlop] = await Promise.all([
    toBuf(figures['front-left']),
    toBuf(figures['front-right']),
    toBuf(figures['front-right'], true),
    toBuf(figures['back-right']),
    toBuf(figures['back-left']),
    toBuf(figures['back-left'], true),
  ]);
  const frontDiffSame = diffBufs(fl, fr);
  const frontDiffFlop = diffBufs(fl, frFlop);
  const backDiffSame = diffBufs(br, bl);
  const backDiffFlop = diffBufs(br, blFlop);
  return {
    frontsOpposite: frontDiffFlop < frontDiffSame,
    backsOpposite: backDiffFlop < backDiffSame,
    frontDiffSame,
    frontDiffFlop,
    backDiffSame,
    backDiffFlop,
  };
}

export interface WaysFromSheetOptions {
  /**
   * If true, scales each figure proportionally to a shared uniform character height
   * and composites them onto a shared canvas frame anchored to an identical ground baseline.
   * Completely eliminates height differences, aspect-ratio distortion, and foot jitter.
   */
  normalize?: boolean;
  padding?: number;
  bodyHeight?: number;
  /** Sheet layout (`'1x4'` row, `'2x2'` square grid, or `'auto'` when omitted based on `width / height < 1.35`). */
  layout?: SheetLayout | 'auto';
}

/** The four figures of a painted ways sheet, cut out, by the way each faces (`TURNTABLE_WAYS` for `1x4`, `GRID_2X2_WAYS` for `2x2`). */
export async function waysFromSheet(
  painted: Buffer,
  order?: readonly IsoWay[],
  options: WaysFromSheetOptions = {},
): Promise<Record<IsoWay, Buffer>> {
  const pngInput = await sharp(painted).png().toBuffer();
  const meta = await sharp(pngInput).metadata();
  const isAuto2x2 = (options.layout === undefined || options.layout === 'auto')
    && (order === undefined || order.length === 4)
    && (meta.width ?? 0) > 0
    && (meta.height ?? 0) > 0
    && (meta.width! / meta.height!) < 1.35;
  const resolvedLayout: SheetLayout = options.layout === '2x2' || options.layout === '1x4'
    ? options.layout
    : (isAuto2x2 ? '2x2' : '1x4');
  const effectiveOrder = order ?? (resolvedLayout === '2x2' ? GRID_2X2_WAYS : TURNTABLE_WAYS);

  const { png, key } = await removeKeyBackground(pngInput, undefined, { holes: true });
  const clean = await removeKeySpill(png, undefined, key);

  let figurePngs: Buffer[];
  if (resolvedLayout === '2x2') {
    figurePngs = await cut2x2Figures(clean);
  } else {
    const count = await countFigures(clean, { dropEdgeBits: true });
    if (count !== effectiveOrder.length) throw new Error(`The sheet shows ${count} figures instead of ${effectiveOrder.length}.`);
    const figures = (await cutFigures(clean, { count: effectiveOrder.length, dropEdgeBits: true })).sort((a, b) => a.box.left - b.box.left);
    figurePngs = figures.map((f) => f.png);
  }

  const out = options.normalize ? await normalizeSheetFigures(figurePngs, options) : figurePngs;
  return Object.fromEntries(effectiveOrder.map((way, i) => [way, out[i]!])) as Record<IsoWay, Buffer>;
}

export { GRID_2X2_WAYS, TURNTABLE_WAYS, type SheetLayout };

/** The prompt that makes a standing picture walk in place and come back to the same pose. */
export function walkVideoPrompt(gear: Carried[], direction: IsoWay, body = 'two-legged'): string {
  const isQuadruped = body === 'four-legged';
  // Clips drifted out of the three-quarter turn and slid their feet, so both are spelled out.
  const facing = isQuadruped
    ? `${SEEN_QUADRUPED[direction]}: the creature's body strictly keeps exactly this three-quarter isometric diagonal turn the whole time, never turning square to the camera or rotating into a side profile/flank view, and every hoof that touches the ground stays planted where it lands until it lifts again, with no sliding`
    : `${SEEN[direction]}: the body keeps exactly this three-quarter turn the whole time, never turning square to the camera or side-on, and a foot that touches the ground stays planted where it lands until it lifts again, with no sliding`;

  // A crawler has no arms to swing; its legs move in turns instead. Quadrupeds step in alternating diagonal pairs.
  const gait = body === 'two-legged'
    ? 'a brisk, cheerful walk with clear alternating steps and arms swinging'
    : isQuadruped
      ? 'a steady four-legged quadruped walk with legs stepping in alternating pairs'
      : 'a steady scuttle with its legs stepping in clear alternating sets';

  const subject = isQuadruped ? 'creature' : 'character';
  const walkLocomotion = isQuadruped
    ? `walks in place along the isometric diagonal ${facing}: ${gait}.`
    : `walks in place ${facing}, like on a treadmill: ${gait}.`;

  return [
    `${STYLE.animation} The ${subject} from the image ${walkLocomotion}`,
    gear.length ? `Everything they carry stays in the same hand and on the same side of the body as in the image, held steady at the same angle. ${gearPlacement(gear, direction)}` : '',
    `The camera is completely still: no zoom, no pan. The ${subject} stays in the centre of the picture at the same size and never turns.`,
    `The background MUST stay one flat, even, solid pure magenta colour (#FF00FF) in every single frame the entire time, with no floor, shadow, scenery, darkening, fading to black, or lighting change. The character is keyed against magenta; never change or fade the background color. Only this one ${subject}, no one else. No text. Keep the painted look of the image.`,
  ].filter(Boolean).join(' ');
}

/**
 * The one figure in a picture painted on magenta, cut out and trimmed. Bits
 * of a neighbour at the picture's edge are dropped; a second whole figure
 * fails, in plain words, since a video would animate it too.
 */
export async function soleFigure(painted: Buffer): Promise<Buffer> {
  return (await soleFigureAt(painted)).png;
}

/** The same, with where the figure sat in the picture. */
async function soleFigureAt(painted: Buffer): Promise<{ png: Buffer; box: Box }> {
  const { png, key } = await removeKeyBackground(await sharp(painted).png().toBuffer(), undefined, { holes: true });
  const clean = await removeKeySpill(png, undefined, key);
  const count = await countFigures(clean, { dropEdgeBits: true });
  if (count !== 1) throw new Error(`The picture shows ${count} figures instead of one.`);
  const [figure] = await cutFigures(clean, { count: 1, dropEdgeBits: true });
  return { png: figure!.png, box: figure!.box };
}

/** The clip's first and last picture: the figure standing in the middle of a magenta frame. */
export async function startFrame(figure: Buffer): Promise<Buffer> {
  const sized = await sharp(figure).resize({ height: FIGURE_HEIGHT }).png().toBuffer();
  const { width = 0 } = await sharp(sized).metadata();
  return sharp({ create: { ...VIDEO_FRAME, channels: 3, background: KEY_COLOR.hex } })
    .composite([{ input: sized, left: Math.round((VIDEO_FRAME.width - width) / 2), top: VIDEO_FRAME.height - FIGURE_HEIGHT - FOOT_MARGIN }])
    .removeAlpha()
    .png()
    .toBuffer();
}

/** Every frame of an MP4 as a PNG, in order, using ffmpeg. */
export async function videoFrames(mp4: Buffer): Promise<Buffer[]> {
  const dir = await mkdtemp(join(tmpdir(), 'walk-'));
  try {
    await writeFile(join(dir, 'clip.mp4'), mp4);
    await promisify(execFile)('ffmpeg', ['-loglevel', 'error', '-i', join(dir, 'clip.mp4'), join(dir, 'f%04d.png')]).catch((err: NodeJS.ErrnoException) => {
      throw new Error(err.code === 'ENOENT' ? 'ffmpeg is not installed, so walks cannot be cut from video.' : `ffmpeg could not read the clip: ${err.message}`);
    });
    const names = (await readdir(dir)).filter((n) => n.endsWith('.png')).sort();
    return Promise.all(names.map((n) => readFile(join(dir, n))));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export interface Cycle {
  /** Frames one whole cycle takes in the clip. */
  period: number;
  /** The clip frame the cycle starts on. */
  start: number;
  /** The clip frames kept, evenly spaced through the cycle. */
  picks: number[];
}

export interface FindCycleOptions {
  /** Frames to skip at each end (still poses). Default scales proportionally (~12.5% of total, 24 for 192f). */
  skip?: number;
  /** Shortest cycle to test. Default scales proportionally (~6% of total, 12 for 192f). */
  shortest?: number;
  /** Longest cycle to test. Default scales proportionally (~25% of total, 48 for 192f). */
  longest?: number;
  /** Frame rate of the clip, if known. */
  fps?: number;
}

/**
 * Finds one walk cycle in a clip of `total` frames: the gap after which the
 * pictures come back the closest (`difference` between two frames), skipping
 * the still pose at both ends, then `count` frames spread evenly through it.
 * Adapts proportionally when clip frame count differs from 24–30fps 8s clips.
 */
export function findCycle(
  total: number,
  difference: (a: number, b: number) => number,
  count: number,
  options: FindCycleOptions = {},
): Cycle {
  let { skip, shortest, longest } = options;

  if (skip === undefined) {
    if (total >= 96 && total <= 250) {
      skip = 24;
    } else if (options.fps) {
      skip = Math.max(1, Math.round(options.fps));
    } else {
      skip = Math.max(1, Math.min(Math.floor(total / 6), Math.round((24 * total) / 192)));
    }
  }

  let lo = Math.min(skip, Math.floor(total / 4));
  let hi = total - lo;

  if (shortest === undefined) {
    if (total >= 96 && total <= 250) {
      shortest = 12;
    } else if (options.fps) {
      shortest = Math.max(3, Math.round(0.5 * options.fps));
    } else {
      shortest = Math.max(3, Math.round((12 * total) / 192));
    }
  }

  if (longest === undefined) {
    if (total >= 96 && total <= 250) {
      longest = 48;
    } else if (options.fps) {
      longest = Math.max(shortest + 2, Math.round(2.0 * options.fps));
    } else {
      longest = Math.max(shortest + 2, Math.round((48 * total) / 192));
    }
  }

  if (hi - lo - 1 < shortest) {
    lo = Math.max(0, Math.floor((total - shortest - 1) / 2));
    hi = total - lo;
    shortest = Math.min(shortest, Math.max(2, hi - lo - 1));
  }
  longest = Math.min(longest, Math.max(shortest, hi - lo - 1));

  let period = shortest, best = Infinity;
  for (let p = shortest; p <= Math.min(longest, hi - lo - 1); p++) {
    let sum = 0, n = 0;
    for (let i = lo; i + p < hi; i += 2) { sum += difference(i, i + p); n++; }
    if (n && sum / n < best) { best = sum / n; period = p; }
  }
  let start = lo, closest = Infinity;
  for (let i = lo; i + period < hi; i++) {
    const d = difference(i, i + period);
    if (d < closest) { closest = d; start = i; }
  }
  return { period, start, picks: Array.from({ length: count }, (_, k) => start + Math.round((k * period) / count)) };
}

/** Small grey pictures of the middle of each frame, where the walker is, for comparing frames cheaply. */
async function thumbs(frames: Buffer[]): Promise<Buffer[]> {
  return Promise.all(frames.map(async (f) => {
    const { width = 0, height = 0 } = await sharp(f).metadata();
    const ratio = width > 0 && height > 0 ? width / height : 16 / 9;
    const middle = ratio > 1.3
      ? { left: Math.round(width / 4), top: 0, width: Math.round(width / 2), height }
      : ratio > 0.8
        ? { left: Math.round(width * 0.15), top: 0, width: Math.round(width * 0.7), height }
        : { left: Math.round(width * 0.1), top: 0, width: Math.round(width * 0.8), height };
    return sharp(f).extract(middle).resize(64, 72, { fit: 'fill' }).greyscale().raw().toBuffer();
  }));
}

/**
 * One cycle of `count` walk frames cut out of a clip's frames: transparent,
 * trimmed figures, and the same figures `placed` where they stood in the
 * clip, all on one shared canvas. The camera is still, so a placed frame
 * keeps the feet where they really were; trimming each frame on its own and
 * lining frames up by their feet made the walker slide as the legs moved.
 */
export async function walkFromFrames(
  frames: Buffer[],
  count: number,
  options?: FindCycleOptions,
): Promise<{ figures: Buffer[]; placed: Buffer[]; cycle: Cycle }> {
  const small = await thumbs(frames);
  const difference = (a: number, b: number) => {
    let sum = 0;
    for (let k = 0; k < small[a]!.length; k++) sum += Math.abs(small[a]![k]! - small[b]![k]!);
    return sum / small[a]!.length;
  };
  const cycle = findCycle(frames.length, difference, count, options);
  const cut = await Promise.all(cycle.picks.map((i) => soleFigureAt(frames[i]!)));
  const all = cut.reduce((u, c) => ({ left: Math.min(u.left, c.box.left), top: Math.min(u.top, c.box.top), right: Math.max(u.right, c.box.right), bottom: Math.max(u.bottom, c.box.bottom) }), cut[0]!.box);
  // Each cut figure is exactly its box, so it goes back at the box's place.
  const placed = await Promise.all(cut.map((c) =>
    sharp({ create: { width: all.right - all.left + 1, height: all.bottom - all.top + 1, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: c.png, left: c.box.left - all.left, top: c.box.top - all.top }])
      .png()
      .toBuffer()));
  return { figures: cut.map((c) => c.png), placed, cycle };
}
