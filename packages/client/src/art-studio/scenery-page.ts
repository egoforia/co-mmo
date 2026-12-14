// The Animate workspace's Scenery motion page (the Owner's ask, 2026-12-14):
// say how a picture should move ("make the flame flicker"), a chat model
// that sees the picture works out which parts move and how (shared
// scenery-motion.ts, a fraction of a cent), and a live preview moves those
// parts of the painted picture as the game will. Each part can be changed by
// hand: its way of moving, strength, speed, and its box, drawn on the
// picture. Saved, every player sees it move; nothing new is ever drawn.
// Or it can be filmed by the video model (scenery-film.ts).

import { MOTION_KINDS, MOTION_WORDS, motionAnchor, motionCopies, motionPose, type SceneryMotion } from '@co-mmo/shared';
import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';
import { loadFilm } from './scenery-film.ts';

/** Groups whose pictures stand still in the world and can be set moving. */
export const MOTION_GROUPS = ['scenery', 'pieces', 'spots'];

type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;

/** A part's look in the preview: the box of the picture it shows, and where it turns from. */
export function partStyle(m: SceneryMotion): string {
  const [l, t, r, b] = m.box;
  const [w, h] = [r - l, b - t];
  const pos = (start: number, size: number) => (size >= 1 ? 0 : +((start / (1 - size)) * 100).toFixed(3));
  const [ax, ay] = motionAnchor(m.kind);
  return `left:${+(l * 100).toFixed(3)}%;top:${+(t * 100).toFixed(3)}%;width:${+(w * 100).toFixed(3)}%;height:${+(h * 100).toFixed(3)}%;background-size:${+(100 / w).toFixed(3)}% ${+(100 / h).toFixed(3)}%;background-position:${pos(l, w)}% ${pos(t, h)}%;transform-origin:${ax * 100}% ${ay * 100}%`;
}

/** The CSS transform and opacity of a part's copy at a moment, from the game's own pose. */
export function partPose(m: SceneryMotion, seconds: number, copy: number): { transform: string; opacity: string } {
  const q = motionPose(m, seconds, copy);
  return { transform: `translate(${+(q.dx * 100).toFixed(2)}%, ${+(q.dy * 100).toFixed(2)}%) rotate(${+q.angle.toFixed(2)}deg) scale(${+q.scaleX.toFixed(3)}, ${+q.scaleY.toFixed(3)})`, opacity: q.alpha.toFixed(3) };
}

/** One part's row: how it moves, how much, how fast, and taking it out. */
function rowHtml(m: SceneryMotion, i: number, picked: number): string {
  const kinds = MOTION_KINDS.map((k) => `<option value="${k}"${k === m.kind ? ' selected' : ''} title="${escapeHtml(MOTION_WORDS[k])}">${k[0]!.toUpperCase()}${k.slice(1)}</option>`).join('');
  const up = m.kind === 'drift' ? `<label><input type="checkbox" data-part-up ${m.up ? 'checked' : ''} /> Rises</label>` : '';
  return `<li class="motion-row${i === picked ? ' picked' : ''}" data-part="${i}">
    <select data-part-kind aria-label="How it moves">${kinds}</select>
    <label>Strength <input type="range" data-part-strength min="0.1" max="1" step="0.05" value="${m.strength}" /></label>
    <label>Beat <input type="number" data-part-seconds min="0.3" max="12" step="0.1" value="${m.seconds}" /> s</label>
    ${up}<button type="button" class="quiet" data-part-drop aria-label="Take this part out">✕</button></li>`;
}

/** The page for one picture, with its kept words and parts. */
export function sceneryPageHtml(a: StudioAsset, words: string, motions: readonly SceneryMotion[], picked: number, saved: boolean): string {
  const parts = motions.map((m, i) => Array.from({ length: motionCopies(m.kind) }, (_, c) => `<i class="motion-part" data-part-of="${i}" data-copy="${c}" style="${partStyle(m)};background-image:url('${escapeHtml(a.thumb ?? '')}')"></i>`).join('')).join('');
  const boxes = motions.map((m, i) => `<b class="motion-box${i === picked ? ' picked' : ''}" style="${partStyle(m).split(';background')[0]}"></b>`).join('');
  return `<section class="scenery-page" data-scenery-for="${escapeHtml(a.id)}">
    <div class="motion-stage"><div class="motion-pic"><img src="${escapeHtml(a.thumb ?? '')}" alt="${escapeHtml(a.name)}" draggable="false" />${parts}${boxes}</div></div>
    <div class="motion-side">
      <h2>${escapeHtml(a.name)}</h2>
      <label class="motion-words">How should it move?<textarea data-motion-words rows="3" maxlength="500" placeholder="Make the flame flicker, and a few sparks rise">${escapeHtml(words)}</textarea></label>
      <p><button type="button" data-motion-plan>Work out the motion · under $0.01</button></p>
      <ul class="motion-list">${motions.map((m, i) => rowHtml(m, i, picked)).join('') || '<li class="note">No moving parts yet.</li>'}</ul>
      <p class="note">Click a part, then drag on the picture to draw its box.</p>
      <p><button type="button" class="quiet" data-motion-add>Add a moving part</button></p>
      <p><button type="button" data-motion-save>Save, so the game moves it</button>${saved ? ' <button type="button" class="quiet" data-motion-clear>Stop it moving</button>' : ''}</p>
      <p class="note">The game moves these parts of the painted picture and draws nothing new. Players who ask for less motion see it still.</p>
      <section class="film-box"><h3>Or film it</h3><p class="note">The video model films it moving as your words say, as a loop the game plays in its place.</p><div class="film-body"><p class="note">Looking…</p></div></section>
    </div></section>`;
}

/** Draws the page for the selected picture, and wires it. */
export async function drawSceneryPage(main: HTMLElement, nav: string, a: StudioAsset | undefined, api: Api, toast: (t: string) => void): Promise<void> {
  if (!a || !MOTION_GROUPS.includes(a.group) || !a.thumb || a.status === 'stand-in') {
    main.innerHTML = `${nav}<p class="note">Pick a painted set piece, spot, tree or rock in the assets on the left to set parts of it moving: a flame, falling leaves, running water.</p>`;
    return;
  }
  const kept = await api<{ motions: SceneryMotion[]; words?: string }>(`art/motion?asset=${encodeURIComponent(a.id)}`).catch(() => ({ motions: [] as SceneryMotion[], words: '' }));
  const state = { motions: [...kept.motions], words: kept.words ?? '', picked: 0, saved: kept.motions.length > 0 };
  const draw = () => {
    main.innerHTML = nav + sceneryPageHtml(a, state.words, state.motions, state.picked, state.saved);
    wire(main.querySelector<HTMLElement>('.scenery-page')!);
  };
  const wire = (page: HTMLElement) => {
    const words = page.querySelector<HTMLTextAreaElement>('[data-motion-words]')!;
    words.addEventListener('input', () => (state.words = words.value));
    page.addEventListener('change', (e) => edit(e.target as HTMLElement) && draw());
    page.addEventListener('input', (e) => (e.target as HTMLElement).matches('[data-part-strength]') && edit(e.target as HTMLElement));
    page.addEventListener('click', (e) => void click(e.target as HTMLElement));
    drawBoxes(page);
    void loadFilm(page.querySelector<HTMLElement>('.film-box')!, a.id, () => state.words, api, toast);
  };
  const edit = (el: HTMLElement): boolean => {
    const m = state.motions[Number(el.closest<HTMLElement>('[data-part]')?.dataset.part)];
    if (!m) return false;
    if (el.matches('[data-part-kind]')) m.kind = (el as HTMLSelectElement).value as SceneryMotion['kind'];
    if (el.matches('[data-part-strength]')) m.strength = Number((el as HTMLInputElement).value);
    if (el.matches('[data-part-seconds]')) m.seconds = Math.min(12, Math.max(0.3, Number((el as HTMLInputElement).value) || 1));
    if (el.matches('[data-part-up]')) m.up = (el as HTMLInputElement).checked || undefined;
    return true;
  };
  const click = async (el: HTMLElement) => {
    const row = el.closest<HTMLElement>('[data-part]');
    if (el.closest('[data-part-drop]') && row) {
      state.motions.splice(Number(row.dataset.part), 1);
      return draw();
    }
    if (row && !el.closest('select, input, label') && Number(row.dataset.part) !== state.picked) {
      state.picked = Number(row.dataset.part);
      return draw();
    }
    if (el.closest('[data-motion-add]') && state.motions.length < 6) {
      state.motions.push({ kind: 'sway', box: [0.3, 0.3, 0.7, 0.7], strength: 0.4, seconds: 3 });
      state.picked = state.motions.length - 1;
      return draw();
    }
    const button = el.closest<HTMLButtonElement>('[data-motion-plan], [data-motion-save], [data-motion-clear]');
    if (!button) return;
    button.disabled = true;
    try {
      if (button.matches('[data-motion-plan]')) {
        const plan = await api<{ motions: SceneryMotion[]; note: string }>('art/motion/plan', 'POST', { asset: a.id, words: state.words });
        Object.assign(state, { motions: plan.motions, picked: 0 });
        toast(plan.note || (plan.motions.length ? 'Worked out. Check the preview, then save.' : 'The model found nothing to move. Try other words.'));
      } else {
        const clear = button.matches('[data-motion-clear]');
        await api('art/motion', 'POST', { asset: a.id, motions: clear ? [] : state.motions, words: state.words });
        if (clear) state.motions = [];
        state.saved = !clear && state.motions.length > 0;
        toast(clear ? 'It stands still again.' : 'Saved. Players see it move after they reload.');
      }
      draw();
    } catch (err) {
      button.disabled = false;
      toast((err as Error).message);
    }
  };
  /** Dragging on the picture draws the picked part's box. */
  const drawBoxes = (page: HTMLElement) => {
    const pic = page.querySelector<HTMLElement>('.motion-pic')!;
    let from: [number, number] | undefined;
    const at = (e: PointerEvent): [number, number] => {
      const r = pic.getBoundingClientRect();
      return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
    };
    pic.addEventListener('pointerdown', (e) => {
      if (!state.motions[state.picked]) return;
      from = at(e);
      pic.setPointerCapture(e.pointerId);
    });
    pic.addEventListener('pointerup', (e) => {
      const m = state.motions[state.picked];
      if (!from || !m) return;
      const to = at(e);
      if (Math.abs(to[0] - from[0]) > 0.02 && Math.abs(to[1] - from[1]) > 0.02) m.box = [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.max(from[0], to[0]), Math.max(from[1], to[1])];
      from = undefined;
      draw();
    });
  };
  draw();
  animate(main);
}

/** Moves the preview's parts as the game will, until the page is drawn over; holds a set pose in automated browsers. */
function animate(main: HTMLElement): void {
  const start = performance.now();
  // One loop at a time: drawing the page again starts a new one, and this one stops.
  main.dataset.motionLoop = String(start);
  const frame = () => {
    const page = main.querySelector<HTMLElement>('.scenery-page');
    if (!page || main.dataset.motionLoop !== String(start)) return;
    const motions = readMotions(page);
    for (const el of page.querySelectorAll<HTMLElement>('.motion-part')) {
      const m = motions[Number(el.dataset.partOf)];
      if (!m) continue;
      const seconds = navigator.webdriver ? m.seconds * 0.3 : (performance.now() - start) / 1000;
      Object.assign(el.style, partPose(m, seconds, Number(el.dataset.copy)));
    }
    if (!navigator.webdriver) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** The parts as the page shows them now (its rows), so the preview follows every change. */
function readMotions(page: HTMLElement): SceneryMotion[] {
  return [...page.querySelectorAll<HTMLElement>('.motion-row')].map((row) => {
    const part = page.querySelector<HTMLElement>(`.motion-part[data-part-of="${row.dataset.part}"]`);
    const box = (['left', 'top', 'width', 'height'] as const).map((k) => parseFloat(part?.style[k] ?? '0') / 100);
    return {
      kind: row.querySelector<HTMLSelectElement>('[data-part-kind]')!.value as SceneryMotion['kind'],
      box: [box[0]!, box[1]!, box[0]! + box[2]!, box[1]! + box[3]!],
      strength: Number(row.querySelector<HTMLInputElement>('[data-part-strength]')!.value),
      seconds: Number(row.querySelector<HTMLInputElement>('[data-part-seconds]')!.value) || 1,
      ...(row.querySelector<HTMLInputElement>('[data-part-up]')?.checked ? { up: true } : {}),
    };
  });
}
