// The Inspector's Angles section for a set piece or bit of scenery: the four
// ways it can stand (shared piece-angles.ts). A mirrored way is free, shown
// as its partner flipped (the Owner allowed mirroring set pieces), with a
// paint button beside it for when the mirror looks wrong (light, writing).
// Away is painted from the picture as it is now. Each paint opens the usual
// review; the world editor's R key picks the way a placed piece stands.

import { angleArt, PIECE_ANGLE_LABELS, PIECE_ANGLES, type PieceAngle } from '@co-mmo/shared';
import { usd, type ArtItem } from '../art-ui/state.ts';
import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';
import { sentAlong } from './create-dock.ts';

/** Groups whose pictures stand in the world on tiles and can be turned. */
export const ANGLE_GROUPS = ['pieces', 'scenery'];

/** Each way's own painted picture, where it has one. */
export type AnglePictures = Partial<Record<PieceAngle, string>>;

/** True for a picture whose ways can be shown and painted. */
export function turnable(a: StudioAsset | undefined, item: ArtItem | undefined): item is ArtItem {
  return !!a && !!item?.url && !!item.repaintable && !item.standIn && ANGLE_GROUPS.includes(a.group) && sentAlong(a.id);
}

/** What one way shows: its own picture, its partner's flipped, or nothing yet. */
export function angleSlot(angle: PieceAngle, url: string, own: AnglePictures): { src?: string; flip: boolean; note: string } {
  if (angle === 'painted') return { src: url, flip: false, note: 'The picture itself' };
  if (own[angle]) return { src: own[angle], flip: false, note: 'Its own picture' };
  if (angle === 'mirrored') return { src: url, flip: true, note: 'Mirrored, free' };
  if (angle === 'behind-mirrored' && own.behind) return { src: own.behind, flip: true, note: 'Away mirrored, free' };
  return { flip: false, note: 'Not painted: shows towards us' };
}

/** The section's body: a slot for each way, with its paint button. */
export function anglesBodyHtml(asset: string, url: string, own: AnglePictures, cost: number): string {
  const slots = PIECE_ANGLES.map((angle) => {
    const slot = angleSlot(angle, url, own);
    const pic = slot.src ? `<img src="${escapeHtml(slot.src)}" alt=""${slot.flip ? ' class="flipped"' : ''} />` : '<span class="angle-empty">?</span>';
    const ask = escapeHtml(JSON.stringify({ what: 'paint', asset: angleArt(asset, angle) }));
    const paint = angle === 'painted' ? '' : `<button type="button" class="quiet" data-art-review="${ask}" data-note="yes">${own[angle] ? 'Paint again' : 'Paint'} · ${usd(cost)}</button>`;
    return `<figure class="angle-slot" data-angle="${angle}">${pic}<figcaption><b>${escapeHtml(PIECE_ANGLE_LABELS[angle])}</b><small>${escapeHtml(slot.note)}</small>${paint}</figcaption></figure>`;
  }).join('');
  return `<div class="angle-slots">${slots}</div><p class="note">In the world editor, R turns a piece before you place it. A mirrored way needs no picture of its own.</p>`;
}

/** The section's place in the Inspector, filled once its ways' pictures are asked for (loadAngles). */
export function anglesPanelHtml(a: StudioAsset | undefined, item: ArtItem | undefined): string {
  if (!turnable(a, item)) return '';
  return `<section class="angles-panel" data-angles-for="${escapeHtml(a!.id)}"><h2 class="dock-title">Angles</h2>${anglesBodyHtml(a!.id, item.url!, {}, item.estimateUsd)}</section>`;
}

/** Fills in the ways that have their own picture. */
export async function loadAngles(a: StudioAsset | undefined, item: ArtItem | undefined, api: <T>(path: string) => Promise<T>): Promise<void> {
  const panel = a && document.querySelector<HTMLElement>(`.angles-panel[data-angles-for="${CSS.escape(a.id)}"]`);
  if (!panel || !turnable(a, item)) return;
  const own = await api<AnglePictures>(`art/angles?asset=${encodeURIComponent(a!.id)}`).catch(() => ({}));
  if (Object.keys(own).length) panel.innerHTML = `<h2 class="dock-title">Angles</h2>${anglesBodyHtml(a!.id, item.url!, own, item.estimateUsd)}`;
}
