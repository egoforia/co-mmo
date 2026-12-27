import sharp from 'sharp';

// A painted ramp rarely rises the whole storey it is asked for: the image
// model stops about half way, so its high end met the cliff in the middle
// instead of the floor above. The picture is raised to the storey after it is
// painted: every column is slid up by what its slope lacks, and its side face
// stretched down to the ground it already stands on. Only pictures rising
// away from the camera are raised: their deck and side both show.

/** How far apart two floors stand on screen, in pixels (the iso camera's storey). */
const STOREY = 160;
/** Half a ground tile's width and height on screen, in pixels. */
const ACROSS = 80;
const DEEP = 40;
/** Nearer to a full storey than this, in pixels, a ramp is left as painted. */
const CLOSE = 12;
/** How finely the deck is followed from its far edge to its near one. */
const DECK_STEPS = 8;

/** The ramp's length when a picture is one to raise, else undefined. */
export function raisedLength(id: string): number | undefined {
  const m = /^ramp-.+-([123])-away$/.exec(id);
  return m ? Number(m[1]) : undefined;
}

/**
 * The painted deck's height over its foot (0) to head (`length`), read from
 * the far edge's outline: a kerb, a slope, and often a level top. Fitted
 * rather than followed, so posts and chips on the kerb leave no dents.
 */
function paintedSlope(top: Float64Array, height: number, length: number): { kerb: number; rise: number; levelAt: number } {
  let best = { kerb: 0, rise: STOREY, levelAt: length };
  let bestOff = Infinity;
  const heights = [...top.slice(0, ACROSS * length)].map((y, x) => height - DEEP - (x * DEEP) / ACROSS - y);
  for (let levelAt = length / 2; levelAt <= length + 1e-6; levelAt += 0.1) {
    // The best straight fit of kerb + rise * share, share stopping at 1 where the top turns level.
    const share = heights.map((_, x) => Math.min(1, x / ACROSS / levelAt));
    const n = share.length;
    const meanS = share.reduce((a, b) => a + b, 0) / n;
    const meanH = heights.reduce((a, b) => a + b, 0) / n;
    const rise = share.reduce((a, s, i) => a + (s - meanS) * (heights[i]! - meanH), 0) / share.reduce((a, s) => a + (s - meanS) ** 2, 0);
    const kerb = meanH - rise * meanS;
    const off = share.reduce((a, s, i) => a + (kerb + rise * s - heights[i]!) ** 2, 0);
    if (off < bestOff) {
      bestOff = off;
      best = { kerb, rise, levelAt };
    }
  }
  return best;
}

/**
 * Raises a ramp picture `length` tiles long, framed on its tiles
 * (`scaleToFootprint`), so its deck climbs evenly to the floor above. One
 * that already does comes back as it was.
 */
export async function raiseRamp(png: Buffer, length: number): Promise<Buffer> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width } = info;
  // Its foot stands on the bottom row: empty rows left under it would float it.
  let height = info.height;
  const empty = (y: number) => !data.subarray(y * width * 4, (y + 1) * width * 4).some((v, i) => i % 4 === 3 && v >= 128);
  while (height > 1 && empty(height - 1)) height--;
  const alphaAt = (x: number, y: number) => data[(y * width + x) * 4 + 3]!;
  const top = new Float64Array(width);
  for (let x = 0; x < width; x++) {
    let y = 0;
    while (y < height && alphaAt(x, y) < 128) y++;
    top[x] = y;
  }
  // Its head already stands a storey over its far corner: raised before, or painted right.
  if (height - Math.min(...top) >= DEEP + length * DEEP + STOREY - CLOSE) return png;
  const { kerb, rise, levelAt } = paintedSlope(top, height, length);
  const lacks = (v: number) => (STOREY * v) / length - rise * Math.min(1, v / levelAt);
  const taller = Math.ceil(STOREY - rise);
  const outHeight = height + taller;
  const out = Buffer.alloc(width * outHeight * 4);
  for (let x = 0; x < width; x++) {
    // The column crosses the deck from its far edge (or its head) to its near edge (or its foot).
    const at = (x + 0.5) / ACROSS;
    const farV = Math.min(length, at);
    const nearV = Math.max(0, at - 1);
    const stops: { from: number; to: number }[] = [];
    for (let i = 0; i <= DECK_STEPS; i++) {
      const v = farV + ((nearV - farV) * i) / DECK_STEPS;
      const ground = height - DEEP + (at - v) * DEEP - v * DEEP;
      const from = ground - kerb - rise * Math.min(1, v / levelAt);
      const to = from - lacks(v) + taller;
      const last = stops.at(-1);
      if (!last || (from > last.from + 0.01 && to > last.to + 0.01)) stops.push({ from, to });
    }
    const ground = height - nearV * DEEP;
    const edge = stops.at(-1)!;
    if (ground > edge.from + 1) stops.push({ from: ground, to: ground + taller });
    drawColumn(data, out, { x, width, height, outHeight }, stops);
  }
  return sharp(out, { raw: { width, height: outHeight, channels: 4 } }).png().toBuffer();
}

/** Redraws one column so each stop's `from` lands on its `to`; past the first and last stop it only moves. */
function drawColumn(data: Buffer, out: Buffer, at: { x: number; width: number; height: number; outHeight: number }, stops: { from: number; to: number }[]): void {
  let i = 0;
  for (let y = 0; y < at.outHeight; y++) {
    const middle = y + 0.5;
    while (i < stops.length - 2 && middle > stops[i + 1]!.to) i++;
    const a = stops[i]!;
    const b = stops[Math.min(i + 1, stops.length - 1)]!;
    const first = stops[0]!;
    const last = stops.at(-1)!;
    const source = middle <= first.to ? first.from + middle - first.to : middle >= last.to ? last.from + middle - last.to : a.from + ((middle - a.to) * (b.from - a.from)) / (b.to - a.to);
    const y0 = Math.floor(source - 0.5);
    const share = source - 0.5 - y0;
    const upper = y0 >= 0 && y0 < at.height ? (y0 * at.width + at.x) * 4 : -1;
    const lower = y0 + 1 >= 0 && y0 + 1 < at.height ? ((y0 + 1) * at.width + at.x) * 4 : -1;
    const upperAlpha = upper < 0 ? 0 : data[upper + 3]! * (1 - share);
    const lowerAlpha = lower < 0 ? 0 : data[lower + 3]! * share;
    const alpha = upperAlpha + lowerAlpha;
    if (alpha <= 0) continue;
    const to = (y * at.width + at.x) * 4;
    for (let c = 0; c < 3; c++) out[to + c] = Math.round(((upper < 0 ? 0 : data[upper + c]! * upperAlpha) + (lower < 0 ? 0 : data[lower + c]! * lowerAlpha)) / alpha);
    out[to + 3] = Math.round(alpha);
  }
}
