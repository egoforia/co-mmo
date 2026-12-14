import { setPiece, setPieces } from '../../sea-cave-kit.ts';
import { isPieceAngle, PIECE_ANGLE_LABELS, PIECE_ANGLES, turnedFootprint, type PieceAngle } from '../../piece-angles.ts';
import { blockOn } from '../../floors.ts';
import type { Landmark } from '../../world/map.ts';
import type { EditKind } from '../kind.ts';
import { OFF_EDGE, floorOf, inside, open, pieceTiles, tileOn } from '../tiles.ts';

/** Stands a kit set piece (only while its kit's wish is on). */
export const PIECE: EditKind<'piece'> = {
  kind: 'piece',
  name: 'Set piece',
  hint: 'Click open ground or a floor to stand a sea cave piece there. It shows once its picture is painted in the Art tab.',
  pointer: 'click',
  onFloors: true,
  available: () => setPieces().length > 0,
  fields: [
    { key: 'piece', label: 'Piece', type: 'choice', choices: () => setPieces().map((p) => ({ id: p.id, name: p.name, art: p.id, size: [p.footprint.width, p.footprint.height] as [number, number] })) },
    // R turns it: towards us or away, as painted or mirrored (piece-angles.ts).
    { key: 'angle', label: 'Way it stands', type: 'choice', turns: true, choices: () => PIECE_ANGLES.map((a) => ({ id: a, name: PIECE_ANGLE_LABELS[a] })), default: () => 'painted' },
  ],
  shape: '{"kind":"piece","piece":"<pieceId>","at":[x,y],"angle":"painted|mirrored|behind|behind-mirrored"}',
  outline(_map, { at }, v) {
    const f = turnedFootprint(setPiece(String(v.piece))?.footprint ?? { width: 1, height: 1 }, angleOf(v.angle));
    return [{ x: at[0], y: at[1] - f.height + 1, w: f.width, h: f.height }];
  },
  make: (use, v) => ({ kind: 'piece', piece: String(v.piece), at: use.at, ...withAngle(angleOf(v.angle)) }),
  check(map, edit) {
    const piece = typeof edit.piece === 'string' ? setPiece(edit.piece) : undefined;
    if (!piece) return 'There is no set piece of that kind.';
    if (!inside(map, edit.at)) return OFF_EDGE;
    if (edit.angle !== undefined && !isPieceAngle(edit.angle)) return 'Choose which way it stands.';
    const tiles = pieceTiles(edit.at, turnedFootprint(piece.footprint, edit.angle));
    if (!tiles.every((t) => inside(map, t))) return 'It would stand off the edge of this land.';
    return tiles.every((t) => open(tileOn(map, t, floorOf(edit)))) ? undefined : 'Something already stands there. Pick open ground or a floor.';
  },
  // Unless its kit is switched off or something took its spot since.
  apply(map, edit) {
    const { piece: id, at } = edit;
    const floor = floorOf(edit);
    const piece = setPiece(id);
    if (!piece) return false;
    const footprint = turnedFootprint(piece.footprint, edit.angle);
    const tiles = pieceTiles(at, footprint);
    if (!tiles.every(([x, y]) => x >= 0 && y >= 0 && x < map.width && y < map.height && open(tileOn(map, [x, y], floor)))) return false;
    // Bottom centre of its footprint, as block() and the scene read a landmark.
    const landmark: Landmark = { asset: piece.id, x: at[0] + footprint.width / 2, y: at[1] + 1, footprint: { ...footprint }, ...(floor ? { floor } : {}), ...withAngle(edit.angle) };
    map.landmarks.push(landmark);
    blockOn(map, floor, landmark.x, landmark.y, footprint.width, footprint.height, piece.id);
    return true;
  },
  keep: (d) => ({ kind: 'piece', piece: d.piece, at: d.at, ...withAngle(isPieceAngle(d.angle) ? d.angle : undefined) }),
  words: (e) => `${setPiece(e.piece)?.name ?? 'A set piece'} at ${e.at.join(', ')}`,
};

/** A setting's way, when it is one. */
const angleOf = (v: unknown): PieceAngle | undefined => (isPieceAngle(v) ? v : undefined);

/** The way, kept only when it is not as painted (so old edits read the same). */
const withAngle = (angle: PieceAngle | undefined): { angle?: PieceAngle } => (angle && angle !== 'painted' ? { angle } : {});
