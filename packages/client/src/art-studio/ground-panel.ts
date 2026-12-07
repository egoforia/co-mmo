// Where the Inspector's Ground checks go (ground-tool.ts fills them). Kept
// apart so the Ground checks, their verdicts and the repeat preview load only
// when a ground is selected.

import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';

/** The section's place in the Inspector, filled by `loadGroundChecks` once the server answers. */
export function groundPanelHtml(a: StudioAsset | undefined): string {
  if (!a?.surface || a.status !== 'painted') return '';
  return `<section class="ground-panel" data-ground-for="${escapeHtml(a.id)}"><h2 class="dock-title">Ground checks</h2><p class="note">Measuring it…</p></section>`;
}
