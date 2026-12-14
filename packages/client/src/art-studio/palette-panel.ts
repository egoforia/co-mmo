// The Inspector's Palette section: the picture's main colours, read in the
// browser (palette.ts). Pick one or more, turn hue, saturation and
// lightness, and a preview shows the change beside the picture. The preview
// is code's and never reaches the game (the Owner's rule): "Repaint like
// this" sends it as a reference to the usual reviewed repaint, with words
// naming each colour change, and nothing is paid until it is approved.

import type { ArtItem } from '../art-ui/state.ts';
import { usd } from '../art-ui/state.ts';
import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';
import { sentAlong } from './create-dock.ts';
import { paletteOf, recolour, recolourWords, shiftedHex, type Shift, type Swatch } from './palette.ts';

/** Groups whose pictures have a palette worth changing. */
const PALETTE_GROUPS = ['items', 'scenery', 'pieces', 'spots', 'stairs', 'hud'];
/** The longest side the preview is worked out at, so sliding stays quick. */
const PREVIEW_SIDE = 384;

/** True when the picture can be repainted from itself, so a colour change can be kept. */
export function recolourable(a: StudioAsset | undefined, item: ArtItem | undefined): item is ArtItem {
  return !!a && !!item?.url && !!item.repaintable && !item.standIn && PALETTE_GROUPS.includes(a.group) && sentAlong(a.id);
}

/** The section's place in the Inspector, filled once the picture is read (loadPalette). */
export function palettePanelHtml(a: StudioAsset | undefined, item: ArtItem | undefined): string {
  if (!recolourable(a, item)) return '';
  return `<section class="palette-panel" data-palette-for="${escapeHtml(a!.id)}"><h2 class="dock-title">Palette</h2><p class="note">Reading its colours…</p></section>`;
}

/** The section's body: swatches, the sliders, the picture and its preview, and the repaint button. */
export function paletteBodyHtml(url: string, swatches: readonly Swatch[], picked: ReadonlySet<string>, shift: Shift, cost: number): string {
  const chips = swatches.map((s) => {
    const on = picked.has(s.hex);
    const to = on ? `<i style="background:${shiftedHex(s.hex, shift)}"></i>` : '';
    return `<button type="button" class="swatch${on ? ' on' : ''}" data-swatch="${s.hex}" title="${s.hex}, ${Math.round(s.share * 100)}% of the picture" aria-pressed="${on}"><i style="background:${s.hex}"></i>${to}</button>`;
  }).join('');
  const slider = (key: keyof Shift, label: string, min: number, max: number, step: number) =>
    `<label>${label} <input type="range" data-shift="${key}" min="${min}" max="${max}" step="${step}" value="${shift[key]}" ${picked.size ? '' : 'disabled'} /></label>`;
  return `<div class="swatches">${chips}</div>
    <div class="palette-sliders">${slider('hue', 'Hue', -180, 180, 5)}${slider('saturation', 'Saturation', -1, 1, 0.05)}${slider('lightness', 'Lightness', -0.5, 0.5, 0.025)}</div>
    <div class="palette-pair"><figure><img src="${escapeHtml(url)}" alt="" /><figcaption>Now</figcaption></figure><figure><canvas class="palette-preview"></canvas><figcaption>Preview</figcaption></figure></div>
    <p class="note">The preview is only a guide: the game never shows it. Keeping it repaints the picture with the preview sent along.</p>
    <p class="inspector-links"><button type="button" class="quiet" data-palette-paint ${picked.size ? '' : 'disabled'}>Repaint like this · about ${usd(cost)}</button></p>`;
}

/** Reads the picture's colours and wires the section. */
export async function loadPalette(
  a: StudioAsset | undefined,
  item: ArtItem | undefined,
  api: <T>(path: string, method?: string, body?: unknown) => Promise<T>,
  toast: (text: string) => void,
): Promise<void> {
  const panel = a && document.querySelector<HTMLElement>(`.palette-panel[data-palette-for="${CSS.escape(a.id)}"]`);
  if (!panel || !recolourable(a, item)) return;
  const img = new Image();
  img.src = item.url!;
  try {
    await img.decode();
  } catch {
    panel.querySelector('.note')!.textContent = 'Its colours could not be read here.';
    return;
  }
  const k = Math.min(1, PREVIEW_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const source = document.createElement('canvas');
  Object.assign(source, { width: w, height: h });
  const sctx = source.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0, w, h);
  const pixels = sctx.getImageData(0, 0, w, h);
  const swatches = paletteOf(pixels.data);
  const picked = new Set<string>();
  const shift: Shift = { hue: 0, saturation: 0, lightness: 0 };
  const draw = (body = true) => {
    if (body) panel.innerHTML = `<h2 class="dock-title">Palette</h2>${paletteBodyHtml(item.url!, swatches, picked, shift, item.estimateUsd)}`;
    else for (const s of panel.querySelectorAll<HTMLElement>('.swatch.on')) s.querySelector('i + i')?.setAttribute('style', `background:${shiftedHex(s.dataset.swatch!, shift)}`);
    const canvas = panel.querySelector<HTMLCanvasElement>('.palette-preview')!;
    Object.assign(canvas, { width: w, height: h });
    const copy = new ImageData(new Uint8ClampedArray(pixels.data), w, h);
    recolour(copy.data, [...picked], shift);
    canvas.getContext('2d')!.putImageData(copy, 0, 0);
  };
  draw();
  panel.addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const swatch = target.closest<HTMLElement>('[data-swatch]')?.dataset.swatch;
    if (swatch) {
      if (picked.has(swatch)) picked.delete(swatch);
      else picked.add(swatch);
      return draw();
    }
    const paint = target.closest<HTMLButtonElement>('[data-palette-paint]');
    if (paint && picked.size) void repaint(paint, panel, a!.id, [...picked], { ...shift }, api, toast);
  });
  panel.addEventListener('input', (e) => {
    const input = (e.target as HTMLElement).closest<HTMLInputElement>('[data-shift]');
    if (!input) return;
    shift[input.dataset.shift as keyof Shift] = Number(input.value);
    draw(false);
  });
}

/** Sends the preview as a reference and opens the reviewed repaint with the colour words written. */
async function repaint(
  button: HTMLButtonElement,
  panel: HTMLElement,
  asset: string,
  picked: string[],
  shift: Shift,
  api: <T>(path: string, method?: string, body?: unknown) => Promise<T>,
  toast: (text: string) => void,
): Promise<void> {
  button.disabled = true;
  try {
    const dataUrl = panel.querySelector<HTMLCanvasElement>('.palette-preview')!.toDataURL('image/png');
    const ref = await api<{ id: string }>('art/reference', 'POST', { dataUrl, name: `${asset} colour preview` });
    const { openReview } = await import('../art-ui/dialogs.ts');
    await openReview({ what: 'paint', asset, references: [ref.id, asset] }, true, recolourWords(picked, shift));
  } catch (err) {
    toast((err as Error).message);
  } finally {
    button.disabled = false;
  }
}
