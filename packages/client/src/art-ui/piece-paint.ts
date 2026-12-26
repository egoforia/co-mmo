// Painting a look on the Building pieces page: pick a view of one of the
// look's houses (in the order that paints every piece), see exactly what would be sent (the guide, the words, the
// price), paint it, and tick which paintings the look's pieces take their
// colours from. Every painting is shown with how its checks went.

import { artState, esc } from './state.ts';

/** What painting one view would send (server look-painter.ts). */
interface PaintAsk {
  look: string;
  house: string;
  view: string;
  prompt: string;
  guide: string;
  model: string;
  estimateUsd: number;
  fingerprint: string;
}

/** A kept painting and how it fared. */
interface KeptPainting {
  id: number;
  house: string;
  view: string;
  picture: string;
  usd: number;
  report: { outline: number; magenta: number; brightness?: number; sides: number; extras?: number; problems: string[] };
  used?: boolean;
}

/** Each look's paintings, and the ask the Owner is looking at, if any. */
const paintings = new Map<string, KeptPainting[]>();
let open: { ask: PaintAsk; note: string; busy: boolean } | undefined;

/** Loads the paintings of the given looks. */
export async function loadPaintings(looks: string[]): Promise<void> {
  await Promise.all(looks.map(async (look) => {
    paintings.set(look, (await artState.ctx.api<{ paintings: KeptPainting[] }>(`art/pieces/paintings?look=${encodeURIComponent(look)}`)).paintings);
  }));
}

const viewName = (view: string) => (view === 'outside' ? 'the outside' : `the cutaway of storey ${view.replace('storey-', '')}`);

/** A look's painting section, as HTML. */
export function paintSection(look: string, order: { house: string; views: string[]; fresh: number }[]): string {
  if (!order.length) return '';
  const picks = order.map((h, n) => {
    const views = h.views.map((v) => `<button data-piece-ask="${esc(look)}" data-house="${esc(h.house)}" data-view="${esc(v)}">Paint ${esc(viewName(v))}</button>`).join(' ');
    return `<li>${esc(h.house)}, ${n ? `${h.fresh} pieces the houses above don't show` : `${h.fresh} pieces`}: ${views}</li>`;
  }).join('');
  const list = paintings.get(look) ?? [];
  const asking = open?.ask.look === look ? askHtml(open.ask, open.note, open.busy) : '';
  const kept = list.length
    ? `<div class="piece-paintings">${list.map(paintingHtml).join('')}</div><p><button data-piece-use="${esc(look)}">Use the ticked paintings</button> <span class="note">The outside goes first, so the cutaways' low wall stubs match it. Untick all to put the kit's colours back.</span></p>`
    : '';
  return `<div class="piece-paint"><p class="note">Paint one view at a time; every piece takes its colours from the first painting it shows in, and a piece no painting shows keeps the kit's colours. The guides show the colours painted so far.</p><ol class="piece-order">${picks}</ol>${asking}${kept}</div>`;
}

function askHtml(ask: PaintAsk, note: string, busy: boolean): string {
  return `
    <div class="piece-ask">
      <p><b>Paint ${esc(viewName(ask.view))} of ${esc(ask.house)}</b> with ${esc(ask.model)}, about $${ask.estimateUsd.toFixed(2)}. This is exactly what is sent:</p>
      <img class="piece-guide" src="${esc(ask.guide)}" alt="The guide sent to the image model">
      <pre class="piece-prompt">${esc(ask.prompt)}</pre>
      <label>Your own words, added at the end: <textarea data-piece-note rows="2">${esc(note)}</textarea></label>
      <p><button data-piece-reask>Show it again with these words</button> <button data-piece-paint${busy ? ' disabled' : ''}>${busy ? 'Painting…' : `Paint for about $${ask.estimateUsd.toFixed(2)}`}</button> <button data-piece-close>Close</button></p>
    </div>`;
}

function paintingHtml(p: KeptPainting): string {
  const ok = !p.report.problems.length;
  return `
    <figure class="piece-painting">
      <a href="${esc(p.picture)}" target="_blank" rel="noopener"><img src="${esc(p.picture)}" alt="Painting ${p.id}" loading="lazy"></a>
      <figcaption>
        <label><input type="checkbox" data-piece-pick="${p.id}"${p.used ? ' checked' : ''}> #${p.id}, ${esc(viewName(p.view))}</label><br>
        Outline ${(p.report.outline * 100).toFixed(1)}%${p.report.brightness ? ` · brightness ×${p.report.brightness.toFixed(2)}` : ''}${p.report.extras ? ' · adds rooftop extras' : ''} · $${p.usd.toFixed(2)}
        ${ok ? '<span class="good">Checks passed.</span>' : `<span class="bad">${p.report.problems.map(esc).join(' ')}</span>`}
      </figcaption>
    </figure>`;
}

const refresh = (look: string) => loadPaintings([look]).then(() => artState.ctx.rerender());
const failed = (err: Error) => artState.ctx.toast(err.message, true);

async function ask(look: string, house: string | undefined, view: string, note: string): Promise<void> {
  const asked = await artState.ctx.api<PaintAsk>('art/pieces/paint/ask', 'POST', { look, house, view, note });
  open = { ask: asked, note, busy: false };
  artState.ctx.rerender();
}

/** The painting section's buttons; false when the click was not one of them. */
export function handlePaintClick(t: HTMLButtonElement): boolean {
  const d = t.dataset;
  if (d.pieceAsk) {
    void ask(d.pieceAsk, d.house, d.view ?? 'outside', '').catch(failed);
    return true;
  }
  if (d.pieceReask !== undefined && open) {
    const note = t.closest('.piece-ask')?.querySelector<HTMLTextAreaElement>('[data-piece-note]')?.value ?? '';
    void ask(open.ask.look, open.ask.house, open.ask.view, note).catch(failed);
    return true;
  }
  if (d.pieceClose !== undefined) {
    open = undefined;
    artState.ctx.rerender();
    return true;
  }
  if (d.piecePaint !== undefined && open && !open.busy) {
    const now = open;
    now.busy = true;
    artState.ctx.rerender();
    const { look, house, view, fingerprint } = now.ask;
    void artState.ctx.api<KeptPainting>('art/pieces/paint', 'POST', { look, house, view, note: now.note, fingerprint }).then(
      (p) => {
        open = undefined;
        artState.ctx.toast(p.report.problems.length ? `Painted #${p.id}, but it failed a check: ${p.report.problems[0]}` : `Painted #${p.id}; its checks passed.`, p.report.problems.length > 0);
        return refresh(look);
      },
      (err: Error) => {
        now.busy = false;
        failed(err);
        artState.ctx.rerender();
      },
    );
    return true;
  }
  if (d.pieceUse) {
    const look = d.pieceUse;
    const ids = [...(t.closest('.piece-paint')?.querySelectorAll<HTMLInputElement>('[data-piece-pick]') ?? [])].filter((c) => c.checked).map((c) => Number(c.dataset.piecePick));
    artState.ctx.toast('Putting the paint on the pieces. It takes about half a minute.');
    void artState.ctx.api<{ painted: number; pieces: number; tiles: boolean }>('art/pieces/use', 'POST', { look, ids }).then(
      (r) => {
        const follow = r.tiles ? ' Buildings drawn tile by tile follow.' : '';
        artState.ctx.toast(`${ids.length ? `${r.painted} of ${r.pieces} pieces now take their colours from the paintings.` : "The kit's colours are back."}${follow}`);
        return refresh(look);
      },
      failed,
    );
    return true;
  }
  return false;
}
