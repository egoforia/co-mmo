// The Art Studio's Building pieces page: each look's houses cut into reusable
// 2D pieces by the piece baker (npm run bake-pieces). It shows the sheet the
// game builds that look's houses from, and how much each piece is reused.

import { artState, esc } from './state.ts';

/** One look's pieces as the server lists them (server/src/assets/building-pieces/library.ts). */
export interface LookPiecesView {
  look: string;
  name: string;
  sheet: string;
  pieces: number;
  places: number;
  houses: string[];
}

/** Every look's pieces, once loaded. */
let looks: LookPiecesView[] | undefined;

/** Whether the page's pieces are loaded. */
export const piecesLoaded = (): boolean => looks !== undefined;

/** Every look's pieces, loaded when the page is opened. */
export async function loadPieces(): Promise<void> {
  looks = (await artState.ctx.api<{ looks: LookPiecesView[] }>('art/pieces')).looks;
}

/** The Building pieces page, as HTML. */
export function piecesPage(): string {
  const intro = '<p class="note">Houses are built from small flat pieces: a bay of wall, a post, a stretch of roof, a patch of floor. Each look keeps every different piece once, and all its houses share them. The pieces are cut from the building kit for free with <code>npm run bake-pieces</code>.</p>';
  if (!looks?.length) return `${intro}<p class="note">No look has pieces yet.</p>`;
  return `${intro}<div class="piece-looks">${looks.map(lookHtml).join('')}</div>`;
}

function lookHtml(l: LookPiecesView): string {
  const reuse = l.places ? Math.round((1 - l.pieces / l.places) * 100) : 0;
  return `
    <div class="building piece-look">
      <h3>${esc(l.name)}</h3>
      <p class="note">${l.houses.length} house shape${l.houses.length === 1 ? '' : 's'} · ${l.places} places filled by ${l.pieces} pieces (${reuse}% of places reuse a piece).</p>
      <a href="${esc(l.sheet)}" target="_blank" rel="noopener"><img class="piece-sheet" src="${esc(l.sheet)}" alt="Every piece of ${esc(l.name)}" loading="lazy"></a>
    </div>`;
}
