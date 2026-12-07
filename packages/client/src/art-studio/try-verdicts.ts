// The Owner's verdict on a ground, water or floor, under its Ground checks
// (docs/ground-and-water.md, The quality loop): keep, close or wrong, with
// one word on why, given to the picture the game shows now. Under it, the
// earlier tries of the same picture with what failed and what was said.
// The server keeps them (art-studio/try-log.ts); the limits are tuned from
// them later.

import './try-verdicts.css';
import { escapeHtml } from '../ui.ts';
import type { ArtContext } from '../art-ui/state.ts';

type Verdict = 'keep' | 'close' | 'wrong';
interface GroundTry { id: string; at: number; model?: string; usd?: number; failed: string[]; verdict?: Verdict; reason?: string }

const VERDICT_WORDS: Record<Verdict, string> = { keep: 'Keep', close: 'Close', wrong: 'Wrong' };
const VERDICT_TIPS: Record<Verdict, string> = {
  keep: 'Right for the game: ship it.',
  close: 'Nearly: the words or the colours need a small change.',
  wrong: 'Not this: the look itself is wrong.',
};

/** When a try was made, in the viewer's own words for dates. */
const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** The verdict buttons and the earlier tries, as HTML. */
export function verdictHtml(tries: readonly GroundTry[]): string {
  const now = tries[0];
  const buttons = (Object.keys(VERDICT_WORDS) as Verdict[]).map((v) =>
    `<button type="button" data-verdict="${v}" title="${escapeHtml(VERDICT_TIPS[v])}" aria-pressed="${now?.verdict === v}">${VERDICT_WORDS[v]}</button>`).join('');
  const rows = tries.slice(0, 8).map((t) => `<li><span>${escapeHtml(when(t.at))}</span>
    <span>${t.verdict ? `<b>${VERDICT_WORDS[t.verdict]}</b>${t.reason ? ` · ${escapeHtml(t.reason)}` : ''}` : '<i>no verdict</i>'}</span>
    <small>${t.failed.length ? `fails ${escapeHtml(t.failed.join(', '))}` : 'passes every check'}${t.usd ? ` · $${t.usd.toFixed(3)}` : ''}</small></li>`).join('');
  return `<div class="try-verdict">
    <h3>Your verdict on the picture shown now</h3>
    <div class="try-buttons">${buttons}</div>
    <label>One word on why <input type="text" maxlength="30" data-verdict-reason value="${escapeHtml(now?.reason ?? '')}" placeholder="flat, busy, cute, muddy…"></label>
    <p class="note" data-verdict-said role="status"></p>
    ${rows ? `<h3>Tries</h3><ul class="try-list">${rows}</ul>` : ''}
  </div>`;
}

/** Adds the verdict and the tries of `asset` to `panel`, and sends a verdict when one is picked. */
export async function loadVerdicts(asset: string, ctx: ArtContext, panel: HTMLElement): Promise<void> {
  const triesOf = () => ctx.api<{ tries: GroundTry[] }>(`art/tries?asset=${encodeURIComponent(asset)}`);
  const got = await triesOf().catch(() => undefined);
  if (!got || !panel.isConnected) return;
  const box = document.createElement('div');
  const draw = (tries: GroundTry[], said = '') => {
    box.innerHTML = verdictHtml(tries);
    box.querySelector<HTMLElement>('[data-verdict-said]')!.textContent = said;
    box.querySelectorAll<HTMLButtonElement>('[data-verdict]').forEach((b) => b.addEventListener('click', () => void send(b.dataset.verdict as Verdict)));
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
