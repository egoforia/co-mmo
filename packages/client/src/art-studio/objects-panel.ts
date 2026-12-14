// The Inspector's Objects section: what a vision model sees in the picture
// (server art-studio/objects.ts), grouped by name ("blue flower ×9"), each
// lit up on the picture when hovered. Found once per picture with the judge
// model chosen in AI Models, for a fraction of a cent, after the Owner asks;
// the list is kept, so it is free from then on. Each thing can be hidden: for
// free when nothing sits behind it (the server cuts its box out), otherwise
// by a reviewed repaint that paints what was behind it. A thing hidden for
// free comes back from the version that still shows it. Later tools
// (recolour, animate) work on these objects too.

import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';
import { sentAlong } from './create-dock.ts';

/** One thing in the picture, its box as fractions (left, top, right, bottom). */
export interface PictureObject {
  name: string;
  box: [number, number, number, number];
}

/** What the server keeps for a picture. */
export interface ObjectList {
  objects: PictureObject[];
  usd: number;
  model: string;
  /** Things hidden here for free, each with the version that still shows it. */
  hidden?: (PictureObject & { from: string })[];
  /** Indexes of the things that can be cut out for free. */
  cut?: number[];
}

/** What a repaint that hides a thing asks for, in the review's "Anything to change?". */
export function hideWords(name: string, count: number): string {
  const it = count > 1 ? 'them' : 'it';
  return `Remove the ${name}${count > 1 ? ` (all ${count} of them)` : ''} and paint what was behind ${it}, so the picture looks whole without ${it}. Keep everything else exactly the same: the same shape, colours, size, position and angle.`;
}

/** The hide button of one group: free when every one can be cut out, a reviewed repaint when the picture can be painted from itself, else nothing. */
function hideHtml(asset: string, name: string, indexes: number[], cut: readonly number[]): string {
  if (indexes.every((i) => cut.includes(i))) return `<button type="button" class="quiet obj-eye" data-obj-hide="${indexes.join(',')}" title="Cut it out, for free">Hide</button>`;
  if (!sentAlong(asset)) return '';
  const ask = escapeHtml(JSON.stringify({ what: 'paint', asset }));
  return `<button type="button" class="quiet obj-eye" data-art-review="${ask}" data-note="yes" data-note-text="${escapeHtml(hideWords(name, indexes.length))}" title="Something sits behind it: paint it out, reviewed before paying">Paint out</button>`;
}

/** Groups whose pictures have objects worth listing: not sounds, not walkers (their frames move). */
export const OBJECT_GROUPS = ['items', 'scenery', 'pieces', 'spots', 'stairs', 'buildings', 'hud'];

/** Objects grouped by name, in the order first seen. */
export function groupObjects(objects: readonly PictureObject[]): { name: string; indexes: number[] }[] {
  const groups = new Map<string, number[]>();
  objects.forEach((o, i) => groups.set(o.name, [...(groups.get(o.name) ?? []), i]));
  return [...groups].map(([name, indexes]) => ({ name, indexes }));
}

/** The section's place in the Inspector, filled once the kept list is asked for (loadObjects). */
export function objectsPanelHtml(a: StudioAsset | undefined): string {
  if (!a || !OBJECT_GROUPS.includes(a.group) || a.status === 'stand-in' || !a.thumb) return '';
  return `<section class="objects-panel" data-objects-for="${escapeHtml(a.id)}"><h2 class="dock-title">Objects</h2><p class="note">Looking…</p></section>`;
}

/** The section's body for a list, or the button to find one. */
export function objectsBodyHtml(picture: string, list: ObjectList | undefined, asset = ''): string {
  if (!list) {
    return `<p class="note">A vision model can list what is in this picture, so you can hide, recolour or animate each thing.</p>
      <p class="inspector-links"><button type="button" class="quiet" data-objects-find>Find its objects · under $0.01</button></p>`;
  }
  const hidden = (list.hidden ?? []).map((o, i) => `<li class="obj-hidden"><span>${escapeHtml(o.name)}</span> <small>hidden</small><button type="button" class="quiet obj-eye" data-obj-show="${i}" title="Bring it back from the version that still shows it, for free">Show</button></li>`).join('');
  if (!list.objects.length && !hidden) return '<p class="note">The model found nothing separate in this picture.</p><p class="inspector-links"><button type="button" class="quiet" data-objects-find>Look again · under $0.01</button></p>';
  const boxes = list.objects.map((o, i) => {
    const [l, t, r, b] = o.box.map((n) => +(n * 100).toFixed(2)) as [number, number, number, number];
    return `<i class="obj-box" data-obj="${i}" style="left:${l}%;top:${t}%;width:${+(r - l).toFixed(2)}%;height:${+(b - t).toFixed(2)}%"></i>`;
  }).join('');
  const rows = groupObjects(list.objects).map((g) => `<li data-objs="${g.indexes.join(',')}"><span>${escapeHtml(g.name)}</span>${g.indexes.length > 1 ? ` <small>×${g.indexes.length}</small>` : ''}${hideHtml(asset, g.name, g.indexes, list.cut ?? [])}</li>`).join('');
  return `<div class="objects-view"><img src="${escapeHtml(picture)}" alt="" />${boxes}</div>
    <ul class="objects-list">${rows}${hidden}</ul>
    <p class="note">Found by ${escapeHtml(list.model)}. Hover a name to see it on the picture. Hide is free when nothing sits behind it; each change is a new version.</p>`;
}

/** Fills the section with the kept list, and wires finding one and the hover. */
export async function loadObjects(
  a: StudioAsset | undefined,
  api: <T>(path: string, method?: string, body?: unknown) => Promise<T>,
  toast: (text: string) => void,
  changed: () => void = () => undefined,
): Promise<void> {
  const panel = a && document.querySelector<HTMLElement>(`.objects-panel[data-objects-for="${CSS.escape(a.id)}"]`);
  if (!a?.thumb || !panel) return;
  const show = (list: ObjectList | undefined) => {
    panel.innerHTML = `<h2 class="dock-title">Objects</h2>${objectsBodyHtml(a.thumb!, list, a.id)}`;
  };
  const kept = await api<ObjectList | { none: true }>(`art/objects?asset=${encodeURIComponent(a.id)}`).catch(() => ({ none: true as const }));
  show('none' in kept ? undefined : kept);
  panel.addEventListener('click', (e) => {
    const eye = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-obj-hide],[data-obj-show]');
    if (eye) return void change(eye, api, a.id, toast, changed);
    const find = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-objects-find]');
    if (!find) return;
    find.disabled = true;
    find.textContent = 'Looking…';
    void api<ObjectList>('art/objects', 'POST', { asset: a.id }).then(show, (err: Error) => {
      find.disabled = false;
      find.textContent = 'Find its objects · under $0.01';
      toast(err.message);
    });
  });
  panel.addEventListener('pointerover', (e) => light(panel, (e.target as HTMLElement).closest<HTMLElement>('[data-objs]')?.dataset.objs));
  panel.addEventListener('pointerleave', () => light(panel, undefined));
}

/** Lights up the boxes of one group (comma-separated indexes), or none. */
function light(panel: HTMLElement, indexes: string | undefined): void {
  const on = new Set((indexes ?? '').split(',').filter(Boolean));
  panel.classList.toggle('lit', on.size > 0);
  for (const box of panel.querySelectorAll<HTMLElement>('.obj-box')) box.classList.toggle('on', on.has(box.dataset.obj!));
}

/** Hides or brings back things for free, then has the Studio draw the new picture. */
function change(
  eye: HTMLButtonElement,
  api: <T>(path: string, method?: string, body?: unknown) => Promise<T>,
  asset: string,
  toast: (text: string) => void,
  changed: () => void,
): void {
  const hide = eye.dataset.objHide !== undefined;
  const indexes = (hide ? eye.dataset.objHide! : eye.dataset.objShow!).split(',').map(Number);
  eye.disabled = true;
  void api<ObjectList>('art/objects', 'POST', { asset, [hide ? 'hide' : 'show']: indexes }).then(
    () => {
      toast(hide ? 'Hidden. The picture before is kept as a version.' : 'Brought back. The picture before is kept as a version.');
      changed();
    },
    (err: Error) => {
      eye.disabled = false;
      toast(err.message);
    },
  );
}
