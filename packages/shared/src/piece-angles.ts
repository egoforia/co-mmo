// The four ways a set piece or bit of scenery can stand (the Owner's ask,
// 2026-12-14): towards us as painted, towards us mirrored, away (seen from
// behind) and away mirrored. A mirrored way needs no picture of its own: the
// game shows its partner flipped, as only walkers may never be. Each way may
// also have its own painted picture, kept under `<asset>--<way>`. Turned a
// quarter (a mirrored way), a piece's footprint swaps width and height, as
// mirroring an isometric picture swaps its two ground axes.

/** The ways a piece can stand. */
export const PIECE_ANGLES = ['painted', 'mirrored', 'behind', 'behind-mirrored'] as const;
export type PieceAngle = (typeof PIECE_ANGLES)[number];

/** Each way in the Owner's words. */
export const PIECE_ANGLE_LABELS: Record<PieceAngle, string> = {
  painted: 'Towards us, as painted',
  mirrored: 'Towards us, mirrored',
  behind: 'Away, seen from behind',
  'behind-mirrored': 'Away, mirrored',
};

/** Each way's partner: the picture it shows flipped when it has none of its own. */
const PARTNER: Record<PieceAngle, PieceAngle> = { painted: 'mirrored', mirrored: 'painted', behind: 'behind-mirrored', 'behind-mirrored': 'behind' };

/** True for a known way. */
export function isPieceAngle(v: unknown): v is PieceAngle {
  return typeof v === 'string' && (PIECE_ANGLES as readonly string[]).includes(v);
}

/** The picture id of one way's own painted picture ("painted" is the asset's own picture). */
export function angleArt(asset: string, angle: PieceAngle): string {
  return angle === 'painted' ? asset : `${asset}--${angle}`;
}

/** An angle picture's asset and way, or undefined for any other picture id. */
export function angleOf(id: string): { asset: string; angle: PieceAngle } | undefined {
  const angle = PIECE_ANGLES.find((a) => a !== 'painted' && id.endsWith(`--${a}`));
  return angle ? { asset: id.slice(0, -(angle.length + 2)), angle } : undefined;
}

/** True when the way swaps the footprint's sides (a mirrored way). */
export function angleSwaps(angle: PieceAngle | undefined): boolean {
  return angle === 'mirrored' || angle === 'behind-mirrored';
}

/** A footprint as it lies when the piece stands this way. */
export function turnedFootprint<F extends { width: number; height: number }>(fp: F, angle: PieceAngle | undefined): F {
  return angleSwaps(angle) ? { ...fp, width: fp.height, height: fp.width } : fp;
}

/**
 * Which picture shows a piece standing this way, and whether flipped: its
 * own when painted, else its partner's flipped, else (away with neither
 * painted) the picture towards us, so it is never missing.
 */
export function angleShown(asset: string, angle: PieceAngle | undefined, has: (id: string) => boolean): { art: string; flip: boolean } {
  const way = angle ?? 'painted';
  const own = angleArt(asset, way);
  if (way === 'painted' || has(own)) return { art: own, flip: false };
  const partner = angleArt(asset, PARTNER[way]);
  if (PARTNER[way] === 'painted' || has(partner)) return { art: partner, flip: true };
  return { art: asset, flip: way === 'behind-mirrored' };
}

/** The next way, for the world editor's turn key (R). */
export function nextAngle(angle: PieceAngle | undefined): PieceAngle {
  return PIECE_ANGLES[(PIECE_ANGLES.indexOf(angle ?? 'painted') + 1) % PIECE_ANGLES.length]!;
}

/** What a way's paint asks for, beside the picture as painted (sent as its first reference). */
export function angleWords(angle: PieceAngle): string {
  const behind = angle === 'behind' || angle === 'behind-mirrored';
  const turned = angle === 'mirrored' || angle === 'behind-mirrored';
  return [
    'The first reference picture is this same thing as it is painted now, facing us.',
    behind
      ? 'Paint it seen from BEHIND: the same thing walked round to its back, so we see its back side and its front is hidden'
      : 'Paint it towards us again, from the same side',
    turned ? ', and turned the other way across the picture, as its mirror image would stand.' : '.',
    ' Keep its shape, size, colours, materials and details exactly the same; only the side we see changes.',
  ].join('');
}
