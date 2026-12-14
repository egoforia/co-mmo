// The Scenery motion page's "Film it" section (server scenery-clips.ts): the
// video model chosen in AI Models films the picture moving as the Owner's
// words say, as a loop the game plays in the picture's place. The review
// shows the start frame, the words and the price before anything is paid,
// and filming counts against the day's clips. A filmed loop shows here as
// it will play, and can be stopped.

import type { ArtEntry } from '@co-mmo/shared';
import { usd } from '../art-ui/state.ts';
import { escapeHtml } from '../ui.ts';

type Api = <T>(path: string, method?: string, body?: unknown) => Promise<T>;

/** Where a picture's filming stands, as the server says. */
export interface FilmState {
  clip?: ArtEntry;
  status?: { state: 'filming' } | { state: 'failed'; why: string };
}

/** What filming would send and cost. */
interface FilmReview {
  model: string;
  prompt: string;
  seconds: number;
  estimateUsd: number;
  first: string;
  fingerprint: string;
}

/** The section's body for where filming stands. */
export function filmHtml(state: FilmState): string {
  const clip = state.clip;
  const playing = clip?.frames
    ? `<div class="film-loop" style="aspect-ratio:${clip.width / clip.frames} / ${clip.height};background-image:url('${escapeHtml(`/${clip.file.replace(/^\//, '')}`)}');background-size:${clip.frames * 100}% 100%;--frames:${clip.frames};animation-duration:${clip.cycleSeconds ?? 5}s"></div>
       <p class="note">Filmed: the game plays this loop in the picture's place.</p>
       <p><button type="button" class="quiet" data-film-drop>Stop playing the clip</button></p>`
    : '';
  const status = state.status?.state === 'filming'
    ? '<p class="note">Filming… this takes a few minutes. This page looks again by itself.</p>'
    : state.status?.state === 'failed'
      ? `<p class="bad">Filming failed: ${escapeHtml(state.status.why)}</p>`
      : '';
  return `${playing}${status}<p><button type="button" data-film-review ${state.status?.state === 'filming' ? 'disabled' : ''}>${clip ? 'Film it again' : 'Review filming it'}</button></p>`;
}

/** The review: the start frame sent, the words, the model and the price. */
export function filmReviewHtml(r: FilmReview): string {
  return `<header><h2>Film it with ${escapeHtml(r.model)}</h2></header>
    <div class="dialog-body">
      <p class="note">This is everything sent to the video model. Nothing is paid until you approve it.</p>
      <figure class="film-first"><img src="${r.first}" alt="" /><figcaption>Start and end frame</figcaption></figure>
      <p><b>Words</b></p><pre class="film-prompt">${escapeHtml(r.prompt)}</pre>
      <p>${r.seconds} s of video · about <b>${usd(r.estimateUsd)}</b>. It counts against the day's clips.</p>
    </div>
    <footer><button type="button" class="quiet" data-close>Cancel</button><button type="button" data-film-go>Film it · about ${usd(r.estimateUsd)}</button></footer>`;
}

/** Fills the section and wires it; `words` reads the page's words box. */
export async function loadFilm(section: HTMLElement, asset: string, words: () => string, api: Api, toast: (t: string) => void): Promise<void> {
  const draw = async () => {
    const state = await api<FilmState>(`art/scenery-clip?asset=${encodeURIComponent(asset)}`).catch((err: Error) => ({ status: { state: 'failed' as const, why: err.message } }));
    if (!section.isConnected) return;
    section.querySelector('.film-body')!.innerHTML = filmHtml(state);
    // Looked at again while filming, until the page is left.
    if (state.status?.state === 'filming') setTimeout(() => void (section.isConnected && draw()), 15_000);
  };
  section.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    if (el.closest('[data-film-drop]')) void api('art/scenery-clip', 'POST', { asset, drop: true }).then(() => (toast('The clip stopped. Players see it after they reload.'), draw()), (err: Error) => toast(err.message));
    if (el.closest('[data-film-review]')) void review(asset, words(), api, toast, () => void draw());
  });
  await draw();
}

/** Opens the review, and films on approval. */
async function review(asset: string, words: string, api: Api, toast: (t: string) => void, started: () => void): Promise<void> {
  let r: FilmReview;
  try {
    r = await api<FilmReview>('art/scenery-clip', 'POST', { asset, words, review: true });
  } catch (err) {
    return toast((err as Error).message);
  }
  // The Studio's one dialog, as every other review uses.
  const d = (await import('../art-ui/dialogs.ts')).dialog();
  d.innerHTML = filmReviewHtml(r);
  d.querySelector('[data-close]')!.addEventListener('click', () => d.close());
  d.querySelector('[data-film-go]')!.addEventListener('click', () => {
    void api('art/scenery-clip', 'POST', { asset, words, approved: r.fingerprint }).then(() => {
      toast('Filming. It takes a few minutes.');
      d.close();
      started();
    }, (err: Error) => toast(err.message));
  });
  if (!d.open) d.showModal();
}
