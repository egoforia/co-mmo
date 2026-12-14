// A set piece's other ways (shared piece-angles.ts) as pictures to paint: the
// piece's own recipe, told which way to stand, with its picture as painted
// now sent first so the new one keeps everything but the side we see. Its
// footprint guide is turned with it (artFootprint knows angle ids).

import { angleArt, angleOf, angleWords, PIECE_ANGLE_LABELS, PIECE_ANGLES, type ArtManifest, type PieceAngle } from '@co-mmo/shared';
import { galleonBox } from '../assets/galleon-kit.ts';
import { homeLandBox } from '../assets/home-land-art.ts';
import type { KitAsset } from '../assets/kit.ts';
import { rampBox } from '../assets/ramp-kit.ts';
import { seaCaveBox } from '../assets/sea-cave-kit.ts';

/** A piece's recipe for one of its other ways, or undefined without a piece. */
export function angleKit(base: KitAsset | undefined, angle: PieceAngle): KitAsset | undefined {
  if (!base || angle === 'painted') return base;
  return {
    ...base,
    id: angleArt(base.id, angle),
    name: `${base.name ?? base.id} (${PIECE_ANGLE_LABELS[angle].toLowerCase()})`,
    extra: { ...base.extra, View: angleWords(angle) },
    // Its picture as painted now first, as the words say; then what the piece is usually painted from.
    references: [base.id, ...(base.references ?? []).filter((r) => r !== base.id)],
  };
}

/** Each way's own painted picture for `asset`, where it has one (the Studio's Angles section). */
export function anglePictures(asset: string, painted: ArtManifest): Partial<Record<PieceAngle, string>> {
  const out: Partial<Record<PieceAngle, string>> = {};
  for (const a of PIECE_ANGLES) {
    const entry = a === 'painted' ? undefined : painted[angleArt(asset, a)];
    if (entry) out[a] = entry.file.startsWith('/') ? entry.file : `/${entry.file}`;
  }
  return out;
}

/**
 * The size a picture is painted at: its shipped size, or its kit's the first
 * time (a sea cave or home land piece); a way's own picture at its piece's.
 */
export function paintBox(shipped: ArtManifest, asset: string): { width: number; height: number } | undefined {
  const id = angleOf(asset)?.asset ?? asset;
  return shipped[asset] ?? shipped[id] ?? seaCaveBox(id) ?? galleonBox(id) ?? homeLandBox(id) ?? rampBox(id);
}
