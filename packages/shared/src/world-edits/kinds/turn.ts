import { blockOn } from '../../floors.ts';
import { PIECE_ANGLE_LABELS, PIECE_ANGLES, angleSwaps, isPieceAngle, type PieceAngle } from '../../piece-angles.ts';
import { Tile, blockedTiles, type Landmark, type RegionMap } from '../../world/map.ts';
import { wallBetween } from '../../edge-walls.ts';
import type { EditKind } from '../kind.ts';
import { thingById } from '../names.ts';
import { OFF_EDGE, clearUnder, floorOf, footprint, inside, landmarkAt, landmarkFor, open, tileOn } from '../tiles.ts';

// Turns a set piece, piece of furniture or landmark already standing, from
// the Select tool's inspector (the Owner's ask, 2026-12-14): the same four
// ways the Set piece tool stands a new one (piece-angles.ts). The picture's
// bottom centre stays put; a mirrored way swaps the footprint's sides, as
// the Set piece tool does, so a piece blocks the same tiles however it was
// first stood.

/** Turns the set piece or piece of furniture over `at` (or named by `target`) to stand another way. */
export const TURN: EditKind<'turn'> = {
  kind: 'turn',
  name: 'Turn',
  hint: 'Click a set piece or piece of furniture to choose which way it stands: towards us or away, as painted or mirrored.',
  pointer: 'click',
  onFloors: true,
  targets: 'piece',
  inspects: {
    picks: ['landmark'],
    title: 'Way it stands',
    action: 'Turn it',
    current: (map, p) => {
      // By its name first: walkable furniture may stand over its corner.
      const named = thingById(map, p.id);
      const piece = named?.kind === 'landmark' ? named.thing : landmarkAt(map, [p.box.x, p.box.y], p.level);
      return piece && { angle: piece.angle ?? 'painted' };
    },
  },
  fields: [
    // R turns it while it is picked, Shift R back (edit-keys.ts).
    { key: 'angle', label: 'Way it stands', type: 'choice', turns: true, choices: () => PIECE_ANGLES.map((a) => ({ id: a, name: PIECE_ANGLE_LABELS[a] })), default: () => 'painted' },
  ],
  shape: '{"kind":"turn","at":[x,y],"angle":"painted|mirrored|behind|behind-mirrored"}',
  outline(map, { at, level }, v) {
    const piece = landmarkAt(map, at, level);
    if (!piece) return [{ x: at[0], y: at[1], w: 1, h: 1, tone: 'warn' }];
    const f = footprint(turned(piece, isPieceAngle(v.angle) ? v.angle : 'painted'));
    return [{ x: f.left, y: f.top, w: f.width, h: f.height }];
  },
  make: (use, v) => ({ kind: 'turn', at: use.at, angle: isPieceAngle(v.angle) ? v.angle : 'painted', ...(use.target ? { target: use.target } : {}) }),
  check(map, edit) {
    if (!inside(map, edit.at)) return OFF_EDGE;
    if (!isPieceAngle(edit.angle)) return 'Choose which way it stands.';
    const piece = landmarkFor(map, edit);
    if (!piece) return edit.target ? 'That is not there any more.' : 'There is no set piece or furniture there.';
    if ((piece.floor ?? 0) !== floorOf(edit)) return 'That stands on another floor.';
    return fits(map, piece, edit.angle, floorOf(edit)) ? undefined : 'Turned that way it would reach a wall, the edge or something else. Move it first.';
  },
  // Unless something took the tiles it would turn onto since.
  apply(map, edit) {
    const floor = floorOf(edit);
    const piece = landmarkFor(map, edit);
    if (!piece || (piece.floor ?? 0) !== floor || !isPieceAngle(edit.angle) || !fits(map, piece, edit.angle, floor)) return false;
    const next = turned(piece, edit.angle);
    // Furniture stood to be walked through blocks nothing, and still blocks nothing turned.
    const solid = blocking(piece).some(([x, y]) => tileOn(map, [x, y], floor) === Tile.Blocked);
    // Only the tiles it blocks: other furniture may stand on the rest of its footprint.
    if (solid) for (const [x, y] of blocking(piece)) clearUnder(map, { left: x, top: y, width: 1, height: 1 }, floor);
    piece.footprint = next.footprint;
    if (edit.angle === 'painted') delete piece.angle;
    else piece.angle = edit.angle;
    if (solid) blockOn(map, floor, piece.x, piece.y, next.footprint.width, next.footprint.height, piece.asset);
    return true;
  },
  keep: (d) => ({ kind: 'turn', at: d.at, angle: d.angle }),
  words: (e) => `Turned what stands at ${e.at.join(', ')} to stand ${isPieceAngle(e.angle) ? PIECE_ANGLE_LABELS[e.angle].toLowerCase() : 'as painted'}`,
};

/** The piece as it would stand this way: its footprint's sides swapped when the turn changes between mirrored and not. */
function turned(piece: Landmark, angle: PieceAngle): Landmark {
  const swap = angleSwaps(piece.angle) !== angleSwaps(angle);
  return swap ? { ...piece, angle, footprint: { ...piece.footprint, width: piece.footprint.height, height: piece.footprint.width } } : { ...piece, angle };
}

/** True when the tile lies in the box. */
const within = (b: { left: number; top: number; width: number; height: number }, x: number, y: number) => x >= b.left && x < b.left + b.width && y >= b.top && y < b.top + b.height;

/** The tiles the piece blocks standing as it does (its hitbox may reach past its footprint). */
const blocking = (piece: Landmark): [number, number][] => blockedTiles(footprint(piece), piece.asset);

/**
 * True when the piece fits turned: every tile of its turned footprint and
 * hitbox on the land and its own already or open, and no Wall-tool wall
 * between two of its tiles that was not inside it before.
 */
function fits(map: RegionMap, piece: Landmark, angle: PieceAngle, floor: number): boolean {
  const old = footprint(piece);
  const mine = new Set(blocking(piece).map(([x, y]) => `${x},${y}`));
  const next = turned(piece, angle);
  const box = footprint(next);
  const tiles: [number, number][] = [...blocking(next)];
  for (let y = box.top; y < box.top + box.height; y++) for (let x = box.left; x < box.left + box.width; x++) tiles.push([x, y]);
  for (const [x, y] of tiles) {
    if (!inside(map, [x, y])) return false;
    if (!within(old, x, y) && !mine.has(`${x},${y}`) && !open(tileOn(map, [x, y], floor))) return false;
  }
  for (let y = box.top; y < box.top + box.height; y++) {
    for (let x = box.left; x < box.left + box.width; x++) {
      if (x + 1 < box.left + box.width && !(within(old, x, y) && within(old, x + 1, y)) && wallBetween(map, x, y, 1, 0, floor)) return false;
      if (y + 1 < box.top + box.height && !(within(old, x, y) && within(old, x, y + 1)) && wallBetween(map, x, y, 0, 1, floor)) return false;
    }
  }
  return true;
}
