import type { WallSide } from '../../edge-walls.ts';
import type { CornerPart, TowerPart, WallEnd, WallFill, WallPart } from '../../tile-buildings/pieces.ts';
import { Z, box, type Face, type Paint, type Vec3 } from '../geometry.ts';
import { TILE, tile, type TileSizes } from '../sizes.ts';
import { cornerFaces } from './corners.ts';
import { domeShape, towerShape } from './crowns.ts';
import { chimneyShape, cornerEaveFaces, eaveShape, hipShape } from './roofs.ts';
import { CORNER as C, FLAT_ROOF as F, LAP, PILLAR as P, TILE_BAYS as W, TILE_KIT as k, fromCorner, tileKitSizes } from './sizes.ts';
import { wallShape } from './walls.ts';

// The shapes behind the pieces of buildings drawn tile by tile, only ever
// used while their pictures are made: each piece's faces, by its name
// (tile-buildings/pieces.ts), and the corner of the grid it is pinned to.

/** A tiled texture by name, its grain along a direction when given. */
export type Painter = (name: string, grain?: Vec3) => Paint;

/** One piece's faces, and the point among them that goes on the corner of the grid it is pinned to. */
export interface PieceShape {
  faces: Face[];
  pin: Vec3;
}

/** The shape of the piece with this name, painted at a look's tile sizes. */
export function tilePieceShape(name: string, tiles: TileSizes = TILE): PieceShape {
  const sizes = tileKitSizes({ ...TILE, ...tiles });
  const paint: Painter = (tex, grain) => ({ tex, mapping: tile(tex, grain, sizes) });
  const [part, ...rest] = name.split('/') as [string, ...string[]];
  switch (part) {
    case 'wall':
    case 'foot':
    case 'stub':
    case 'under':
      return wallShape(part satisfies WallPart, rest[0] as WallSide, rest[1] as WallFill, rest[2] as WallEnd, rest[3] as WallEnd, paint);
    case 'corner':
    case 'corner-cut':
    case 'corner-foot':
    case 'corner-under':
    case 'corner-parapet':
      return { faces: cornerFaces(part satisfies CornerPart, Number(rest[0]), paint), pin: [0, 0, 0] };
    case 'floor':
      return flat(rest[0]!, k.floor, paint('floor', [1, 0, 0]));
    case 'roof':
      return flat(rest[0]!, k.H + F.t, paint('roof', [1, 0, 0]));
    case 'parapet':
      return parapetShape(rest[0] as WallSide, rest[1] === 'corner', rest[2] === 'corner', Number(rest[3]), paint);
    case 'hip':
      return hipShape(rest[0]!, rest[1]!, paint);
    case 'eave':
      return eaveShape(rest[0] as WallSide, rest[1] === 'corner', rest[2] === 'corner', Number(rest[3]), paint);
    case 'corner-eave':
      return { faces: cornerEaveFaces(Number(rest[0]), paint), pin: [0, 0, 0] };
    case 'chimney':
      return chimneyShape(rest[0]!, paint);
    case 'tower':
    case 'tower-cut':
    case 'tower-foot':
    case 'tower-top':
      return towerShape(part satisfies TowerPart, rest[0] === 'square', Number(rest[1]), rest[2], paint);
    case 'dome':
      return domeShape(Number(rest[0]), paint);
    case 'pillar':
      return { faces: pillarFaces(paint), pin: [0, 0, 0] };
    default:
      throw new Error(`There is no building piece called ${name}.`);
  }
}

/** One tile of floor or roof, a lap wider towards the camera, where its two-tile pattern puts it. */
function flat(phase: string, z: number, top: Paint): PieceShape {
  const [x, y] = [Number(phase[0]), Number(phase[1])];
  const pin = fromCorner(x, y);
  const [a1, b1] = pin;
  return { faces: box(a1 - W - LAP, a1, b1 - W - LAP, b1, z - 0.01, z, top, top, 'flat').slice(0, 1), pin };
}

/** One tile of parapet just outside a roof's edge, with the edge of the roof under it. */
function parapetShape(side: WallSide, start: boolean, end: boolean, phase: number, paint: Painter): PieceShape {
  const flatRun = side === 'north' || side === 'south';
  const from = phase * W;
  // Along the edge, east or south; across it, away from the roof.
  const [lo, hi] = [-(from + W - (end ? C : 0) + LAP), -(from + (start ? C : 0))];
  const out: [number, number] = side === 'south' || side === 'east' ? [-F.parapetT, 0] : [0, F.parapetT];
  const [a0, a1, b0, b1] = flatRun ? [...out, lo, hi] : [lo, hi, ...out];
  const [z0, z1] = [k.H, k.H + F.t];
  const faces = [...box(a0, a1, b0, b1, z0, z1, paint('stone'), paint('stone'), 'roof.edge'), ...box(a0, a1, b0, b1, z1, z1 + F.parapetH, paint('stone'), paint('plaster'), `parapet.${side}`)];
  return { faces, pin: flatRun ? fromCorner(phase, 0) : fromCorner(0, phase) };
}

/** A timber pillar on a stone foot in the middle of its tile, with a head under the beams it holds. */
function pillarFaces(paint: Painter): Face[] {
  const c = -W / 2;
  const post = (w: number, z0: number, z1: number, top: Paint, side: Paint, part: string) => box(c - w / 2, c + w / 2, c - w / 2, c + w / 2, z0, z1, top, side, part);
  return [
    ...post(P.foot, 0, P.footH, paint('stone'), paint('stone'), 'pillar.foot'),
    ...post(P.w, P.footH, k.H - k.plateH - P.headH, paint('timber'), paint('timber', Z), 'pillar'),
    ...post(P.foot, k.H - k.plateH - P.headH, k.H - k.plateH, paint('timber'), paint('timber'), 'pillar.head'),
  ];
}
