import { reloadWhenBack, rejoinWhenBack } from './api.ts';
import { escapeHtml, hidePanel, showPanel } from './ui.ts';

// What the player sees between choosing to play and standing in the world:
// which land they are entering and how many of its pictures have arrived, so
// a long first load after an update reads as progress, not as an empty,
// broken-looking world.

/** The loading screen shown while the world's pictures arrive. */
export interface LoadingScreen {
  /** `done` of `total` pictures have arrived. */
  progress(done: number, total: number): void;
  /** The world is drawn: the screen goes. */
  done(): void;
}

/** Shows the loading screen for entering `place`, until `done()` is called. */
export function showLoading(place: string): LoadingScreen {
  const panel = showPanel(`<div class="loading">
    <h1>Entering ${escapeHtml(place)}</h1>
    <div class="loading-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
    <p class="loading-line">Gathering the world's pictures...</p>
  </div>`);
  const bar = panel.querySelector<HTMLElement>('.loading-bar')!;
  const fill = bar.querySelector<HTMLElement>('span')!;
  const line = panel.querySelector<HTMLElement>('.loading-line')!;
  let closed = false;
  return {
    progress(done, total) {
      if (closed || total <= 0) return;
      const share = Math.min(1, done / total);
      fill.style.width = `${(share * 100).toFixed(1)}%`;
      bar.setAttribute('aria-valuenow', String(Math.round(share * 100)));
      line.textContent = done >= total ? 'Setting out the world...' : `Gathering the world's pictures: ${done} of ${total}`;
    },
    done() {
      if (closed) return;
      closed = true;
      hidePanel();
    },
  };
}

/** The world is updating (the Owner pulled main): says how it goes, and reloads the page when it is back. */
export function showUpdating(reason: string): void {
  const panel = showPanel(`<h1>The world is updating</h1><p>${escapeHtml(reason || 'Back in a moment.')}</p><p class="loading-line">${updatingLine('down', 0)}</p>`);
  const line = panel.querySelector<HTMLElement>('.loading-line')!;
  void reloadWhenBack(null, (phase, seconds) => (line.textContent = updatingLine(phase, seconds)));
}

/** The page loaded before the server was back (after an update Vite is first): goes in once it answers. */
export function showStartingUp(): void {
  showPanel('<h1>The world is starting up</h1><p>You go in as soon as it is ready. This page reloads by itself.</p>');
  void rejoinWhenBack();
}

/** Words for the wait while the world updates, by how long it has taken so far. */
function updatingLine(phase: 'down' | 'back', seconds: number): string {
  const took = seconds >= 5 ? ` (${Math.round(seconds)} s so far)` : '';
  if (phase === 'back') return `The world is back. Loading it again...${took}`;
  return `Fetching the newest version and starting the world again${took}. This page reloads by itself.`;
}
