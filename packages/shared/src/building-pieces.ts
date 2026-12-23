// Houses from reusable 2D pieces. The building kit's 3D shapes are only used
// while art is made: the piece baker (server tools) cuts every kit house of a
// look into small pictures, one per cell of a bay grid, and keeps each
// different piece once. A house ships as a list of pieces and where each
// stands in its picture frame, so the game only ever puts flat pictures side
// by side (the Owner's choice of 2026-12-19: the game ships 2D, pieces are
// shared by every house of a look).

/** Pixels per bay the pieces are cut at: the same as the kit houses' pictures. */
export const PIECE_U = 100;

/** Bumped when the way pieces are cut or kept changes, so every look is baked again. */
export const PIECES_VERSION = 1;

/** One piece in a look's sheet: where it is in the sheets, and how many places use it. */
export interface Piece {
  /** Its place in the colour, normal and glow sheets, in their pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** How many places in the look's houses use it, for the Art Studio. */
  uses: number;
}

/** One piece standing in a view: the piece's number, and the frame pixel its top left corner goes on. */
export type Placement = readonly [piece: number, x: number, y: number];

/** The picture frame a house's views share: its size, and where the kit's corner (the floor's south-east corner, on the ground) falls, u pixels to a bay. */
export interface PieceFrame {
  width: number;
  height: number;
  origin: [number, number];
  u: number;
}

/** One house built from a look's pieces: its frame, and each view's placements (`outside`, `storey-1`...). */
export interface HouseLayout {
  frame: PieceFrame;
  views: Record<string, Placement[]>;
}

/** Everything baked for one look: the pieces, and every house of that look by its kit key. */
export interface LookPieces {
  version: number;
  look: string;
  u: number;
  /** The size of each sheet (`pieces.png`, `pieces-normal.png`, `pieces-glow.png`). */
  sheet: { width: number; height: number };
  pieces: Piece[];
  houses: Record<string, HouseLayout>;
}

/** The file names of a look's baked pieces, inside its folder. */
export const PIECE_FILES = {
  index: 'pieces.json',
  colour: 'pieces.png',
  normal: 'pieces-normal.png',
  glow: 'pieces-glow.png',
} as const;

/** How many places a look's houses fill, and how many different pieces they take: the reuse the Art Studio shows. */
export function pieceReuse(look: LookPieces): { places: number; pieces: number } {
  let places = 0;
  for (const house of Object.values(look.houses)) for (const view of Object.values(house.views)) places += view.length;
  return { places, pieces: look.pieces.length };
}
