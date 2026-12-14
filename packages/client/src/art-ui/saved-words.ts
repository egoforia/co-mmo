// Saved words in the paint review: the Owner's phrases used again and again
// (server art-studio/saved-words.ts) as chips over "Anything to change?" and
// the prompt. A click adds a phrase to the box being written in (the note
// when there is one); "Save these words" keeps what is typed as a new phrase,
// and × on a chip forgets it. Loaded once a review opens.

import { esc, type ArtContext } from './state.ts';

let kept: string[] | undefined;

/** The chips' HTML. */
export function savedWordsHtml(words: readonly string[]): string {
  const chips = words.map((w, i) => `<span class="saved-word"><button type="button" class="quiet" data-saved-word="${i}" title="Add these words">${esc(w)}</button><button type="button" class="quiet forget" data-forget-word="${i}" aria-label="Forget “${esc(w)}”">×</button></span>`).join('');
  return `<span class="saved-words-title">Saved words</span>${chips || '<span class="note">None yet: type words below and press Save these words.</span>'}<button type="button" class="quiet" data-save-words>Save these words</button>`;
}

/** Text with a phrase added: on its own line after what is there, unless it is there already. */
export function withWords(text: string, words: string): string {
  const now = text.trim();
  if (now.toLowerCase().includes(words.toLowerCase())) return now;
  return now ? `${now.replace(/[.,;]?$/, '.')} ${words}` : words;
}

/** Adds the saved words bar to an open review, over its note (or its prompt when it takes no note). */
export async function showSavedWords(d: HTMLElement, ctx: Pick<ArtContext, 'api' | 'toast'>): Promise<void> {
  const box = d.querySelector<HTMLTextAreaElement>('form.review-note textarea[name="note"]') ?? d.querySelector<HTMLTextAreaElement>('form.review-prompt textarea[name="prompt"]');
  if (!box) return;
  kept ??= (await ctx.api<{ words: string[] }>('art/saved-words').catch(() => ({ words: [] }))).words;
  const bar = document.createElement('div');
  bar.className = 'saved-words';
  bar.innerHTML = savedWordsHtml(kept);
  box.closest('form')!.before(bar);
  const save = async (list: string[]) => {
    try {
      kept = (await ctx.api<{ words: string[] }>('art/saved-words', 'POST', { words: list })).words;
      bar.innerHTML = savedWordsHtml(kept);
    } catch (err) {
      ctx.toast((err as Error).message);
    }
  };
  bar.addEventListener('click', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!t || !kept) return;
    if (t.dataset.savedWord !== undefined) {
      box.value = withWords(box.value, kept[Number(t.dataset.savedWord)] ?? '');
      box.focus();
    } else if (t.dataset.forgetWord !== undefined) {
      void save(kept.filter((_, i) => i !== Number(t.dataset.forgetWord)));
    } else if (t.dataset.saveWords !== undefined) {
      const words = box.value.trim();
      if (!words) return ctx.toast('Type the words to keep in the box first.');
      void save([...kept, words]);
    }
  });
}
