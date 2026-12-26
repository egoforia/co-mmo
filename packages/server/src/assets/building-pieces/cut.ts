import { createHash } from 'node:crypto';
import { buildingKit } from '@co-mmo/shared';
import { KitCanvas, type Render } from '../building-kit/raster.ts';

type Face = buildingKit.Face;
const { RIGHT, UP, VIEW, dot } = buildingKit;

// Cutting one drawn view of a kit house into pieces. Every pixel belongs to
// the cell of a grid over kit space that its surface point falls in: one
// bay across, one bay deep and one storey high. A wall stands on a grid line,
// so its outside face and its inside face fall in different cells, and a
// cutaway's room and the outside it is cut from share no piece. Cells
// partition the picture: nothing is drawn twice and nothing is left out, so
// pieces laid side by side make the very same picture.

/**
 * A kit canvas whose corner lands on a whole pixel of the final pictures, so
 * that the same cell in two houses falls on the same pixel grid and is cut
 * into the same piece.
 */
export class PieceCanvas extends KitCanvas {
  constructor(faces: Face[], u: number, ss: number, pad?: number) {
    super(faces, u, ss, pad);
    const [x, y] = this.origin;
    (this as unknown as { origin: [number, number] }).origin = [Math.round(x / ss) * ss, Math.round(y / ss) * ss];
  }
}

/** A picture cut out at the final size: its maps (straight RGBA) and where it stands in the frame. */
export interface PieceMaps {
  x: number;
  y: number;
  w: number;
  h: number;
  colour: Uint8Array;
  normal: Uint8Array;
  glow: Uint8Array;
}

/** One cell of a view, cut out, and what it is made of. */
export interface CutPiece extends PieceMaps {
  /** Same for two cells that show the same surfaces the same way: they are one piece. */
  sig: string;
}

/** A small number for each texture name, the same for every house cut in this run, so signatures compare. */
const TEX_IDS = new Map<string, number>();

const byte = (v: number) => Math.round(Math.min(Math.max(v, 0), 1) * 255);

/** Cuts a view into the pieces of its cells. `storeyH` is the kit's storey height, the grid's step up. */
export function cutView(r: Render, storeyH: number): CutPiece[] {
  const { w: W, h: H, ss } = r.cv;
  const cells = new Map<string, number[]>();
  for (let i = 0; i < W * H; i++) {
    if (r.fid[i]! < 0) continue;
    const cell = `${Math.floor(r.pos[i * 3]! + 1e-6)},${Math.floor(r.pos[i * 3 + 1]! + 1e-6)},${Math.floor(r.pos[i * 3 + 2]! / storeyH + 1e-6)}`;
    let list = cells.get(cell);
    if (!list) cells.set(cell, (list = []));
    list.push(i);
  }
  const glass = glassOf(r);
  const pieces: CutPiece[] = [];
  for (const [cell, list] of cells) {
    const [a, b, layer] = cell.split(',').map(Number) as [number, number, number];
    const anchor = r.cv.px([a, b, layer * storeyH]);
    pieces.push(cutCell(r, list, anchor, { W, ss, glass }));
  }
  return pieces;
}

/** Everything drawn, cut out as one piece. */
export function cutPiece(r: Render): PieceMaps {
  const list: number[] = [];
  for (let i = 0; i < r.fid.length; i++) if (r.fid[i]! >= 0) list.push(i);
  return cutCell(r, list, [0, 0], { W: r.cv.w, ss: r.cv.ss, glass: glassOf(r) });
}

/** The faces that are window glass, which shines by itself at night. */
const glassOf = (r: Render) => new Set(r.faces.flatMap((f, i) => (f.tex === 'window' || f.tex.startsWith('window@') ? [i] : [])));

interface CellContext {
  W: number;
  ss: number;
  glass: Set<number>;
}

/** One cell's pixels at the final size, and its signature: what each fine pixel shows, relative to the cell's corner. */
function cutCell(r: Render, list: number[], anchor: [number, number], c: CellContext): CutPiece {
  const { W, ss } = c;
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const i of list) {
    const [x, y] = [i % W, Math.floor(i / W)];
    [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  }
  // Whole final pixels: a piece starts and ends on the coarse grid.
  [x0, y0] = [Math.floor(x0 / ss) * ss, Math.floor(y0 / ss) * ss];
  [x1, y1] = [Math.ceil((x1 + 1) / ss) * ss, Math.ceil((y1 + 1) / ss) * ss];
  const [fw, fh] = [x1 - x0, y1 - y0];
  const what = new Uint8Array(fw * fh * 5);
  const n = (fw / ss) * (fh / ss);
  const sums = { col: new Float32Array(n * 3), nrm: new Float32Array(n * 3), glow: new Float32Array(n * 3), cover: new Float32Array(n), glass: new Float32Array(n) };
  for (const i of list) {
    const [x, y] = [(i % W) - x0, Math.floor(i / W) - y0];
    const face = r.faces[r.fid[i]!]!;
    let tex = TEX_IDS.get(face.tex);
    if (tex === undefined) TEX_IDS.set(face.tex, (tex = TEX_IDS.size + 1));
    const p: [number, number, number] = [r.nrm[i * 3]!, r.nrm[i * 3 + 1]!, r.nrm[i * 3 + 2]!];
    const facing = [dot(p, RIGHT) * 0.5 + 0.5, dot(p, UP) * 0.5 + 0.5, dot(p, VIEW) * 0.5 + 0.5];
    const isGlass = c.glass.has(r.fid[i]!);
    const o = (y * fw + x) * 5;
    what.set([tex, isGlass ? 1 : 0, ...facing.map((v) => Math.round(v * 64))], o);
    const k = Math.floor(y / ss) * (fw / ss) + Math.floor(x / ss);
    sums.cover[k]! += 1;
    for (let ch = 0; ch < 3; ch++) {
      sums.col[k * 3 + ch]! += r.col[i * 3 + ch]!;
      sums.nrm[k * 3 + ch]! += facing[ch]!;
      if (isGlass) sums.glow[k * 3 + ch]! += r.col[i * 3 + ch]!;
    }
    if (isGlass) sums.glass[k]! += 1;
  }
  const full = ss * ss;
  const maps = { colour: new Uint8Array(n * 4), normal: new Uint8Array(n * 4), glow: new Uint8Array(n * 4) };
  for (let k = 0; k < n; k++) {
    const cov = sums.cover[k]!;
    if (!cov) continue;
    for (let ch = 0; ch < 3; ch++) {
      maps.colour[k * 4 + ch] = byte(sums.col[k * 3 + ch]! / cov);
      maps.normal[k * 4 + ch] = byte(sums.nrm[k * 3 + ch]! / cov);
      if (sums.glass[k]) maps.glow[k * 4 + ch] = byte(sums.glow[k * 3 + ch]! / sums.glass[k]!);
    }
    maps.colour[k * 4 + 3] = maps.normal[k * 4 + 3] = byte(cov / full);
    maps.glow[k * 4 + 3] = byte(sums.glass[k]! / full);
  }
  // Where the piece sits from the cell's corner: two cells with the same surfaces in the same places are one piece.
  const at = `${x0 - Math.round(anchor[0])},${y0 - Math.round(anchor[1])},${fw},${fh},${(anchor[1] - Math.round(anchor[1])).toFixed(3)}`;
  const sig = createHash('sha1').update(at).update(what).digest('hex');
  return { sig, x: x0 / ss, y: y0 / ss, w: fw / ss, h: fh / ss, ...maps };
}
