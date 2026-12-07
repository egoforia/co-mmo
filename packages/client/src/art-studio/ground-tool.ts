// The Inspector's Ground checks section: the free checks a ground, water or
// building floor is held to (docs/ground-and-water.md), measured by the
// server on the copy the game shows (server: art-studio/ground-check.ts),
// each with a pass or fail and what to change in its words when it fails.
// With an earlier version picked in the Versions dock, it is measured too,
// so a repaint can be judged before and after; under them, the picture laid
// out repeated beside its land's ground and water (repeat-preview.ts), and
// the Owner's verdict on it (try-verdicts.ts).

import { escapeHtml } from '../ui.ts';
import type { ArtContext } from '../art-ui/state.ts';
import { ISO_TILE } from '@co-mmo/shared';
import type { StudioAsset } from './browser.ts';
import type { ShownVersion } from './versions.ts';

interface CheckRow { id: string; label: string; value: string; pass: boolean; tip?: string }
interface GroundCheck { kind: 'ground' | 'water' | 'floor'; version: string; rows: CheckRow[] }

const KIND_WORDS: Record<GroundCheck['kind'], string> = { ground: 'ground', water: 'water', floor: 'floor' };

/** The section's place in the Inspector, filled by `loadGroundChecks` once the server answers. */
export function groundPanelHtml(a: StudioAsset | undefined): string {
  if (!a?.surface || a.status !== 'painted') return '';
  return `<section class="ground-panel" data-ground-for="${escapeHtml(a.id)}"><h2 class="dock-title">Ground checks</h2><p class="note">Measuring it…</p></section>`;
}

/** Fills the Ground checks for the selected asset, beside `earlier` (an id from the Versions dock) when one is picked; leaves the section out for a picture that is no ground. */
export async function loadGroundChecks(a: StudioAsset | undefined, ctx: ArtContext, all: readonly StudioAsset[], versions: ShownVersion[], earlier?: string): Promise<void> {
  const panel = a && document.querySelector<HTMLElement>(`.ground-panel[data-ground-for="${CSS.escape(a.id)}"]`);
  if (!a || !panel) return;
  const ask = (v?: string) => ctx.api<GroundCheck | { none: true }>(`art/ground-check?asset=${encodeURIComponent(a.id)}${v ? `&version=${encodeURIComponent(v)}` : ''}`).catch(() => undefined);
  const before = earlier && earlier !== 'now' && earlier !== 'shipped' ? earlier : undefined;
  const [now, then] = await Promise.all([ask(), before ? ask(before) : undefined]);
  if (!panel.isConnected) return;
  if (!now || 'none' in now) return void panel.remove();
  panel.innerHTML = groundChecksHtml(now, then && !('none' in then) ? then : undefined);
  // The Owner's verdict on it, and its earlier tries (try-verdicts.ts).
  const { loadVerdicts } = await import('./try-verdicts.ts');
  await loadVerdicts(a.id, ctx, panel);
  // A small look at it repeated beside its land's ground and water, and a larger one with the zoom and its versions.
  const shown = versions.length ? versions : a.thumb ? [{ id: 'now', label: 'Shown now', url: a.thumb }] : [];
  if (!shown.length) return;
  const zoom = 260 / (ISO_TILE.width * 14);
  const small = document.createElement('div');
  small.className = 'repeat-small';
  // Loaded only when a ground is selected.
  const { openRepeat, repeatHtml, repeatScene, spanned } = await import('./repeat-preview.ts');
  small.innerHTML = `${repeatHtml(await spanned(repeatScene(a, shown[0]!.url, all)), zoom)}<button type="button" data-repeat-open>See it repeated</button>`;
  small.querySelector('[data-repeat-open]')!.addEventListener('click', () => void openRepeat(a, all, shown));
  panel.append(small);
}

/** The checks as a list: a mark, the check, what it measured now (and on the earlier version), and the tip for each that fails. */
export function groundChecksHtml(now: GroundCheck, then?: GroundCheck): string {
  const failed = now.rows.filter((r) => !r.pass).length;
  const old = new Map(then?.rows.map((r) => [r.id, r]));
  const mark = (r: CheckRow | undefined) => (r ? `<span class="${r.pass ? 'ok' : 'bad'}" aria-label="${r.pass ? 'passes' : 'fails'}">${r.pass ? '✓' : '✗'}</span>` : '');
  return `<h2 class="dock-title">Ground checks</h2>
    <p class="note">${failed ? `${failed} of ${now.rows.length} free checks fail on the ${KIND_WORDS[now.kind]} the game shows now.` : `The ${KIND_WORDS[now.kind]} the game shows passes every free check. Look at it repeated in the game too: the checks find what is wrong, not what is right.`}</p>
    <ul class="ground-checks">${now.rows.map((r) => {
      const was = old.get(r.id);
      return `<li class="${r.pass ? '' : 'fails'}">${mark(r)}<div><b>${escapeHtml(r.label)}</b> <small>${escapeHtml(r.value)}</small>${was ? `<small class="was">Earlier version: ${mark(was)} ${escapeHtml(was.value)}</small>` : ''}${r.tip ? `<span class="tip">${escapeHtml(r.tip)}</span>` : ''}</div></li>`;
    }).join('')}</ul>`;
}
