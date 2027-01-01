import { K } from './sizes.ts';

// How far a kit house's drawn walls reach either side of the floor's edge,
// the line they stand on. Bodies are stopped by exactly this band (the
// Owner's choice of 2026-12-31: a wall's hitbox is the wall as drawn), so
// this is plain data the game, the server and the editor's Hitboxes share.

/** How far a wall's faces stand from the line it stands on, in bays: `out` away from the room, `in` into it. */
export interface WallFaces {
  out: number;
  in: number;
}

/** A kit wall: its thickness centred on the line (the cutaway's cut walls are the same). */
export const KIT_WALL_FACES: WallFaces = { out: K.t / 2, in: K.t / 2 };

/**
 * The bell tower's whole stone walls (bell-tower.ts) stand the kit's 0.06 out
 * but 0.19 in, and its stair landings are a tile's middle from them: a body
 * standing there (0.3 tiles round) would touch a hitbox that deep, so its
 * walls stop bodies as a kit wall does, the outer faces exact.
 */
export const BELL_TOWER_WALL_FACES: WallFaces = KIT_WALL_FACES;
