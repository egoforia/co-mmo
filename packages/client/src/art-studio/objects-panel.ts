// The Inspector's Objects section: what a vision model sees in the picture
// (server art-studio/objects.ts), grouped by name ("blue flower ×9"), each
// lit up on the picture when hovered. Found once per picture with the judge
// model chosen in AI Models, for a fraction of a cent, after the Owner asks;
// the list is kept, so it is free from then on. Later tools (show or hide,
// recolour, animate) work on these objects.

import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';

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
export function objectsBodyHtml(picture: string, list: ObjectList | undefined): string {
  if (!list) {
    return `<p class="note">A vision model can list what is in this picture, so you can hide, recolour or animate each thing.</p>
      <p class="inspector-links"><button type="button" class="quiet" data-objects-find>Find its objects · under $0.01</button></p>`;
  }
  if (!list.objects.length) return '<p class="note">The model found nothing separate in this picture.</p><p class="inspector-links"><button type="button" class="quiet" data-objects-find>Look again · under $0.01</button></p>';
  const boxes = list.objects.map((o, i) => {
    const [l, t, r, b] = o.box.map((n) => +(n * 100).toFixed(2)) as [number, number, number, number];
    return `<i class="obj-box" data-obj="${i}" style="left:${l}%;top:${t}%;width:${+(r - l).toFixed(2)}%;height:${+(b - t).toFixed(2)}%"></i>`;
  }).join('');
  const rows = groupObjects(list.objects).map((g) => `<li data-objs="${g.indexes.join(',')}"><span>${escapeHtml(g.name)}</span>${g.indexes.length > 1 ? ` <small>×${g.indexes.length}</small>` : ''}</li>`).join('');
  return `<div class="objects-view"><img src="${escapeHtml(picture)}" alt="" />${boxes}</div>
    <ul class="objects-list">${rows}</ul>
    <p class="note">Found by ${escapeHtml(list.model)}. Hover a name to see it on the picture.</p>`;
}

/** Fills the section with the kept list, and wires finding one and the hover. */
export async function loadObjects(
  a: StudioAsset | undefined,
  api: <T>(path: string, method?: string, body?: unknown) => Promise<T>,
  toast: (text: string) => void,
): Promise<void> {
  const panel = a && document.querySelector<HTMLElement>(`.objects-panel[data-objects-for="${CSS.escape(a.id)}"]`);
  if (!a?.thumb || !panel) return;
  const show = (list: ObjectList | undefined) => {
    panel.innerHTML = `<h2 class="dock-title">Objects</h2>${objectsBodyHtml(a.thumb!, list)}`;
  };
  const kept = await api<ObjectList | { none: true }>(`art/objects?asset=${encodeURIComponent(a.id)}`).catch(() => ({ none: true as const }));
  show('none' in kept ? undefined : kept);
  panel.addEventListener('click', (e) => {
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
