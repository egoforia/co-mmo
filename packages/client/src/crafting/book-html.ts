// The Crafting book's HTML (C): the recipes grouped by craft, with the lean
// choice on top. Drawing only; crafting/book.ts owns the window and events.
import {
  ITEMS,
  RECIPES,
  RACES,
  STAT_NAMES,
  CRAFTS,
  CRAFT_IDS,
  bestTool,
  bonusText,
  cannotCraft,
  craftLevel,
  craftLevelCap,
  craftXpToNext,
  isMastered,
  itemCount,
  liftedStats,
  recipeCraft,
  recipeName,
  recipeTier,
  recipeTierWords,
  type Character,
  type CraftId,
  type RecipeDef,
  type Stats,
} from '@co-mmo/shared';
import { escapeHtml } from '../ui.ts';
import { itemLabel } from '../item-label.ts';

/** The whole book for `c`, with `lean` as the chosen lifted attribute. */
export function bookHtml(c: Character, lean: keyof Stats | undefined): string {
  const known = Object.entries(RECIPES).filter(([, r]) => ITEMS[r.result.item] && r.materials.every((m) => ITEMS[m.item]));
  const row = ([id, r]: [string, RecipeDef]) => {
    const why = cannotCraft(c, id);
    const needs = r.materials
      .map((m) => `<span class="${itemCount(c, m.item) >= m.qty ? 'have' : 'need'}">${itemCount(c, m.item)}/${m.qty} ${escapeHtml(ITEMS[m.item]!.name)}</span>`)
      .join(', ');
    const made = ITEMS[r.result.item]!;
    const name = recipeName(id);
    return `<li>${itemLabel(r.result.item)}${r.result.qty > 1 ? ` × ${r.result.qty}` : ''}
        ${name !== made.name ? `<i>${escapeHtml(name)}</i>` : ''}
        <span class="info">${needs}${recipeCraft(r) && r.level > 1 ? ` · level ${r.level}` : ''}${recipeTier(r) !== 'common' ? ` · ${escapeHtml(recipeTierWords(recipeTier(r)))}` : ''}${made.bonus ? ` · ${escapeHtml(bonusText(made.bonus))}` : ''}</span>
        <button type="button" data-recipe="${escapeHtml(id)}"${why ? ` disabled title="${escapeHtml(why)}"` : ''}>Make</button></li>`;
  };
  // The book is grouped by craft, each with how far along you are and the tool you hold.
  const groups = [...CRAFT_IDS, undefined].map((k) => {
    const rows = known.filter(([, r]) => recipeCraft(r) === k).sort(([, a], [, b]) => a.level - b.level);
    if (!rows.length) return '';
    return `<h3>${k ? escapeHtml(craftLine(c, k)) : 'Anyone can make'}</h3><ul class="rows">${rows.map(row).join('')}</ul>`;
  }).join('');
  return `
      <h2>Crafting book <button type="button" class="close" data-close aria-label="Close">×</button></h2>
      <p class="note">Each craft needs its tool in your bag and grows as you practise it. Anyone can reach level 10; a master goes on to 20. Wit makes finer things.</p>
      ${leanLine(c, lean)}
      ${groups}`;
}

/** The choice of which lifted attribute the gear you make leans toward (Region fashion plan). */
export function leanLine(c: Character, lean: keyof Stats | undefined): string {
  const race = c.race;
  if (!race) return '';
  const stats = liftedStats(race);
  const chosen = lean && stats.includes(lean) ? lean : stats[0];
  const buttons = stats.map((k) => `<button type="button" data-lean="${k}"${k === chosen ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${STAT_NAMES[k]}</button>`).join(' ');
  return `<p class="note lean">Gear you make carries your ${escapeHtml(RACES[race].name)} hand. Lean it toward ${buttons}</p>`;
}

/** A craft's heading: its level, practice toward the next, mastery and tool. */
export function craftLine(c: Character, k: CraftId): string {
  const level = craftLevel(c, k);
  const xp = c.crafts?.[k]?.xp ?? 0;
  const tool = bestTool(c, k);
  const toward = level < craftLevelCap(c, k) ? ` (${xp}/${craftXpToNext(level)})` : '';
  return `${CRAFTS[k].name}: level ${level}${toward}${isMastered(c, k) ? ', master' : ''}, ${tool ? ITEMS[tool.id]!.name.toLowerCase() : `no ${CRAFTS[k].tool.toLowerCase()}`}`;
}
