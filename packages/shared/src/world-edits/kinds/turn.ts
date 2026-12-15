import { blockOn } from '../../floors.ts';
import { PIECE_ANGLE_LABELS, PIECE_ANGLES, angleSwaps, isPieceAngle, type PieceAngle } from '../../piece-angles.ts';
import type { Landmark, RegionMap } from '../../world/map.ts';
import type { EditKind } from '../kind.ts';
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
      const piece = landmarkAt(map, [p.box.x, p.box.y], p.level);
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
    return fits(map, piece, edit.angle, floorOf(edit)) ? undefined : 'Turned that way it would reach a wall, the edge or something else. Move it first.';
  },
  // Unless something took the tiles it would turn onto since.
  apply(map, edit) {
    const floor = floorOf(edit);
    const piece = landmarkFor(map, edit);
    if (!piece || !isPieceAngle(edit.angle) || !fits(map, piece, edit.angle, floor)) return false;
    const next = turned(piece, edit.angle);
    clearUnder(map, footprint(piece), floor);
    piece.footprint = next.footprint;
    if (edit.angle === 'painted') delete piece.angle;
    else piece.angle = edit.angle;
    blockOn(map, floor, piece.x, piece.y, next.footprint.width, next.footprint.height, piece.asset);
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

/** True when every tile the piece would cover turned is its own already or open, and on the land. */
function fits(map: RegionMap, piece: Landmark, angle: PieceAngle, floor: number): boolean {
  const old = footprint(piece);
  const next = footprint(turned(piece, angle));
  for (let y = next.top; y < next.top + next.height; y++) {
    for (let x = next.left; x < next.left + next.width; x++) {
      if (!inside(map, [x, y])) return false;
      const mine = x >= old.left && x < old.left + old.width && y >= old.top && y < old.top + old.height;
      if (!mine && !open(tileOn(map, [x, y], floor))) return false;
    }
  }
  return true;
}
