import sharp from 'sharp';
import { PATCH_SIZE } from './ground-patches.ts';

// Ground patches painted from the ground itself (docs/ground-and-water.md,
// Ground patches): the land's ground picture, laid a few tiles across, is sent
// to the image model to paint again with three worn places; each patch is that
// painting's pixels where it changed, see-through where it did not, so its
// texture, scale and colours are the ground's own. The see-through edge comes
// from how much each painted pixel changed, as a key colour is cleared: no
// shape is drawn by code.

/** The side, in pixels, of the picture sent to be edited. */
const SIDE = 1024;

/** How many tiles the edited picture covers across: a ground painted over several tiles keeps its own, a one-tile ground is laid three by three. */
export function tilesAcross(span = 1): number {
  return span >= 3 ? span : 3;
}

/** The ground picture laid `tilesAcross` tiles each way into one SIDE-pixel square, ready to edit. */
export async function editSource(ground: Buffer, span = 1): Promise<Buffer> {
  const across = tilesAcross(span) / span;
  const cell = Math.round(SIDE / across);
  const one = await sharp(ground).resize(cell, cell, { kernel: 'lanczos3' }).png().toBuffer();
  const tiles = [];
  for (let y = 0; y < across; y++) for (let x = 0; x < across; x++) tiles.push({ input: one, left: x * cell, top: y * cell });
  return sharp({ create: { width: cell * across, height: cell * across, channels: 3, background: '#000' } }).composite(tiles).resize(SIDE, SIDE).png().toBuffer();
}

/** About two thirds of a tile, in words, by how many tiles the picture covers across. */
const SIZE_WORDS: Record<number, string> = { 3: 'a quarter', 4: 'a sixth', 5: 'an eighth', 6: 'a tenth' };

/** The words that ask for three worn places in the ground picture sent along, each about two thirds of a tile across. */
export function patchEditPrompt(change: string, span = 1): string {
  const size = SIZE_WORDS[tilesAcross(span)] ?? 'a quarter';
  return [
    'Edit the ground texture in the picture sent along, a flat surface seen straight from above in a dark-fantasy game.',
    'Keep the whole picture exactly as it is, the same structure, shapes, colours, darkness, scale and style, everywhere except in three small places.',
    `In three places well apart from each other and from the edges, each about ${size} of the picture across, paint ${change}.`,
    'Each place has a ragged uneven outline that fades softly into the untouched ground, with no rim, ring, outline or border; the ground\'s own structure carries on through it at the same scale, only a shade or two different.',
    'Nothing lying on it: no objects, stones, leaves, bones or plants, no new colours, no light, glow or shadow.',
  ].join('\n');
}

/** The patches in `after` (the edited `before`): where it changed, each cut out see-through around it at PATCH_SIZE pixels a tile. */
export async function patchesFromEdit(before: Buffer, after: Buffer, span = 1): Promise<Buffer[]> {
  const px = SIDE / tilesAcross(span);
  // Small differences everywhere (the model never repaints pixel for pixel) are smoothed away; what is left is what it changed.
  const soft = (png: Buffer) => sharp(png).resize(SIDE, SIDE).removeAlpha().blur(Math.max(1, px / 24)).raw().toBuffer();
  const [a, b] = await Promise.all([soft(before), soft(after)]);
  const diff = new Float32Array(SIDE * SIDE);
  for (let i = 0; i < diff.length; i++) diff[i] = Math.hypot(a[i * 3]! - b[i * 3]!, a[i * 3 + 1]! - b[i * 3 + 1]!, a[i * 3 + 2]! - b[i * 3 + 2]!);
  const sorted = Float32Array.from(diff).sort();
  const calm = sorted[Math.floor(sorted.length * 0.5)]!;
  const loud = Math.max(calm + 6, sorted[Math.floor(sorted.length * 0.99)]!);
  // How changed each pixel is, from nothing at the picture's usual drift to all at its most changed places.
  const alpha = new Uint8Array(SIDE * SIDE);
  for (let i = 0; i < diff.length; i++) {
    const t = Math.min(1, Math.max(0, (diff[i]! - (calm + (loud - calm) * 0.25)) / ((loud - calm) * 0.5)));
    alpha[i] = Math.round(t * t * (3 - 2 * t) * 255);
  }
  const pixels = await sharp(after).resize(SIDE, SIDE).removeAlpha().raw().toBuffer();
  const out: Buffer[] = [];
  for (const box of changedPlaces(alpha, px)) {
    const rgba = Buffer.alloc(box.w * box.h * 4);
    for (let y = 0; y < box.h; y++) {
      for (let x = 0; x < box.w; x++) {
        const s = (box.y + y) * SIDE + box.x + x;
        const d = (y * box.w + x) * 4;
        rgba[d] = pixels[s * 3]!;
        rgba[d + 1] = pixels[s * 3 + 1]!;
        rgba[d + 2] = pixels[s * 3 + 2]!;
        rgba[d + 3] = alpha[s]!;
      }
    }
    // A tile of the game is PATCH_SIZE pixels, so the patch keeps the ground's scale.
    const scale = PATCH_SIZE / px;
    out.push(await sharp(rgba, { raw: { width: box.w, height: box.h, channels: 4 } })
      .resize(Math.max(1, Math.round(box.w * scale)), Math.max(1, Math.round(box.h * scale)), { kernel: 'lanczos3' })
      .png()
      .toBuffer());
  }
  return out;
}

interface Box { x: number; y: number; w: number; h: number }

/** The boxes round each changed place at least a third of a tile across and away from the picture's edges, largest first, at most four. */
export function changedPlaces(alpha: Uint8Array, px: number): Box[] {
  const step = 8;
  const n = SIDE / step;
  const on = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) on[y * n + x] = alpha[(y * step + step / 2) * SIDE + x * step + step / 2]! > 64 ? 1 : 0;
  const seen = new Uint8Array(n * n);
  const boxes: (Box & { area: number })[] = [];
  for (let start = 0; start < on.length; start++) {
    if (!on[start] || seen[start]) continue;
    let [x0, y0, x1, y1, area] = [n, n, 0, 0, 0];
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const c = stack.pop()!;
      const [cx, cy] = [c % n, Math.floor(c / n)];
      [x0, y0, x1, y1, area] = [Math.min(x0, cx), Math.min(y0, cy), Math.max(x1, cx), Math.max(y1, cy), area + 1];
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const [nx, ny] = [cx + dx!, cy + dy!];
        const k = ny * n + nx;
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || seen[k] || !on[k]) continue;
        seen[k] = 1;
        stack.push(k);
      }
    }
    const pad = Math.ceil(px / 6 / step);
    const box = { x: Math.max(0, x0 - pad) * step, y: Math.max(0, y0 - pad) * step, w: 0, h: 0, area: area * step * step };
    box.w = Math.min(SIDE, (x1 + 1 + pad) * step) - box.x;
    box.h = Math.min(SIDE, (y1 + 1 + pad) * step) - box.y;
    const touchesEdge = x0 === 0 || y0 === 0 || x1 === n - 1 || y1 === n - 1;
    if (!touchesEdge && Math.max(box.w, box.h) >= px / 3 && Math.max(box.w, box.h) <= px * 2.5) boxes.push(box);
  }
  return boxes.sort((p, q) => q.area - p.area).slice(0, 4).map(({ x, y, w, h }) => ({ x, y, w, h }));
}
