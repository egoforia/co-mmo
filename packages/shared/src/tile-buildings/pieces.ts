import type { WallSide } from '../edge-walls.ts';
import { DOME_SIZES, TOWER_SIZES, TOWER_TOPS, type PlanTower, type TowerTop } from './crowns.ts';
import { CHIMNEY_SPOTS, hipShapes, type HipShape } from './hips.ts';

// The names of the pieces a tile building is drawn from. Each look has one
// fixed set of them, painted once; any outline is the same pieces laid side
// by side (layout.ts). A piece is one tile long at most, towers and domes
// apart, and is pinned to the
// grid by a corner of a tile, so a new shape never needs new art. The baker
// (server) makes a picture for every name here.

/**
 * What one tile of wall shows. A plain stretch is dressed in pairs of tiles
 * between two posts, each half of one panel; an odd tile, a window and each
 * half of a doorway stand between posts of their own.
 */
export type WallFill = 'panel-start' | 'panel-end' | 'plain' | 'window' | 'door-start' | 'door-end';

/** How a wall tile ends, west to east or north to south: at a post, at a corner (which is a piece of its own), or in the middle of a pair. */
export type WallEnd = 'post' | 'corner' | 'middle';

/**
 * Round a corner of the grid, which of the four tiles are covered: 1 north-west,
 * 2 north-east, 4 south-west, 8 south-east. One tile makes an outer corner,
 * three an inner one.
 */
export const CORNER_MASKS = [1, 2, 4, 8, 7, 11, 13, 14] as const;

/** The walls the camera sees from outside, and the ones it sees from inside a room. */
export const NEAR_SIDES = ['south', 'east'] as const satisfies readonly WallSide[];
export const FAR_SIDES = ['north', 'west'] as const satisfies readonly WallSide[];

/** Every way a tile of wall can be filled and end. */
export function wallTiles(): { fill: WallFill; start: WallEnd; end: WallEnd }[] {
  const ends = ['post', 'corner'] as const;
  return [
    ...ends.flatMap((e) => [
      { fill: 'panel-start' as const, start: e, end: 'middle' as const },
      { fill: 'panel-end' as const, start: 'middle' as const, end: e },
      { fill: 'door-start' as const, start: e, end: 'middle' as const },
      { fill: 'door-end' as const, start: 'middle' as const, end: e },
    ]),
    ...(['plain', 'window'] as const).flatMap((fill) => ends.flatMap((start) => ends.map((end) => ({ fill, start, end })))),
  ];
}

/** Parts of a wall, one tile long: the wall itself, its stone footing, the low wall a cutaway leaves, and the beam under a storey that hangs over. */
export type WallPart = 'wall' | 'foot' | 'stub' | 'under';

/** The name of a wall piece. */
export const wallPiece = (part: WallPart, side: WallSide, fill: WallFill, start: WallEnd, end: WallEnd): string => `${part}/${side}/${fill}/${start}/${end}`;

/** Parts of a corner: as seen from outside, in a cutaway, its footing, the beam under it, and the parapet's corner. */
export type CornerPart = 'corner' | 'corner-cut' | 'corner-foot' | 'corner-under' | 'corner-parapet';

/** The name of a corner piece. */
export const cornerPiece = (part: CornerPart, mask: number): string => `${part}/${mask}`;

/** Whether a corner has this part to show: rooms and roofs show every corner, the outside only some. */
export const cornerShows = (part: CornerPart, mask: number): boolean => part === 'corner-cut' || part === 'corner-parapet' || (mask !== 8 && mask !== 14);

/** Floors and flat roofs repeat over two tiles each way: the name of the one for a tile. */
export const flatPiece = (part: 'floor' | 'roof', x: number, y: number): string => `${part}/${x & 1}${y & 1}`;

/** A tile of parapet: its side, whether each end meets a corner piece, and which half of the pattern it shows. */
export const parapetPiece = (side: WallSide, start: boolean, end: boolean, phase: number): string => `parapet/${side}/${start ? 'corner' : 'on'}/${end ? 'corner' : 'on'}/${phase & 1}`;

/** A tile of hipped roof by its shape; like a flat one, its covering repeats over two tiles each way. A level one is a flat roof's. */
export const hipPiece = (shape: HipShape, x: number, y: number): string => (shape === 'flat' ? flatPiece('roof', x, y) : `hip/${shape}/${x & 1}${y & 1}`);

/** A tile of a hipped roof's eave, named as a parapet's is, and its turn round a corner. */
export const eavePiece = (side: WallSide, start: boolean, end: boolean, phase: number): string => parapetPiece(side, start, end, phase).replace('parapet', 'eave');
export const cornerEavePiece = (mask: number): string => `corner-eave/${mask}`;

/** A chimney by what it stands on (CHIMNEY_SPOTS). */
export const chimneyPiece = (spot: string): string => `chimney/${spot}`;

/** Parts of a tower: one storey of it, that storey cut low in a cutaway, its stone footing, and what it ends in. */
export type TowerPart = 'tower' | 'tower-cut' | 'tower-foot' | 'tower-top';

/** The name of a part of a tower, its top one of TOWER_TOPS. */
export const towerPiece = (part: TowerPart, { size, square, top }: Pick<PlanTower, 'size' | 'square' | 'top'>): string => `${part}/${square ? 'square' : 'round'}/${size}${part === 'tower-top' ? `/${top}` : ''}`;

/** A dome by how many tiles across it is. */
export const domePiece = (size: number): string => `dome/${size}`;

/** Every tower and dome piece. */
function crownPieces(): string[] {
  const towers = [false, true].flatMap((square) => TOWER_SIZES.flatMap((size) => TOWER_TOPS.map((top: TowerTop) => ({ size, square, top }))));
  const parts = ['tower', 'tower-cut', 'tower-foot', 'tower-top'] as const;
  const domes = Array.from({ length: DOME_SIZES.max - DOME_SIZES.min + 1 }, (_, n) => domePiece(DOME_SIZES.min + n));
  return [...parts.flatMap((part) => towers.map((t) => towerPiece(part, t))), ...domes];
}

/** The pillar that lifts a storey. */
export const PILLAR_PIECE = 'pillar';

/** The fills as a footing, a cut wall and an underbeam show them: a window is plain wall there, and a beam knows no doorway. */
export function fillUnder(part: WallPart, fill: WallFill): WallFill {
  if (part === 'wall') return fill;
  if (fill === 'window') return 'plain';
  if (part !== 'under') return fill;
  return fill === 'door-start' ? 'panel-start' : fill === 'door-end' ? 'panel-end' : fill;
}

/** Every piece one look is made of. */
export function tilePieceNames(): string[] {
  const names = new Set<string>();
  const tiles = wallTiles();
  for (const side of NEAR_SIDES) {
    for (const part of ['wall', 'foot', 'stub', 'under'] as const) for (const t of tiles) names.add(wallPiece(part, side, fillUnder(part, t.fill), t.start, t.end));
  }
  for (const side of FAR_SIDES) for (const t of tiles) names.add(wallPiece('wall', side, t.fill, t.start, t.end));
  for (const part of ['corner', 'corner-cut', 'corner-foot', 'corner-under', 'corner-parapet'] as const) for (const mask of CORNER_MASKS) if (cornerShows(part, mask)) names.add(cornerPiece(part, mask));
  for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) for (const part of ['floor', 'roof'] as const) names.add(flatPiece(part, x, y));
  for (const side of [...NEAR_SIDES, ...FAR_SIDES]) for (const a of [true, false]) for (const b of [true, false]) for (const phase of [0, 1]) for (const piece of [parapetPiece, eavePiece]) names.add(piece(side, a, b, phase));
  for (const mask of CORNER_MASKS) names.add(cornerEavePiece(mask));
  for (const shape of hipShapes()) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) names.add(hipPiece(shape, x, y));
  for (const spot of Object.values(CHIMNEY_SPOTS)) names.add(chimneyPiece(spot));
  names.add(PILLAR_PIECE);
  for (const name of crownPieces()) names.add(name);
  return [...names];
}

/** Pixels per bay (two tiles) the pieces are pictured at, and how many a storey rises. */
export const TILE_PIECE_U = 100;
export const TILE_PIECE_STOREY = 196;

/** A piece in a look's sheets: where it is, its size, and the pixel of it that goes on the corner of the grid it is pinned to. */
export type SheetPiece = readonly [x: number, y: number, w: number, h: number, pinX: number, pinY: number];

/** One look's pieces, as they ship beside its houses' (assets/building-pieces/<look>/). */
export interface TilePieceSheet {
  look: string;
  /** Changes whenever a sheet does, so a browser never keeps an old one. */
  made: string;
  sheet: { width: number; height: number };
  pieces: Record<string, SheetPiece>;
}

/** The file names of a look's tile pieces: their index, colours, the way each pixel faces, and what shines by itself; lossless, at half a PNG's size. */
export const TILE_PIECE_FILES = { index: 'tiles.json', colour: 'tiles.webp', normal: 'tiles-normal.webp', glow: 'tiles-glow.webp' } as const;
