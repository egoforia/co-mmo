// The repaint review's default references: whether the ones shown are the
// picture's defaults, and buttons to save them as its defaults or go back to
// the ones its recipe names (server: art-studio/reference-choice.ts).
import { artState, type Ask, type Review } from './state.ts';

/** Whether these are the picture's default references, and buttons to make them so or go back to its usual ones. */
export function defaultsHtml(review: Review): string {
  const d = review.referenceDefaults;
  if (!d) return '';
  const said = d.isDefault
    ? (d.saved ? 'These are the default references you saved for this picture.' : "These are this picture's usual references.")
    : 'You changed the references for this painting only.';
  return `<div class="ref-defaults">
    <span class="note">${said}</span>
    ${d.isDefault ? '' : '<button type="button" class="quiet" data-save-ref-defaults>Make these its default references</button>'}
    ${d.saved ? '<button type="button" class="quiet" data-reset-ref-defaults>Back to its usual references</button>' : ''}
  </div>`;
}

/** Wires the review's default-reference buttons; `reopen` shows the review again with the picture's defaults. */
export function wireReferenceDefaults(d: HTMLElement, ask: Ask, review: Review, reopen: (next: Ask) => void): void {
  if (ask.what !== 'paint') return;
  const ctx = artState.ctx;
  const save = async (references: string[] | null, done: string) => {
    try {
      await ctx.api('art/reference-defaults', 'POST', { asset: ask.asset, references });
      ctx.toast(done);
      reopen({ ...ask, references: undefined });
    } catch (err) {
      ctx.toast((err as Error).message);
    }
  };
  d.querySelector('[data-save-ref-defaults]')?.addEventListener('click', () => {
    void save((review.references ?? []).map((r) => r.id), 'Saved: repaints of this picture now start from these references.');
  });
  d.querySelector('[data-reset-ref-defaults]')?.addEventListener('click', () => {
    void save(null, 'This picture is back to its usual references.');
  });
}
