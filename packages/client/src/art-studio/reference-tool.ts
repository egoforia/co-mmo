// The Inspector's Reference pictures section: the pictures a repaint of the
// selected asset starts from (its recipe's usual ones, or ones the Owner
// saved), each with a warning when the game does not show it, and controls to
// add, drop or pick another version of each and save them as its defaults
// (server: art-studio/reference-choice.ts).

import { escapeHtml } from '../ui.ts';
import type { ArtContext, ArtReferenceInfo } from '../art-ui/state.ts';
import { GROUPS, type StudioAsset } from './browser.ts';

/** Groups whose pictures are repainted from references the Owner can choose. */
const REFERENCE_GROUPS = ['characters', 'monsters', 'items', 'scenery', 'pieces', 'spots', 'stairs'];

interface Defaults { references: ArtReferenceInfo[]; saved: boolean; usual: string[]; savedRefs?: string[] }

/** The references being tried for each asset, before they are saved. */
const drafts = new Map<string, string[]>();

/** The section's place in the Inspector, filled by `loadReferences` once the server answers. */
export function referencesPanelHtml(a: StudioAsset | undefined): string {
  if (!a || !REFERENCE_GROUPS.includes(a.group)) return '';
  return `<section class="refs-panel" data-refs-for="${escapeHtml(a.id)}"><h2 class="dock-title">Reference pictures</h2><p class="note">Looking up its references…</p></section>`;
}

/** Fills the Reference pictures section for the selected asset; leaves it out when the asset keeps none. */
export async function loadReferences(a: StudioAsset | undefined, ctx: ArtContext, all: readonly StudioAsset[]): Promise<void> {
  const panel = a && document.querySelector<HTMLElement>(`.refs-panel[data-refs-for="${CSS.escape(a.id)}"]`);
  if (!a || !panel) return;
  const draft = drafts.get(a.id);
  let got: Defaults;
  try {
    got = await ctx.api<Defaults>(`art/reference-defaults?asset=${encodeURIComponent(a.id)}${draft ? `&refs=${encodeURIComponent(draft.join(','))}` : ''}`);
  } catch {
    panel.remove();
    return;
  }
  if (!panel.isConnected) return;
  const stored = got.savedRefs ?? got.usual;
  const shown = got.references.map((r) => r.id);
  const changed = draft !== undefined && draft.join(',') !== stored.join(',');
  panel.innerHTML = `<h2 class="dock-title">Reference pictures</h2>
    <p class="note">${changed ? 'Not saved yet: repaints still start from its earlier references.' : got.saved ? 'Repaints of this picture start from these, which you chose.' : 'Repaints of this picture start from these, its usual references.'}</p>
    <ul class="refs-list">${got.references.map((r, i) => refRow(r, i)).join('') || '<li class="note">No references.</li>'}</ul>
    <select class="refs-add"><option value="">+ Add a picture…</option>${addOptions(shown, a.id, all)}</select>
    <p class="inspector-links">
      ${changed ? '<button type="button" data-refs-save>Save as its defaults</button><button type="button" class="quiet" data-refs-undo>Undo changes</button>' : ''}
      ${got.saved ? '<button type="button" class="quiet" data-refs-usual>Back to its usual references</button>' : ''}
    </p>`;
  const redraw = (next: string[] | undefined) => {
    if (next) drafts.set(a.id, next);
    else drafts.delete(a.id);
    void loadReferences(a, ctx, all);
  };
  panel.querySelector<HTMLSelectElement>('.refs-add')!.addEventListener('change', (e) => {
    const id = (e.target as HTMLSelectElement).value;
    if (id) redraw([...shown, id]);
  });
  for (const sel of panel.querySelectorAll<HTMLSelectElement>('.refs-version')) {
    sel.addEventListener('change', () => {
      const i = Number(sel.dataset.index);
      const base = got.references[i]!.assetId ?? shown[i]!.split('@')[0]!;
      redraw(shown.map((id, k) => (k === i ? (sel.value === 'current' ? base : `${base}@${sel.value}`) : id)));
    });
  }
  for (const b of panel.querySelectorAll<HTMLButtonElement>('[data-refs-drop]')) {
    b.addEventListener('click', () => redraw(shown.filter((_, k) => k !== Number(b.dataset.refsDrop))));
  }
  panel.querySelector('[data-refs-undo]')?.addEventListener('click', () => redraw(undefined));
  const save = async (references: string[] | null, done: string) => {
    try {
      await ctx.api('art/reference-defaults', 'POST', { asset: a.id, references });
      ctx.toast(done);
      redraw(undefined);
    } catch (err) {
      ctx.toast((err as Error).message);
    }
  };
  panel.querySelector('[data-refs-save]')?.addEventListener('click', () => void save(shown, 'Saved: repaints of this picture now start from these references.'));
  panel.querySelector('[data-refs-usual]')?.addEventListener('click', () => void save(null, 'This picture is back to its usual references.'));
}

/** One reference: its picture, name, any warning, the version sent and a button to drop it. */
function refRow(r: ArtReferenceInfo, i: number): string {
  const versions = r.availableVersions && r.availableVersions.length > 1
    ? `<select class="refs-version" data-index="${i}" aria-label="Version sent">${r.availableVersions.map((v) => `<option value="${escapeHtml(v.id)}"${v.id === (r.versionId ?? 'current') ? ' selected' : ''}>${escapeHtml(v.label)}</option>`).join('')}</select>`
    : '';
  return `<li class="refs-row">
    ${r.url ? `<img src="${escapeHtml(r.url)}" alt="" />` : '<span class="ph">?</span>'}
    <div><span>${escapeHtml(r.name)}</span>${r.warning ? `<span class="ref-warning">⚠ ${escapeHtml(r.warning)}</span>` : ''}${versions}</div>
    <button type="button" class="quiet" data-refs-drop="${i}" aria-label="Drop ${escapeHtml(r.name)}">✕</button>
  </li>`;
}

/** The Studio's pictures that could be added, by kind, leaving out those already there. */
function addOptions(shown: string[], self: string, all: readonly StudioAsset[]): string {
  const have = new Set(shown.map((id) => id.split('@')[0]));
  const opt = (id: string, name: string) => `<option value="${escapeHtml(id)}">${escapeHtml(name)}</option>`;
  const groups = GROUPS.filter(([id]) => id !== 'all' && id !== 'sounds').map(([id, label]) => {
    const pick = all.filter((x) => x.group === id && !have.has(x.id)).sort((x, y) => x.name.localeCompare(y.name));
    return pick.length ? `<optgroup label="${escapeHtml(label)}">${pick.map((x) => opt(x.id, `${x.name}${x.id === self ? ' (itself)' : ''}${x.status === 'painted' ? '' : ' (not painted yet)'}`)).join('')}</optgroup>` : '';
  });
  return groups.join('');
}
