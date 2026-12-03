// The paint review's Ground words form: a plain ground's own words (its one
// structure, counted shapes, two close colour codes, details and mood) with
// what in them went wrong for grounds before, checked as the Owner types
// (groundWordWarnings, docs/ground-and-water.md). Saving the words is free
// and can be undone; the review then shows the prompt they make, and nothing
// is painted until it is approved.

import { firstCode, groundWordWarnings, type GroundWords } from '@co-mmo/shared';
import { escapeHtml as esc } from '../ui.ts';
import type { GroundView } from './state.ts';

const FIELDS: [keyof GroundWords, string, string, number][] = [
  ['structure', 'Its one structure', 'packed dark earth with faint soft unevenness', 2],
  ['shapes', 'Its shapes, counted', 'three or four low worn dips; nothing lying on it', 2],
  ['main', 'Main colour, with a code', 'dark earth (#4a4038)', 1],
  ['second', 'Second colour, a few steps from it', 'a barely different earth (#453c35)', 1],
  ['details', 'Details (separated by ;)', 'very low contrast', 2],
  ['mood', 'Mood', 'damp, hushed, worn', 1],
];

const warningsHtml = (list: string[]) => (list.length ? `<ul class="ground-warnings">${list.map((w) => `<li>⚠ ${esc(w)}</li>`).join('')}</ul>` : '<p class="note ok">Nothing in these words went wrong for grounds before.</p>');

/** The form, with its warnings, for the paint review of a plain ground. */
function groundWordsHtml(g: GroundView): string {
  const field = ([key, label, hint, rows]: (typeof FIELDS)[number]) => {
    const value = esc(g.words[key]);
    const code = key === 'main' || key === 'second' ? `<input type="color" data-code-for="${key}" value="${firstCode(g.words[key]) ?? '#404040'}" aria-label="Pick its ${key} colour code" />` : '';
    const input = rows > 1 ? `<textarea name="${key}" rows="${rows}" maxlength="600" placeholder="${esc(hint)}">${value}</textarea>` : `<input name="${key}" maxlength="600" value="${value}" placeholder="${esc(hint)}" />`;
    return `<label>${label}<span class="ground-field">${input}${code}</span></label>`;
  };
  return `<details class="ground-words"${g.warnings.length || g.saved ? ' open' : ''}><summary><b>Ground words</b> · ${g.warnings.length ? `${g.warnings.length} thing${g.warnings.length > 1 ? 's' : ''} to look at` : 'nothing to look at'}${g.saved ? ' · your own words' : ''}</summary>
    <p class="note">The words this ground is painted from. Name one natural structure, count its shapes, and give two close colour codes. The style, darkness and "avoid" lines are added for you.</p>
    <form class="form ground-words-form">${FIELDS.map(field).join('')}
      <div class="ground-warnings-live">${warningsHtml(g.warnings)}</div>
      <div class="card-actions"><button type="submit" class="quiet">Use these words</button>${g.saved ? '<button type="button" class="quiet" data-ground-usual>Back to its usual words</button>' : ''}</div>
    </form></details>`;
}

/** The words in the form now. */
function wordsIn(form: HTMLFormElement): GroundWords {
  const data = new FormData(form);
  return Object.fromEntries(FIELDS.map(([k]) => [k, String(data.get(k) ?? '')])) as unknown as GroundWords;
}

/** Checks the words as they are typed, puts a picked colour's code into its words, and saves them (or puts back the usual ones) through `save`. */
function wireGroundWords(root: HTMLElement, g: GroundView, save: (words: GroundWords | null) => void): void {
  const form = root.querySelector<HTMLFormElement>('form.ground-words-form');
  if (!form) return;
  const live = form.querySelector<HTMLElement>('.ground-warnings-live')!;
  const check = () => (live.innerHTML = warningsHtml(groundWordWarnings(wordsIn(form), g.neighbour)));
  form.addEventListener('input', (e) => {
    const pick = (e.target as HTMLElement).closest<HTMLInputElement>('[data-code-for]');
    if (pick) {
      const text = form.querySelector<HTMLInputElement>(`[name="${pick.dataset.codeFor}"]`)!;
      text.value = firstCode(text.value) ? text.value.replace(/#[0-9a-f]{6}\b/i, pick.value) : `${text.value.trim()} (${pick.value})`.trim();
    }
    check();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    save(wordsIn(form));
  });
  form.querySelector('[data-ground-usual]')?.addEventListener('click', () => save(null));
}

/** Puts the form into the review's place for it and wires it. */
export function showGroundWords(root: HTMLElement, g: GroundView, save: (words: GroundWords | null) => void): void {
  const slot = root.querySelector<HTMLElement>('.ground-words-slot');
  if (!slot) return;
  slot.innerHTML = groundWordsHtml(g);
  wireGroundWords(slot, g, save);
}
