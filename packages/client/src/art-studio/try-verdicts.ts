// The Owner's verdict on a ground, water or floor, under its Ground checks
// (docs/ground-and-water.md, The quality loop): keep, close or wrong, with
// one word on why, given to the picture the game shows now. Under it, the
// earlier tries of the same picture with what failed and what was said.
// After a pick of three, the three side by side to pick the best from. The
// server keeps them (art-studio/try-log.ts); the limits are tuned from them
// later.

import './try-verdicts.css';
import { escapeHtml } from '../ui.ts';
import type { ArtContext } from '../art-ui/state.ts';

type Verdict = 'keep' | 'close' | 'wrong';
interface GroundTry {
  id: string; at: number; model?: string; usd?: number; failed: string[]; verdict?: Verdict; reason?: string;
  /** Where its picture is, whether the game shows it now, and the pick of three it was painted in. */
  url?: string; shown: boolean; batch?: string; picked?: boolean;
}

const VERDICT_WORDS: Record<Verdict, string> = { keep: 'Keep', close: 'Close', wrong: 'Wrong' };
const VERDICT_TIPS: Record<Verdict, string> = {
  keep: 'Right for the game: ship it.',
  close: 'Nearly: the words or the colours need a small change.',
  wrong: 'Not this: the look itself is wrong.',
};

/** When a try was made, in the viewer's own words for dates. */
const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** The newest pick of three, side by side, each with what failed and a button to pick it; nothing when there is none. */
export function pickHtml(tries: readonly GroundTry[]): string {
  const batch = tries.find((t) => t.batch)?.batch;
  const three = batch ? tries.filter((t) => t.batch === batch).reverse() : [];
  if (three.length < 2) return '';
  const picked = three.find((t) => t.picked);
  const cards = three.map((t, i) => `<li class="${t.picked ? 'picked' : ''}">
    ${t.url ? `<img src="${escapeHtml(t.url)}" alt="Try ${i + 1}" loading="lazy">` : '<span class="note">Not kept any more</span>'}
    <small>Try ${i + 1}${t.shown ? ' · shown now' : ''} · ${t.failed.length ? `fails ${escapeHtml(t.failed.join(', '))}` : 'passes every check'}</small>
    ${t.picked ? '<b>Picked</b>' : picked ? '' : `<button type="button" data-pick="${escapeHtml(t.id)}" title="Pick this one"${t.url ? '' : ' disabled'}>Pick</button>`}
  </li>`).join('');
  return `<h3>${picked ? 'Your pick of three' : 'Pick the best of three'}</h3>
    ${picked ? '' : '<p class="note">Picking one puts it back in the game if a later one shows now, and keeps it.</p>'}
    <ul class="try-pick">${cards}</ul>`;
}

/** The verdict buttons and the earlier tries, as HTML. */
export function verdictHtml(tries: readonly GroundTry[]): string {
  const now = tries.find((t) => t.shown) ?? tries[0];
  const buttons = (Object.keys(VERDICT_WORDS) as Verdict[]).map((v) =>
    `<button type="button" data-verdict="${v}" title="${escapeHtml(VERDICT_TIPS[v])}" aria-pressed="${now?.verdict === v}">${VERDICT_WORDS[v]}</button>`).join('');
  const rows = tries.slice(0, 8).map((t) => `<li><span>${escapeHtml(when(t.at))}</span>
    <span>${t.verdict ? `<b>${VERDICT_WORDS[t.verdict]}</b>${t.reason ? ` · ${escapeHtml(t.reason)}` : ''}` : '<i>no verdict</i>'}</span>
    <small>${t.failed.length ? `fails ${escapeHtml(t.failed.join(', '))}` : 'passes every check'}${t.usd ? ` · $${t.usd.toFixed(3)}` : ''}</small></li>`).join('');
  return `<div class="try-verdict">
    ${pickHtml(tries)}
    <h3>Your verdict on the picture shown now</h3>
    <div class="try-buttons">${buttons}</div>
    <label>One word on why <input type="text" maxlength="30" data-verdict-reason value="${escapeHtml(now?.reason ?? '')}" placeholder="flat, busy, cute, muddy…"></label>
    <p class="note" data-verdict-said role="status"></p>
    ${rows ? `<h3>Tries</h3><ul class="try-list">${rows}</ul>` : ''}
    <details class="try-tune"><summary>What your verdicts say about the limits</summary><p class="note">Reading every verdict…</p></details>
  </div>`;
}

interface LimitReport { label: string; limit: number; bound: 'max' | 'min'; suggest?: number; says: string }

/** What the verdicts on every ground say about each check's limit, as HTML. */
export function tuneHtml(got: { tries: number; limits: LimitReport[] }): string {
  return `<p class="note">From ${got.tries} tries. Nothing changes by itself: a suggested limit is yours to take.</p>
    <ul class="try-list">${got.limits.map((l) => `<li><b>${escapeHtml(l.label)}</b><span>${l.bound === 'max' ? 'at most' : 'at least'} ${l.limit}${l.suggest !== undefined ? ` → <b>try ${l.suggest}</b>` : ''}</span><small>${escapeHtml(l.says)}</small></li>`).join('')}</ul>`;
}

/** Adds the verdict and the tries of `asset` to `panel`, and sends a verdict when one is picked. */
export async function loadVerdicts(asset: string, ctx: ArtContext, panel: HTMLElement, mine: () => boolean = () => panel.isConnected): Promise<void> {
  const triesOf = () => ctx.api<{ tries: GroundTry[] }>(`art/tries?asset=${encodeURIComponent(asset)}`);
  const got = await triesOf().catch(() => undefined);
  if (!got || !mine()) return;
  const box = document.createElement('div');
  const draw = (tries: GroundTry[], said = '') => {
    box.innerHTML = verdictHtml(tries);
    box.querySelector<HTMLElement>('[data-verdict-said]')!.textContent = said;
    box.querySelectorAll<HTMLButtonElement>('[data-verdict]').forEach((b) => b.addEventListener('click', () => void send(b.dataset.verdict as Verdict)));
    box.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((b) => b.addEventListener('click', () => void pick(b.dataset.pick!)));
    const tune = box.querySelector<HTMLDetailsElement>('.try-tune');
    tune?.addEventListener('toggle', () => {
      if (!tune.open || tune.dataset.loaded) return;
      tune.dataset.loaded = 'yes';
      void ctx.api<{ tries: number; limits: LimitReport[] }>('art/quality-tune').then(
        (got) => tune.insertAdjacentHTML('beforeend', tuneHtml(got)),
        () => tune.insertAdjacentHTML('beforeend', '<p class="note">The verdicts could not be read just now.</p>'),
      ).finally(() => tune.querySelector('p.note')?.remove());
    });
  };
  const pick = async (id: string) => {
    const reason = box.querySelector<HTMLInputElement>('[data-verdict-reason]')?.value ?? '';
    try {
      await ctx.api('art/try-pick', 'POST', { asset, id, reason });
      draw((await triesOf()).tries, 'Picked and kept. The game shows it now.');
      ctx.rerender();
    } catch (err) {
      const said = box.querySelector<HTMLElement>('[data-verdict-said]');
      if (said) said.textContent = err instanceof Error ? err.message : 'That pick could not be saved. Try again in a moment.';
    }
  };
  const send = async (verdict: Verdict) => {
    const reason = box.querySelector<HTMLInputElement>('[data-verdict-reason]')?.value ?? '';
    try {
      await ctx.api('art/try-verdict', 'POST', { asset, verdict, reason });
      draw((await triesOf()).tries, 'Saved. Verdicts are what the checks learn from.');
    } catch (err) {
      const said = box.querySelector<HTMLElement>('[data-verdict-said]');
      if (said) said.textContent = err instanceof Error ? err.message : 'That verdict could not be saved. Try again in a moment.';
    }
  };
  draw(got.tries);
  panel.append(box);
}
