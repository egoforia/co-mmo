// The Offset tool: how a picture sits on its tiles (asset-fit.ts), changed
// by dragging it on the canvas, nudging it with the arrow keys or typing
// numbers in the Inspector, like Godot's Texture Offset. Nothing reaches the
// game until it is saved; Ctrl Z steps back through the changes made here.

import { FIT_OFFSET_MOST, FIT_SCALE, fitWords, type AssetFit, type FitLight } from '@co-mmo/shared';
import { clampLight } from './light-tool.ts';
import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';
import { MOVE_GROUPS, moveWords, stepOffset, type GridStep } from './grid-move.ts';

/** Groups whose pictures can be fitted: not walkers, whose feet the walk pipeline finds per frame. */
export const FIT_GROUPS = ['pieces', 'spots', 'stairs', 'scenery'];
/** Groups whose size may be trimmed too; trees and rocks keep their sizes. */
export const SCALE_GROUPS = ['pieces', 'spots', 'stairs'];

/** A fit being changed: its offset in picture pixels and its size trim. */
export interface FitState {
  offset: [number, number];
  scale: number;
  /** The tiles it blocks (hitbox-tool.ts), from its footprint's top-left; every tile when left out. */
  blocks?: [number, number][];
  /** Its own light (light-tool.ts); its kind's when left out. */
  light?: FitLight;
  /** True when its "Can be moved" switch is off (grid-move.ts). */
  fixed?: boolean;
}

/** A fit kept within its limits: whole pixels, and a trim between FIT_SCALE's. */
export function clampFit(f: FitState): FitState {
  const px = (n: number) => Math.max(-FIT_OFFSET_MOST, Math.min(FIT_OFFSET_MOST, Math.round(n)));
  const scale = Math.max(FIT_SCALE.least, Math.min(FIT_SCALE.most, Math.round(f.scale * 100) / 100));
  const light = f.light && clampLight(f.light);
  return { offset: [px(f.offset[0]), px(f.offset[1])], scale, ...(f.blocks ? { blocks: f.blocks } : {}), ...(light ? { light } : {}), ...(f.fixed ? { fixed: true } : {}) };
}

/** True when two fits stand the picture alike, block the same tiles and light alike. */
export function sameFit(a: FitState, b: FitState): boolean {
  const same = (x: unknown, y: unknown) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
  return a.offset[0] === b.offset[0] && a.offset[1] === b.offset[1] && a.scale === b.scale && same(a.blocks, b.blocks) && same(a.light, b.light) && !a.fixed === !b.fixed;
}

/** A fit being changed in the Studio, with the steps back to where it started. */
export class FitDraft {
  private now: FitState;
  private readonly saved: FitState;
  private readonly back: FitState[] = [];

  constructor(fit: Pick<AssetFit, 'offset' | 'scale' | 'blocks' | 'light' | 'fixed'> | undefined) {
    this.saved = {
      offset: [fit?.offset[0] ?? 0, fit?.offset[1] ?? 0],
      scale: fit?.scale ?? 1,
      ...(fit?.blocks?.length ? { blocks: fit.blocks } : {}),
      ...(fit?.light ? { light: fit.light } : {}),
      ...(fit?.fixed ? { fixed: true } : {}),
    };
    this.now = this.saved;
  }

  /** The fit as it stands in the Studio. */
  get state(): FitState {
    return this.now;
  }

  /** As an AssetFit for drawing (no scale when untrimmed). */
  get fit(): Pick<AssetFit, 'offset' | 'scale' | 'blocks' | 'light' | 'fixed'> {
    const { offset, scale, blocks, light, fixed } = this.now;
    return { offset, ...(scale !== 1 ? { scale } : {}), ...(blocks ? { blocks } : {}), ...(light ? { light } : {}), ...(fixed ? { fixed } : {}) };
  }

  /** True when it differs from what the game shows. */
  get changed(): boolean {
    return !sameFit(this.now, this.saved);
  }

  /** Changes it; `step` false while a drag goes on, so the whole drag is one step back. */
  set(next: FitState, step = true): void {
    const kept = clampFit(next);
    if (sameFit(kept, this.now)) return;
    if (step) this.back.push(this.now);
    this.now = kept;
  }

  /** Marks where a drag started, so undo goes back to before it. */
  mark(): void {
    this.back.push(this.now);
  }

  /** Moves it by whole pixels. */
  nudge(dx: number, dy: number): void {
    this.set({ ...this.now, offset: [this.now.offset[0] + dx, this.now.offset[1] + dy] });
  }

  /** Moves it one step of a moving key, along the grid, drawn at `scale` (grid-move.ts). */
  step(step: GridStep, scale: number): void {
    this.set({ ...this.now, offset: stepOffset(this.now.offset, step, scale) });
  }

  /** One step back; false when there is none. */
  undo(): boolean {
    const before = this.back.pop();
    if (!before) return false;
    this.now = before;
    return true;
  }
}

/** The Inspector's Offset section for an asset being fitted; `drawn` is how big the canvas draws its picture, for the move in tiles. */
export function fitPanelHtml(a: StudioAsset, draft: FitDraft, more = '', drawn?: number): string {
  const { offset, scale } = draft.state;
  const trim = SCALE_GROUPS.includes(a.group)
    ? `<label>Size <input type="number" name="fit-scale" min="${Math.round(FIT_SCALE.least * 100)}" max="${Math.round(FIT_SCALE.most * 100)}" step="1" value="${Math.round(scale * 100)}" /> %</label>`
    : '';
  return `
    <h2 class="dock-title">Offset</h2>
    ${moveHtml(a, draft, drawn)}
    <div class="fit-fields">
      <label>x <input type="number" name="fit-x" min="${-FIT_OFFSET_MOST}" max="${FIT_OFFSET_MOST}" step="1" value="${offset[0]}" /> px</label>
      <label>y <input type="number" name="fit-y" min="${-FIT_OFFSET_MOST}" max="${FIT_OFFSET_MOST}" step="1" value="${offset[1]}" /> px</label>
      ${trim}
    </div>
    <p class="note fit-words">${escapeHtml(cap(fitWords(draft.fit)))}${draft.changed ? ' · not saved yet' : ''}</p>
    <p class="inspector-links">
      <button type="button" class="quiet" data-fit-centre title="Stand where it meets the ground on the middle of its tiles (C)">Centre on its tiles</button>
      <button type="button" data-fit-save${draft.changed ? '' : ' disabled'}>Save the fit</button>
      <button type="button" class="quiet" data-fit-reset>Back to the painter's place</button>
    </p>${more}`;
}

/** How it moves on the canvas: the "Can be moved" switch for pieces and scenery, and the move in tiles. */
function moveHtml(a: StudioAsset, draft: FitDraft, scale: number | undefined): string {
  if (!MOVE_GROUPS.includes(a.group)) return '<p class="note">Type where it sits, or centre it (C). Ctrl Z steps back.</p>';
  const fixed = !!draft.state.fixed;
  const how = fixed
    ? 'Kept in place: turn Can be moved on to drag it or step it with the keys.'
    : 'Drag the picture, or step it along the grid with W A S D or the arrows (Shift: a whole tile, Alt: 1 px). C centres it, Ctrl Z steps back, ? lists every key.';
  const tiles = scale ? `<p class="note move-words">${escapeHtml(cap(moveWords(draft.state.offset, scale)))}</p>` : '';
  return `<label class="fit-movable"><input type="checkbox" name="fit-movable"${fixed ? '' : ' checked'} /> Can be moved</label>
    <p class="note">${how}</p>${tiles}`;
}

/** The fit the Inspector's fields ask for. */
export function fitFromFields(el: HTMLElement, now: FitState): FitState {
  const num = (name: string, fallback: number) => {
    const v = Number(el.querySelector<HTMLInputElement>(`input[name=${name}]`)?.value);
    return Number.isFinite(v) ? v : fallback;
  };
  const movable = el.querySelector<HTMLInputElement>('input[name=fit-movable]');
  const fixed = movable ? !movable.checked : now.fixed;
  const next: FitState = { ...now, offset: [num('fit-x', now.offset[0]), num('fit-y', now.offset[1])], scale: num('fit-scale', now.scale * 100) / 100 };
  if (fixed) next.fixed = true;
  else delete next.fixed;
  return next;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
