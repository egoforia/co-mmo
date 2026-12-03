// The Ground checks' repeat preview: the selected ground, water or floor laid
// tile after tile as the game lays it (square pictures turned into the
// camera's diamonds), beside its land's other ground and water, at the zoom
// players see. A ground is only judged repeated and next to its neighbours
// (docs/ground-and-water.md): a picture that looks calm alone can show a grid
// or sit too close to its water once laid out. It places the painted
// pictures only; nothing is drawn here.

import { ISO_TILE, biomeLook, BIOMES, type BiomeId } from '@co-mmo/shared';
import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';

/** One patch of the scene: a picture laid over a rectangle of tiles. */
interface Patch {
  url: string;
  span: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Words for the legend. */
  label: string;
}

/** The zooms the preview offers: the game's own camera zooms (world-scene cameraZoom) and a close look. */
export const REPEAT_ZOOMS: readonly [number, string][] = [[0.6, 'As players see it'], [0.36, 'Small screen'], [1, 'Close up']];

/** How many tiles each way the scene covers. */
const SIDE = 14;

/** How many tiles each way one picture covers: its width over the game's 128-pixel tile (a big ground spans several). */
function spanOf(width: number): number {
  const span = Math.round(width / 128);
  return span > 1 && span <= 8 ? span : 1;
}

/**
 * The scene for a picture `url`: the picture over most of it, a band of its land's other ground and a pool of its land's water. Water
 * is shown as a pool in its land's ground; a floor alone.
 */
export function repeatScene(a: Pick<StudioAsset, 'id' | 'land' | 'name'>, url: string, all: readonly Pick<StudioAsset, 'id' | 'thumb' | 'status' | 'name'>[]): Patch[] {
  const look = a.land && a.land in BIOMES ? biomeLook(a.land as BiomeId) : undefined;
  const pic = (id: string | undefined) => {
    const x = id ? all.find((s) => s.id === id && s.status === 'painted' && s.thumb) : undefined;
    return x ? { url: x.thumb!, label: x.name } : undefined;
  };
  const self = { url, label: `${a.name} (this one)` };
  if (!look || /-floor$/.test(a.id)) return [{ ...self, span: 1, x: 0, y: 0, w: SIDE, h: SIDE }];
  if (a.id === look.water) {
    const ground = pic(look.ground);
    return [...(ground ? [{ ...ground, span: 1, x: 0, y: 0, w: SIDE, h: SIDE }] : []), { ...self, span: 1, x: 4, y: 4, w: 6, h: 6 }];
  }
  const other = pic(a.id === look.ground ? look.path : look.ground);
  const water = pic(look.water);
  return [
    { ...self, span: 1, x: 0, y: 0, w: SIDE, h: SIDE },
    ...(other && other.url !== url ? [{ ...other, span: 1, x: 0, y: 6, w: SIDE, h: 2 }] : []),
    ...(water ? [{ ...water, span: 1, x: 9, y: 0, w: 5, h: 5 }] : []),
  ];
}

/**
 * The scene as HTML: the patches laid on a square plane of tiles, turned 45°
 * and squashed to half height, which is how the game's diamonds lay a square
 * picture. Each picture lines up with the world's tile grid, as in the game.
 */
export function repeatHtml(patches: Patch[], zoom: number): string {
  const tile = (ISO_TILE.width * zoom) / Math.SQRT2;
  const plane = tile * SIDE;
  const width = ISO_TILE.width * zoom * SIDE;
  const rows = patches.map((p) => `<div class="repeat-patch" style="left:${p.x * tile}px;top:${p.y * tile}px;width:${p.w * tile}px;height:${p.h * tile}px;background-image:url('${encodeURI(p.url)}');background-size:${tile * p.span}px;background-position:${-p.x * tile}px ${-p.y * tile}px"></div>`).join('');
  const legend = [...new Map(patches.map((p) => [p.url, p.label])).values()].map((l) => `<li>${escapeHtml(l)}</li>`).join('');
  return `<div class="repeat-view" style="width:${width}px;height:${width / 2}px">
      <div class="repeat-plane" style="width:${plane}px;height:${plane}px;margin:${-plane / 2}px 0 0 ${-plane / 2}px">${rows}</div>
    </div>
    <ul class="repeat-legend">${legend}</ul>`;
}

/** The scene with each picture's span read from its width, as the game reads it (ground-cells.ts). */
export async function spanned(patches: Patch[]): Promise<Patch[]> {
  return Promise.all(patches.map(async (p) => ({ ...p, span: spanOf(await pictureWidth(p.url)) })));
}

/** The picture's width in pixels, read from the image itself. */
function pictureWidth(url: string): Promise<number> {
  return new Promise((done) => {
    const img = new Image();
    img.onload = () => done(img.naturalWidth);
    img.onerror = () => done(128);
    img.src = url;
  });
}

let open: HTMLDialogElement | undefined;

/** Opens the preview larger in a dialog, with the zoom and (when there is one) an earlier version to lay instead. */
export async function openRepeat(a: StudioAsset, all: readonly StudioAsset[], versions: { id: string; label: string; url: string }[]): Promise<void> {
  open?.remove();
  const d = (open = document.createElement('dialog'));
  d.className = 'repeat-dialog';
  document.body.append(d);
  d.addEventListener('click', (e) => e.target === d && d.close());
  d.addEventListener('close', () => d.remove());
  let zoom = REPEAT_ZOOMS[0]![0];
  let shown = versions[0]!;
  const draw = async () => {
    const scene = await spanned(repeatScene(a, shown.url, all));
    d.innerHTML = `<header><h2>${escapeHtml(a.name)} repeated</h2><button type="button" class="quiet" data-close aria-label="Close">✕</button></header>
      <p class="note">Laid tile after tile as the game lays it, beside its land's other ground and water. Look for a grid, a line where copies join, or a shore that is hard to see.</p>
      <p class="repeat-pick">${REPEAT_ZOOMS.map(([z, l]) => `<button type="button" data-zoom="${z}" aria-pressed="${z === zoom}">${l}</button>`).join('')}
      ${versions.length > 1 ? versions.map((v) => `<button type="button" data-shown="${escapeHtml(v.id)}" aria-pressed="${v.id === shown.id}">${escapeHtml(v.label)}</button>`).join('') : ''}</p>
      ${repeatHtml(scene, zoom)}`;
  };
  d.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-zoom],[data-shown],[data-close]');
    if (!t) return;
    if (t.dataset.close !== undefined) return d.close();
    if (t.dataset.zoom) zoom = Number(t.dataset.zoom);
    if (t.dataset.shown) shown = versions.find((v) => v.id === t.dataset.shown) ?? shown;
    void draw();
  });
  await draw();
  d.showModal();
}
