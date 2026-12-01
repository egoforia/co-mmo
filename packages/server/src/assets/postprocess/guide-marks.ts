import sharp from 'sharp';

// The footprint guide (footprint-guide.ts) is drawn in plain white lines and
// dots, and image models sometimes paint it back into the picture: a white
// diamond with corner dots on the ground under a stool or a barrel. Once the
// backdrop is cut away those marks hang off the subject as thin white strokes.
// They can be told from the subject itself: they are pure white, where the
// Style Bible keeps the subject to tinted lights (even white marble is a
// little grey); they are thin lines with a dot or two; they float on the
// backdrop rather than border the subject; they lie at its foot; and they
// reach across a good part of the frame. Small white blobs (cotton bolls,
// pearls), white wires and rims higher up, and thick white parts are kept.

/** What the clean-up found and did. */
export interface GuideClean {
  png: Buffer;
  /** Share of the subject's pixels that were guide marks and were cleared (0 to 1). */
  removed: number;
}

/** Pure white, like the guide's marks: the painted subject keeps to tinted lights, and even white marble is painted a little grey. */
function isMarkColour(r: number, g: number, b: number): boolean {
  const lo = Math.min(r, g, b);
  if (lo >= 250 && Math.max(r, g, b) - lo <= 10) return true;
  // White tinted pink by the magenta backdrop it was painted on, when the spill was not cleared.
  return r >= 245 && b >= 245 && g >= 160 && Math.abs(r - b) <= 10;
}

/** A mark's soft edge: grey and colourless, or pink where it blends into the magenta backdrop. */
function isMarkEdge(r: number, g: number, b: number): boolean {
  const lo = Math.min(r, g, b);
  if (lo >= 110 && Math.max(r, g, b) - lo <= 36) return true;
  return r >= 150 && b >= 150 && g <= Math.min(r, b) - 30;
}

/**
 * How thick the guide's marks are, in pixels, for a picture this size: its
 * lines are under 1.2% of the frame wide (12 px in a 1024 px painting) and its
 * corner dots under 5% across (50 px). Anything thicker is the subject's own.
 */
export function markSizes(width: number, height: number): { line: number; dot: number } {
  const side = Math.min(width, height);
  return { line: Math.max(3, Math.round(side * 0.012)), dot: Math.max(6, Math.round(side * 0.05)) };
}

/** A run of marks must be at least this share thin lines: dots alone on a subject are left alone. */
const LINE_SHARE = 0.6;
/** A run of marks must reach at least this share of the frame across: the guide's edges are long. */
const REACH_SHARE = 0.1;
/** Most of what borders a run of guide edges is empty: they float on the backdrop, where a pale edge of the subject borders the subject. */
const AIR_SHARE = 0.6;
/** A run of guide edges reaches this close to the picture's lowest point (share of its height): the guide lies on the ground. */
const GROUND_SHARE = 0.2;

/**
 * For every pixel, roughly how far it is (in pixels) from the nearest pixel
 * that is not a mark, by a two-pass chamfer distance.
 */
function distanceToOther(mark: Uint8Array, w: number, h: number): Float32Array {
  const far = w + h;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = mark[i] ? far : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]!);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mark[i]) continue;
      d[i] = Math.min(d[i]!, at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.4, at(x + 1, y - 1) + 1.4);
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!mark[i]) continue;
      d[i] = Math.min(d[i]!, at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.4, at(x - 1, y + 1) + 1.4);
    }
  }
  return d;
}

/**
 * Clears painted-in footprint guide marks from a cut-out picture (backdrop
 * already transparent). Leaves pictures without marks exactly as they were.
 */
export async function removeGuideMarks(cutOut: Buffer): Promise<GuideClean> {
  const { data, info } = await sharp(cutOut).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width, h = info.height;
  const n = w * h;
  const mark = new Uint8Array(n);
  let subject = 0;
  let top = h, bottom = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (data[o + 3]! === 0) continue;
    subject++;
    const y = Math.floor(i / w);
    top = Math.min(top, y), bottom = Math.max(bottom, y);
    if (isMarkColour(data[o]!, data[o + 1]!, data[o + 2]!)) mark[i] = 1;
  }
  const dist = distanceToOther(mark, w, h);
  const sizes = markSizes(w, h);
  const lineHalf = sizes.line / 2;
  const dotHalf = sizes.dot / 2;
  const seen = new Uint8Array(n);
  const runs: Run[] = [];
  const stack: number[] = [];
  for (let start = 0; start < n; start++) {
    if (!mark[start] || seen[start]) continue;
    // One run of touching mark pixels, measured.
    const run: Run = { pixels: [], thick: false, lines: 0, dots: 0, onEdge: false, air: 0, solid: 0, x0: w, x1: 0, y0: h, y1: 0 };
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop()!;
      run.pixels.push(i);
      if (dist[i]! > dotHalf) run.thick = true;
      if (dist[i]! <= lineHalf) run.lines++;
      else if (dist[i]! <= dotHalf) run.dots++;
      const x = i % w, y = (i - x) / w;
      run.x0 = Math.min(run.x0, x), run.x1 = Math.max(run.x1, x), run.y0 = Math.min(run.y0, y), run.y1 = Math.max(run.y1, y);
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) {
            run.onEdge = true;
            continue;
          }
          const j = ny * w + nx;
          if (data[j * 4 + 3]! === 0) {
            run.onEdge = true;
            run.air++;
          } else if (!mark[j]) {
            const o = j * 4;
            if (!isMarkEdge(data[o]!, data[o + 1]!, data[o + 2]!)) run.solid++;
          }
          else if (!seen[j]) {
            seen[j] = 1;
            stack.push(j);
          }
        }
      }
    }
    runs.push(run);
  }
  // The guide's long edges first; then its short dashed tile lines, which only count inside the patch those edges outline.
  const side = Math.min(w, h);
  // On the ground: a white wire or rim higher up the subject is not the guide.
  const ground = bottom - (bottom - top + 1) * GROUND_SHARE;
  const edges = runs.filter(
    (r) => r.onEdge && !r.thick && r.dots > 0 && r.air >= (r.air + r.solid) * AIR_SHARE && r.y1 >= ground && r.lines >= r.pixels.length * LINE_SHARE && Math.max(r.x1 - r.x0, r.y1 - r.y0) + 1 >= side * REACH_SHARE,
  );
  if (!edges.length) return { png: cutOut, removed: 0 };
  const patch = { x0: Math.min(...edges.map((r) => r.x0)), x1: Math.max(...edges.map((r) => r.x1)), y0: Math.min(...edges.map((r) => r.y0)), y1: Math.max(...edges.map((r) => r.y1)) };
  // Its back corner is often hidden behind the subject: the whole diamond is half as high as it is wide.
  patch.y0 = Math.min(patch.y0, patch.y1 - (patch.x1 - patch.x0) / 2);
  const inPatch = (r: Run) => r.x0 >= patch.x0 && r.x1 <= patch.x1 && r.y0 >= patch.y0 && r.y1 <= patch.y1;
  const dashes = runs.filter((r) => !edges.includes(r) && r.onEdge && r.lines === r.pixels.length && inPatch(r));
  // The marks' soft edges, greyer than the marks, go with them: a few pixels out from them, through colourless pixels only.
  let front: number[] = [];
  for (const r of [...edges, ...dashes]) for (const i of r.pixels) front.push(i);
  let cleared = 0;
  for (const i of front) data[i * 4 + 3] = 0;
  cleared += front.length;
  for (let step = 0; step < Math.ceil(lineHalf) && front.length; step++) {
    const next: number[] = [];
    for (const i of front) {
      const x = i % w, y = (i - x) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const o = (ny * w + nx) * 4;
        if (data[o + 3]! === 0 || !isMarkEdge(data[o]!, data[o + 1]!, data[o + 2]!)) continue;
        data[o + 3] = 0;
        next.push(ny * w + nx);
      }
    }
    cleared += next.length;
    front = next;
  }
  const png = await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
  return { png, removed: subject ? cleared / subject : 0 };
}

/** A run of touching mark-coloured pixels and what it looks like. */
interface Run {
  pixels: number[];
  /** Somewhere thicker than the guide's dots. */
  thick: boolean;
  /** How many of its pixels are as thin as the guide's lines. */
  lines: number;
  /** How many are in a spot thicker than a line but no bigger than the guide's corner dots: the guide always has them. */
  dots: number;
  /** Touches the transparent cut-out edge. */
  onEdge: boolean;
  /** Neighbouring pixels that are transparent, and that are the subject's own colours. */
  air: number;
  solid: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * Clears guide marks, keeping the frame the picture had with them: cropped
 * to the box around everything painted, marks included. The marks outline
 * the tiles the thing stands on, so that box is what sizes it to its
 * footprint; without them it would be scaled up to fill the tiles.
 */
export async function removeGuideMarksInFrame(cutOut: Buffer): Promise<GuideClean> {
  const clean = await removeGuideMarks(cutOut);
  const { data, info } = await sharp(cutOut).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, x1 = -1, y0 = info.height, y1 = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (data[(y * info.width + x) * 4 + 3]! === 0) continue;
      x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y);
    }
  }
  if (x1 < 0) return clean;
  const png = await sharp(clean.png).extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 }).png().toBuffer();
  return { png, removed: clean.removed };
}
