import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';

// The ramp pictures one tile long are made from the painted ones two long,
// so they cost no painting: the painted deck is pressed together along its
// slope, and its side wall with it, still a full storey high at the head.
// Only pictures rising away from the camera, whose deck and side both show.
// `npm run shorten-ramps` makes them again after a two-long one is repainted.

/** How far apart two floors stand on screen, and half a ground tile's width and height, in pixels. */
const [STOREY, ACROSS, DEEP] = [160, 80, 40];
/** Samples taken across each pixel, each way. */
const FINE = 3;

interface Point {
  x: number;
  y: number;
}

/** Where a point of the deck shows: `u` across it and `v` up it, in tiles, from the picture's bottom row. */
const deckAt = (u: number, v: number, length: number): Point => ({ x: (u + v) * ACROSS, y: -DEEP + (u - v) * DEEP - (STOREY * v) / length });

/** The point of a ramp picture `from` tiles long that belongs at a point of the same ramp `to` long. */
function pointBefore(p: Point, from: number, to: number): Point {
  const at = p.x / ACROSS;
  const far = Math.min(to, at);
  const near = Math.max(0, at - 1);
  const stretch = from / to;
  // How far up the deck this point is, were it on it.
  const v = (at * DEEP - DEEP - p.y) / (2 * DEEP + STOREY / to);
  if (v >= near || at <= 1) {
    // On the deck; past its edges (a kerb's thickness, the foot's front) it keeps its distance from them.
    const on = Math.min(far, Math.max(near, v));
    const before = deckAt(at - on, on * stretch, from);
    return { x: before.x, y: before.y + p.y - deckAt(at - on, on, to).y };
  }
  // On the side wall: as far down it, from the deck's edge to the ground.
  const edge = deckAt(1, near, to).y;
  const ground = -near * DEEP;
  const edgeBefore = deckAt(1, near * stretch, from).y;
  const groundBefore = -near * stretch * DEEP;
  const share = p.y <= ground ? (p.y - edge) / (ground - edge) : 1;
  return { x: (1 + near * stretch) * ACROSS, y: edgeBefore + (groundBefore - edgeBefore) * share + Math.max(0, p.y - ground) };
}

/** A ramp picture `from` tiles long, raised to the storey (ramp-raise.ts), pressed together to `to` tiles. */
export async function shortenRamp(png: Buffer, from: number, to: number): Promise<Buffer> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const width = (1 + to) * ACROSS;
  const height = info.height - Math.round((from - to) * DEEP);
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0, 0];
      for (let i = 0; i < FINE * FINE; i++) {
        const before = pointBefore({ x: x + ((i % FINE) + 0.5) / FINE, y: y + (Math.floor(i / FINE) + 0.5) / FINE - height }, from, to);
        const [sx, sy] = [Math.floor(before.x), Math.floor(before.y + info.height)];
        if (sx < 0 || sy < 0 || sx >= info.width || sy >= info.height) continue;
        const s = (sy * info.width + sx) * 4;
        const alpha = data[s + 3]!;
        for (let c = 0; c < 3; c++) sum[c]! += data[s + c]! * alpha;
        sum[3]! += alpha;
      }
      if (!sum[3]) continue;
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = Math.round(sum[c]! / sum[3]);
      out[o + 3] = Math.round(sum[3] / (FINE * FINE));
    }
  }
  return sharp(out, { raw: { width, height, channels: 4 } }).png().toBuffer();
}

/** Makes the one-long picture of each look in the shipped pictures (`dir`, the client's public folder) from its two-long one, and lists it in the manifest. */
export async function shortenShippedRamps(dir: string, looks: readonly string[]): Promise<string[]> {
  const listed = resolve(dir, 'art/manifest.json');
  const text = await readFile(listed, 'utf8');
  const manifest = JSON.parse(text) as Record<string, { file: string; width?: number; height?: number }>;
  const made: string[] = [];
  for (const look of looks) {
    const painted = manifest[`ramp-${look}-2-away`];
    if (!painted) continue;
    const id = `ramp-${look}-1-away`;
    const png = await shortenRamp(await readFile(resolve(dir, painted.file)), 2, 1);
    const { width = 0, height = 0 } = await sharp(png).metadata();
    await writeFile(resolve(dir, `art/${id}.png`), png);
    manifest[id] = { ...painted, file: `art/${id}.png`, width, height };
    made.push(id);
  }
  await writeFile(listed, `${JSON.stringify(manifest, null, 2)}${text.endsWith('\n') ? '\n' : ''}`);
  return made;
}
