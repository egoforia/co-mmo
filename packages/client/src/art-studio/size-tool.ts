// The Inspector's Size section for a walker: how tall every monster of a
// kind drawn with the picture stands, or each person (NPC) drawn with it, one
// by one, in the five heights of creature-size.ts. A monster's size is the
// same choice as God's View's Loot tab; a person stands as painted until a
// size is chosen for them. Each save is a content entry, seen by players at once and undone
// in God's View like any wish.

import { CHARACTER_HEIGHT, CREATURE_HEIGHTS, SIZE_TIERS, SIZE_WORDS } from '@co-mmo/shared';
import type { ArtContext } from '../art-ui/state.ts';
import { escapeHtml } from '../ui.ts';
import type { StudioAsset, StudioSize } from './browser.ts';

/** A size's choices, the one standing now picked; "as painted" first for people never sized. */
function choicesHtml(s: StudioSize): string {
  const painted = s.size ? '' : '<option value="" selected disabled>As painted (not chosen yet)</option>';
  return painted + SIZE_TIERS.map((t) =>
    `<option value="${t}"${t === s.size ? ' selected' : ''}>${escapeHtml(SIZE_WORDS[t])}, ${CREATURE_HEIGHTS[t]} px${t === s.own ? ' (its own)' : ''}</option>`,
  ).join('');
}

/** The Size section for a walker, or nothing for other assets. */
export function sizePanelHtml(a: StudioAsset): string {
  if (!a.sizes?.length) return '';
  const npc = a.sizes.some((s) => s.npc);
  const note = npc
    ? `Each person (NPC) drawn with this picture has a height of their own. Players always stand a player's height (${CHARACTER_HEIGHT} px).`
    : 'Every monster of this kind stands this tall, wherever it lives; its body grows wider and reaches further with it. The same choice is in God\'s View, Loot.';
  const rows = a.sizes.map((s) => {
    const who = s.creature ? `data-creature="${escapeHtml(s.creature)}"` : `data-npc="${escapeHtml(s.npc ?? a.id)}"`;
    return `
      <div class="size-row">
        <label>${escapeHtml(s.name)} <select name="size">${choicesHtml(s)}</select></label>
        <button type="button" data-size-save ${who} data-name="${escapeHtml(s.name)}" data-art="${escapeHtml(a.id)}">Save size</button>
      </div>`;
  }).join('');
  return `
    <section class="size-panel">
      <h2 class="dock-title">Size</h2>
      <p class="note">${escapeHtml(note)} Undo it in God's View like any wish.</p>
      ${rows}
    </section>`;
}

/** Saves the size beside a clicked Save size button. True when the click was the Size section's. */
export function sizeClick(target: HTMLElement, ctx: ArtContext): boolean {
  const button = target.closest<HTMLButtonElement>('[data-size-save]');
  if (!button) return false;
  const size = button.closest('.size-row')?.querySelector('select')?.value;
  if (!size) return ctx.toast('Pick a size first.'), true;
  const { creature, npc, name, art } = button.dataset;
  const path = creature ? `creature-size/${encodeURIComponent(creature)}` : `npc-size/${encodeURIComponent(npc ?? '')}`;
  button.disabled = true;
  void ctx.api(path, 'PUT', { size, name, art }).then(
    () => {
      ctx.toast(creature ? 'Saved. Every one of them stands this size now.' : `Saved. ${name ?? 'They'} stands this size now.`);
      ctx.rerender(true);
    },
    (err: Error) => {
      button.disabled = false;
      ctx.toast(err.message);
    },
  );
  return true;
}
