// Prepares the old bell tower's painted picture for its kit shape
// (building-kit/bell-tower.ts), for free: the painting with its magenta
// background filled from the tower's edges, and layers for what stood behind
// or in front of something else in it. Nothing is drawn: every colour is the
// painting's own. Run it again only if the painting or the shape's camera changes.
//
//   npx tsx src/tools/bell-tower-pictures.ts
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const { data, info } = await sharp(resolve(root, 'assets/anchors/raw/sanctum-bell-tower.png')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: W, height: H } = info;

/** Fills the pixels not kept from their nearest kept neighbour, ring by ring. */
function filled(px: Uint8Array, keep: (x: number, y: number) => boolean): Uint8Array {
  const out = Uint8Array.from(px);
  const known = new Uint8Array(W * H);
  let edge: number[] = [];
  for (let i = 0; i < W * H; i++) if (keep(i % W, Math.floor(i / W))) edge.push(i), (known[i] = 1);
  while (edge.length) {
    const next: number[] = [];
    for (const i of edge) {
      const x = i % W;
      for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= W * H || known[j]) continue;
        known[j] = 1;
        out.set(out.subarray(i * 3, i * 3 + 3), j * 3);
        next.push(j);
      }
    }
    edge = next;
  }
  return out;
}

const at = (x: number, y: number) => (y * W + x) * 3;
const pink = (x: number, y: number) => data[at(x, y)]! - data[at(x, y) + 1]! > 30 && data[at(x, y) + 2]! - data[at(x, y) + 1]! > 30;
/** Kept two pixels in from the background, clear of its fringe and of the dark outline round the whole tower. */
const solid = (x: number, y: number) => {
  for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H || pink(x + dx, y + dy)) return false;
  return true;
};
const save = (name: string, px: Uint8Array) => sharp(Buffer.from(px), { raw: { width: W, height: H, channels: 3 } }).png({ compressionLevel: 9 }).toFile(resolve(root, 'assets/kit-sheets/old-bell-tower', `${name}.png`));

await save('picture', filled(data, solid));

// The bell: its left half is whole in the painting; its right, behind the broken pier, is the left one mirrored.
const bell = (x: number, y: number) => {
  const m = x > 511 ? 1022 - x : x;
  const c = at(m, y);
  return y > 262 && y < 398 && m > 445 && data[c + 1]! > data[c]! + 12 && data[c + 1]! > data[c + 2]! + 4;
};
const halves = Uint8Array.from(data);
for (let y = 0; y < H; y++) for (let x = 512; x < 1023; x++) halves.set(data.subarray(at(1022 - x, y), at(1022 - x, y) + 3), at(x, y));
await save('picture-bell', filled(halves, bell));

/** The same picture all in the one colour painted at (x, y), or a colour for each half. */
const flat = (px: Uint8Array, from: [number, number], where: (x: number, y: number) => boolean) => {
  const rgb = data.subarray(at(...from), at(...from) + 3);
  for (let i = 0; i < W * H; i++) if (where(i % W, Math.floor(i / W))) px.set(rgb, i * 3);
  return px;
};

// The belfry's inside: its walls as painted above the ledge, and their own bare colours below it, where the bell and the near walls stood in front.
const above = (x: number, y: number) => y < 139 + Math.abs(x - 512) * 0.577;
const clear = (x: number, y: number) => above(x, y) && solid(x, y) && y > 80 && x > 428 && x < 640 && !(y > 150 && (x > 560 || x < 446));
const inside = filled(data, clear);
flat(inside, [505, 200], (x, y) => x < 512 && !above(x, y));
flat(inside, [545, 170], (x, y) => x >= 512 && !above(x, y));
await save('picture-inside', inside);
// The wood of the bell's beam.
await save('picture-beam', flat(Uint8Array.from(data), [535, 252], () => true));
