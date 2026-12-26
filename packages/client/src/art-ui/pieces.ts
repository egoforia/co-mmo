// The Art Studio's Building pieces page: each look's houses cut into reusable
// 2D pieces by the piece baker. It shows the sheet the game builds that
// look's houses from and how much each piece is reused, bakes a look again
// (new kit buildings from the world editor included), and holds the
// "3D kit houses" switch.

import { handlePaintClick, loadPaintings, paintSection } from './piece-paint.ts';
import { artState, esc } from './state.ts';

/** One look's pieces as the server lists them (server/src/assets/building-pieces/library.ts). */
export interface LookPiecesView {
  look: string;
  name: string;
  sheet?: string;
  pieces: number;
  places: number;
  houses: string[];
  missing: number;
  own: boolean;
  paint: { house: string; views: string[]; fresh: number }[];
  tiles?: { sheet: string; pieces: number };
}

interface PiecesState {
  looks: LookPiecesView[];
  kit3d: boolean;
  baking: string | null;
}

/** The page as last loaded. */
let state: PiecesState | undefined;

/** Whether the page's pieces are loaded. */
export const piecesLoaded = (): boolean => state !== undefined;

/** Every look's pieces, loaded when the page is opened. */
export async function loadPieces(): Promise<void> {
  state = await artState.ctx.api<PiecesState>('art/pieces');
  await loadPaintings(state.looks.filter((l) => l.paint.length).map((l) => l.look));
}

/** The Building pieces page, as HTML. */
export function piecesPage(): string {
  const intro = '<p class="note">Houses are built from small flat pieces: a bay of wall, a post, a stretch of roof, a patch of floor. Each look keeps every different piece once, and all its houses share them. Baking cuts them from the building kit for free, in a minute or so per look.</p>';
  const kit = state?.kit3d
    ? '<p class="note"><b>3D kit houses are on:</b> a house with no pieces is drawn by the 3D kit. <button data-pieces-kit3d="off">Turn off</button></p>'
    : '<p class="note">3D kit houses are off: a house with no pieces waits until its look is baked. <button data-pieces-kit3d="on">Turn on</button></p>';
  if (!state?.looks.length) return `${intro}${kit}<p class="note">No look has pieces yet.</p>`;
  return `${intro}${kit}<div class="piece-looks">${state.looks.map(lookHtml).join('')}</div>`;
}

function lookHtml(l: LookPiecesView): string {
  const reuse = l.places ? Math.round((1 - l.pieces / l.places) * 100) : 0;
  const baking = state?.baking === l.look;
  const missing = l.missing ? ` <b class="bad">${l.missing} house${l.missing === 1 ? '' : 's'} in the world ${l.missing === 1 ? 'has' : 'have'} no pieces yet.</b>` : '';
  const counts = l.sheet ? `${l.houses.length} house shape${l.houses.length === 1 ? '' : 's'} · ${l.places} places filled by ${l.pieces} pieces (${reuse}% of places reuse a piece)${l.own ? ' · baked here' : ''}.` : 'No pieces yet.';
  return `
    <div class="building piece-look">
      <h3>${esc(l.name)}</h3>
      <p class="note">${counts}${missing} <button data-pieces-bake="${esc(l.look)}"${state?.baking ? ' disabled' : ''}>${baking ? 'Baking…' : 'Bake'}</button></p>
      ${paintSection(l.look, l.paint)}
      ${l.sheet ? `<a href="${esc(l.sheet)}" target="_blank" rel="noopener"><img class="piece-sheet" src="${esc(l.sheet)}" alt="Every piece of ${esc(l.name)}" loading="lazy"></a>` : ''}
      ${l.tiles ? tilesHtml(l.name, l.tiles) : ''}
    </div>`;
}

/** The pieces buildings drawn with the world editor's Building tool are laid from, folded away. */
function tilesHtml(name: string, { sheet, pieces }: NonNullable<LookPiecesView['tiles']>): string {
  return `<details class="piece-tiles"><summary>Buildings drawn tile by tile: ${pieces} pieces</summary>
    <p class="note">The world editor's Building tool lays any shape from these. They wear the paint of the houses above, and follow it for free when you use new paintings.</p>
    <a href="${esc(sheet)}" target="_blank" rel="noopener"><img class="piece-sheet" src="${esc(sheet)}" alt="Every tile piece of ${esc(name)}" loading="lazy"></a></details>`;
}

/** The page's buttons: Bake and the 3D kit switch; false when the click was not one of them. */
export function handlePiecesClick(t: HTMLButtonElement): boolean {
  if (handlePaintClick(t)) return true;
  const { piecesBake: look, piecesKit3d: kit3d } = t.dataset;
  if (look) {
    if (state) state.baking = look;
    artState.ctx.rerender();
    void artState.ctx.api<{ houses: number; pieces: number; failed: Record<string, string[]> }>('art/pieces/bake', 'POST', { look }).then(
      (r) => {
        const left = Object.keys(r.failed).length;
        artState.ctx.toast(`Baked ${r.houses} house${r.houses === 1 ? '' : 's'} into ${r.pieces} pieces${left ? `; ${left} left out: its shape checks failed` : ''}.`, left > 0);
      },
      (err: Error) => artState.ctx.toast(err.message, true),
    ).finally(() => void loadPieces().then(() => artState.ctx.rerender()));
    return true;
  }
  if (kit3d) {
    void artState.ctx.api('art/pieces/kit3d', 'POST', { on: kit3d === 'on' }).then(
      () => loadPieces().then(() => artState.ctx.rerender()),
      (err: Error) => artState.ctx.toast(err.message, true),
    );
    return true;
  }
  return false;
}
