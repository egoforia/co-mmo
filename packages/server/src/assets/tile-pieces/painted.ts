import { buildingKit, type buildingPieces } from '@co-mmo/shared';
import { render, type Texture } from '../building-kit/raster.ts';
import { composeView, type Sheet } from '../building-pieces/compose.ts';
import { PieceCanvas } from '../building-pieces/cut.ts';

type Face = buildingKit.Face;
type LookPieces = buildingPieces.LookPieces;
const { dot, length, sub } = buildingKit;

// The painted look of a kit house, read back as textures. A look's houses are
// painted over the kit's own drawing, line for line, so every painted pixel
// is known to lie at one spot of one texture on one side of the house. Put
// back on its texture, the paint a look already has covers the pieces of
// buildings drawn tile by tile too, with nothing new to paint.

/** Texture cells per bay a painting is read at: about the pixels it was painted with. */
const PER_BAY = 100;

/** What reading a look needs: its pieces with the painted and the kit's own colours, and how its houses are built. */
export interface PaintedLook {
  pieces: LookPieces;
  painted: Sheet;
  /** The kit's colours before painting: a pixel that never changed was never painted. */
  kit: Sheet;
  houses: buildingKit.KitHouse[];
  textures: Record<string, Texture>;
  tiles: buildingKit.TileSizes;
}

/** Which way a face looks, as far as paint cares: a wall, or anything open to the sky. */
const facingOf = (n: buildingKit.Vec3): 'wall' | 'up' => (n[2] > 0.5 ? 'up' : 'wall');

/** The two walls the camera sees; a painter lights each a little differently. */
type Side = 'south' | 'east';
const sideOf = (n: buildingKit.Vec3): Side => (Math.abs(n[0]) > Math.abs(n[1]) ? 'south' : 'east');

/** The name a face's painted texture goes by. */
export const paintedName = (tex: string, n: buildingKit.Vec3): string => `${tex}@${facingOf(n) === 'up' ? 'up' : sideOf(n)}`;

/** One repeat of a texture as painted in one place. */
interface Patch {
  w: number;
  h: number;
  sum: Float32Array;
  hits: Float32Array;
}

/** How to choose among a texture's painted places: bare ones by calm, a room's walls by what is common, the rest by the kit's lines too. */
const KIND: Record<string, 'calm' | 'picture'> = { plaster: 'calm', timber: 'calm', inside: 'picture' };

/** A place showing this share of its texture is finished in its own paint: others may be painted in another shade. */
const ENOUGH = 0.7;

/** Every painted place of every texture, and how bright each wall was painted all told. */
interface Read {
  patches: Map<string, Map<string, Patch>>;
  light: Record<Side, { sum: number; n: number }>;
}

/**
 * The textures a look was painted in, by name (paintedName); a texture that
 * was painted nowhere is missing. Of its many painted places, each keeps the
 * most typical whole one, so its lines stay as crisp as the paint. Both walls
 * share it, each as bright as that wall was painted.
 */
export function paintedTextures(look: PaintedLook): Record<string, Texture> {
  const read: Read = { patches: new Map(), light: { south: { sum: 0, n: 0 }, east: { sum: 0, n: 0 } } };
  for (const house of look.houses) {
    const layout = look.pieces.houses[house.key];
    if (!layout) continue;
    const outside = new buildingKit.KitBuilding(house.spec, { cut: null, tiles: look.tiles });
    const cv = new PieceCanvas(outside.faces, look.pieces.u, 1);
    for (const view of Object.keys(layout.views)) {
      const cut = view === 'outside' ? null : Number(view.slice('storey-'.length)) - 1;
      const faces = cut === null ? outside.faces : new buildingKit.KitBuilding(house.spec, { cut, tiles: look.tiles }).faces;
      const paint = composeView(look.pieces, layout, view, look.painted);
      const before = composeView(look.pieces, layout, view, look.kit);
      readView(render(faces, look.textures, cv), faces, paint, before, layout.frame, `${house.key}/${view}`, read);
    }
  }
  const { south, east } = read.light;
  const both = (south.sum + east.sum) / Math.max(south.n + east.n, 1);
  const out: Record<string, Texture> = {};
  for (const [name, places] of read.patches) {
    const [tex, facing] = name.split('@') as [string, string];
    const best = typical([...places.values()], look.textures[tex]!, KIND[tex] ?? 'lined');
    if (!best) continue;
    if (facing === 'any') out[`${tex}@up`] = out[`${tex}@south`] = out[`${tex}@east`] = best;
    else if (facing === 'up') out[name] = best;
    else for (const [side, l] of [['south', south], ['east', east]] as const) out[`${tex}@${side}`] = { ...best, rgb: best.rgb.map((v) => Math.min(1, (v * l.sum) / Math.max(l.n, 1) / both)) };
  }
  return out;
}

/** How much a pixel leans to magenta, the ground pictures are painted on. */
const magenta = (px: Uint8Array, at: number) => Math.min(px[at]!, px[at + 2]!) - px[at + 1]!;
/** The tops of beams and parapets along a house's outline are thin, and some kept a fringe of that ground: more of it than the kit's own colour has is not their paint. */
const FRINGED = new Set(['timber', 'stone']);
const FRINGE = 12;

/** Puts every painted pixel of one view on its texture. */
function readView(r: ReturnType<typeof render>, faces: Face[], paint: Uint8Array, before: Uint8Array, frame: buildingPieces.PieceFrame, where: string, { patches, light }: Read): void {
  const { w: W, h: H } = r.cv;
  for (let i = 0; i < W * H; i++) {
    const id = r.fid[i]!;
    if (id < 0) continue;
    const [x, y] = [i % W, Math.floor(i / W)];
    if (x >= frame.width || y >= frame.height) continue;
    const at = (y * frame.width + x) * 4;
    if (paint[at + 3]! < 250 || (paint[at] === before[at] && paint[at + 1] === before[at + 1] && paint[at + 2] === before[at + 2])) continue;
    const f = faces[id]!;
    if (FRINGED.has(f.tex) && f.n[2] > 0.5 && magenta(paint, at) - magenta(before, at) > FRINGE) continue;
    const p: buildingKit.Vec3 = [r.pos[i * 3]!, r.pos[i * 3 + 1]!, r.pos[i * 3 + 2]!];
    const [s, t] = [dot(p, f.es), dot(p, f.et)];
    const m = f.mapping;
    if (m.kind === 'picture') continue; // a place in a picture of one building, not a texture tiles share
    const [u, v, w, h, place] = m.kind === 'fit'
      ? [(s - dot(m.bl, f.es)) / (dot(m.br, f.es) - dot(m.bl, f.es)), (t - dot(m.bl, f.et)) / (dot(m.tl, f.et) - dot(m.bl, f.et)), length(sub(m.br, m.bl)), length(sub(m.tl, m.bl)), `${id}`]
      : [s / m.s - Math.floor(s / m.s), t / m.t - Math.floor(t / m.t), m.s, m.t, `${f.n.map((c) => c.toFixed(1)).join()}:${dot(p, f.n).toFixed(1)}:${Math.floor(s / m.s)}:${Math.floor(t / m.t)}`];
    if (!(u >= 0 && u < 1 && v >= 0 && v < 1)) continue;
    // A roof is one covering, however it slopes.
    const name = `${f.tex}@${f.tex === 'roof' ? 'any' : facingOf(f.n)}`;
    if (f.n[2] < 0.5) {
      const l = light[sideOf(f.n)];
      l.sum += paint[at]! + paint[at + 1]! + paint[at + 2]!;
      l.n++;
    }
    let places = patches.get(name);
    if (!places) patches.set(name, (places = new Map()));
    const key = `${where}/${place}`;
    let patch = places.get(key);
    if (!patch) {
      const [pw, ph] = [Math.max(2, Math.round(w * PER_BAY)), Math.max(2, Math.round(h * PER_BAY))];
      places.set(key, (patch = { w: pw, h: ph, sum: new Float32Array(pw * ph * 3), hits: new Float32Array(pw * ph) }));
    }
    const k = Math.floor((1 - v) * patch.h - 1e-6) * patch.w + Math.floor(u * patch.w);
    patch.hits[k]!++;
    for (let c = 0; c < 3; c++) patch.sum[k * 3 + c]! += paint[at + c]! / 255;
  }
}

/**
 * Of many painted places of one texture, the one nearest their common
 * colours; a `lined` texture also the kit's own lines, and a `calm` one, which
 * repeats all over, the plainest. When it shows little of the texture
 * the others fill in; what is still missing (a wall's foot, hidden by the
 * footing) takes its own paint from where the kit's texture has the same colour.
 */
function typical(places: Patch[], kitTexture: Texture, kind: 'calm' | 'lined' | 'picture'): Texture | undefined {
  const [calm, lined] = [kind === 'calm', kind === 'lined'];
  const { w, h } = places[0]!;
  const n = w * h;
  const colour = (p: Patch, k: number, c: number) => p.sum[k * 3 + c]! / p.hits[k]!;
  const mean = new Float32Array(n * 3);
  const weight = new Float32Array(n);
  for (const p of places) {
    for (let k = 0; k < n; k++) {
      if (!p.hits[k]) continue;
      weight[k]!++;
      for (let c = 0; c < 3; c++) mean[k * 3 + c]! += colour(p, k, c);
    }
  }
  for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) mean[k * 3 + c]! /= Math.max(weight[k]!, 1);
  if (weight.filter((v) => v > 0).length < n * 0.3) return undefined;
  const kitLight = (k: number) => [0, 1, 2].reduce((sum, c) => sum + kitCell(kitTexture, k, w, h, c), 0);
  const score = (p: Patch) => {
    let seen = 0;
    let off = 0;
    const own = [0, 0, 0];
    for (let k = 0; k < n; k++) if (p.hits[k]) { seen++; for (let c = 0; c < 3; c++) { own[c]! += colour(p, k, c); off += Math.abs(colour(p, k, c) - mean[k * 3 + c]!); } }
    let rough = 0;
    if (calm) for (let k = 0; k < n; k++) if (p.hits[k]) for (let c = 0; c < 3; c++) rough += Math.abs(colour(p, k, c) - own[c]! / seen);
    const unlike = !lined ? 0 : 1 - alike((k) => (p.hits[k] ? colour(p, k, 0) + colour(p, k, 1) + colour(p, k, 2) : undefined), (k) => kitLight(k), n);
    // Seeing more of the texture counts for more than a little difference in shade.
    return (off + 2 * rough) / seen / 3 + (1 - seen / n) * 0.3 + unlike * 0.1;
  };
  const best = places.reduce((a, b) => (score(b) < score(a) ? b : a));
  const rgb = new Float32Array(n * 3);
  const known = new Uint8Array(n);
  const put = (k: number, from: (c: number) => number) => { known[k] = 1; for (let c = 0; c < 3; c++) rgb[k * 3 + c] = from(c); };
  for (let k = 0; k < n; k++) if (best.hits[k]) put(k, (c) => colour(best, k, c));
  // Hairline gaps close from the paint beside them before other paintings are asked.
  spread(rgb, known, w, h, 2);
  if (known.filter(Boolean).length < n * ENOUGH) for (let k = 0; k < n; k++) if (!known[k] && weight[k]) put(k, (c) => mean[k * 3 + c]!);
  likeKit(rgb, known, w, h, kitTexture);
  return { w, h, rgb };
}

/** How closely two pictures' light and dark go together, -1 to 1, over the cells the first one shows. */
function alike(a: (k: number) => number | undefined, b: (k: number) => number, n: number): number {
  let [m, sa, sb, saa, sbb, sab] = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < n; k++) {
    const [x, y] = [a(k), b(k)];
    if (x === undefined) continue;
    m++; sa += x; sb += y; saa += x * x; sbb += y * y; sab += x * y;
  }
  const spreadOf = Math.sqrt(Math.max(m * saa - sa * sa, 0) * Math.max(m * sbb - sb * sb, 0));
  return spreadOf > 1e-9 ? (m * sab - sa * sb) / spreadOf : 0;
}

/** The kit's own colour at cell k of a w × h reading of its texture. */
const kitCell = (texture: Texture, k: number, w: number, h: number, c: number) =>
  texture.rgb[(Math.floor(((Math.floor(k / w) + 0.5) / h) * texture.h) * texture.w + Math.floor((((k % w) + 0.5) / w) * texture.w)) * 3 + c]!;

/** Fills cells next to painted ones from them, so many rings deep. */
function spread(rgb: Float32Array, known: Uint8Array, w: number, h: number, rings: number): void {
  for (let ring = 0; ring < rings; ring++) {
    const was = known.slice();
    for (let k = 0; k < w * h; k++) {
      if (was[k]) continue;
      const [x, y] = [k % w, Math.floor(k / w)];
      const near = ([[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]] as const).filter(([a, b]) => a >= 0 && b >= 0 && a < w && b < h && was[b * w + a]).map(([a, b]) => b * w + a);
      if (!near.length) continue;
      known[k] = 1;
      for (let c = 0; c < 3; c++) rgb[k * 3 + c] = near.reduce((s, q) => s + rgb[q * 3 + c]!, 0) / near.length;
    }
  }
}

/** Paints cells never seen as the paint does where the kit's texture has the same colour nearby: a brace goes on as brace, a wall as wall. */
function likeKit(rgb: Float32Array, known: Uint8Array, w: number, h: number, texture: Texture): void {
  const kitAt = (k: number, c: number) => kitCell(texture, k, w, h, c);
  const seen: number[] = [];
  for (let k = 0; k < w * h; k += 3) if (known[k]) seen.push(k);
  for (let k = 0; k < w * h; k++) {
    if (known[k]) continue;
    let [best, least] = [-1, Infinity];
    for (const q of seen) {
      const away = Math.hypot((q % w) - (k % w), Math.floor(q / w) - Math.floor(k / w)) / (w + h);
      const off = Math.abs(kitAt(k, 0) - kitAt(q, 0)) + Math.abs(kitAt(k, 1) - kitAt(q, 1)) + Math.abs(kitAt(k, 2) - kitAt(q, 2)) + away;
      if (off < least) [best, least] = [q, off];
    }
    if (best >= 0) for (let c = 0; c < 3; c++) rgb[k * 3 + c] = rgb[best * 3 + c]!;
  }
}
