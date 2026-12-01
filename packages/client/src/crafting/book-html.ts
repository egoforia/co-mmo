// The Crafting book's HTML (Crafting book v2, C): the craft skills down the
// left, the filter bar on top, the recipe list and the chosen recipe's
// details. Drawing only; crafting/book.ts owns the window, state and clicks.
import {
  CRAFTS,
  CRAFT_MS,
  CRAFT_IDS,
  EQUIP_SLOTS,
  ITEMS,
  MATERIAL_FAMILIES,
  RECIPES,
  RACES,
  SLOT_NAMES,
  STAT_NAMES,
  bestTool,
  countWith,
  craftLevel,
  craftLevelCap,
  craftXpToNext,
  filterRecipes,
  isMastered,
  liftedStats,
  makesCopies,
  materialSourceWords,
  practiceIsLow,
  qualityRange,
  makingWords,
  recipeName,
  recipeCraft,
  recipeTierWords,
  toolPhrase,
  toolSources,
  type Character,
  type CraftId,
  type GearKind,
  type MakeCount,
  type MaterialFamily,
  type RecipeFacts,
  type RecipeFilters,
  type Stats,
  type ToolChoice,
} from '@co-mmo/shared';
import { escapeHtml } from '../ui.ts';
import { itemIcon } from '../wished.ts';
import { itemLabel } from '../item-label.ts';
import { itemCardHtml } from '../inventory/item-card.ts';
import { trackedRecipes } from './tracked.ts';

/** Gear choices in the filter bar: the doll's slots, then tonics and tools. */
const GEAR_CHOICES: { id: GearKind; name: string }[] = [
  ...EQUIP_SLOTS.map((s) => ({ id: s as GearKind, name: SLOT_NAMES[s] })),
  { id: 'tonic', name: 'Tonic' },
  { id: 'tool', name: 'Tool' },
];

const FAMILY_NAMES: Record<MaterialFamily, string> = {
  wood: 'Wood', hide: 'Hide', fibre: 'Fibre', ore: 'Ore', plate: 'Plate', feather: 'Feather',
  herb: 'Herb', gem: 'Gem', bone: 'Bone', wishstuff: 'Wishstuff',
};

const READY_WORDS = { ready: 'You can make it now', almost: 'One thing short', locked: 'Not yet' } as const;

/** A tool chip's words: the craft's tool, or bare hands. */
function toolName(t: ToolChoice): string {
  return t === 'hands' ? 'Bare hands' : CRAFTS[t].tool;
}

/** A filter chip: pressed when on, with how many recipes it would leave. */
function chip(attr: string, value: string, words: string, on: boolean, count: number, extra = ''): string {
  return `<button type="button" class="chip${on ? ' on' : ''}${extra}" data-${attr}="${escapeHtml(value)}" aria-pressed="${on}">${escapeHtml(words)} <small>${count}</small></button>`;
}

/** The filter bar: show, tool, gear and material (the search box stays put in book.ts). */
export function filtersHtml(c: Character, all: readonly RecipeFacts[], f: RecipeFilters): string {
  const show = (['all', 'ready', 'almost'] as const).map((s) =>
    chip('show', s, { all: 'All', ready: 'Can make now', almost: 'Almost' }[s], f.show === s, countWith(all, f, { show: s }))).join('');
  // Bare hands shows only when something is made without a tool.
  const tools = ([...CRAFT_IDS, 'hands'] as ToolChoice[]).filter((t) => t !== 'hands' || all.some((r) => !r.craft)).map((t) => {
    const missing = t !== 'hands' && !bestTool(c, t);
    return chip('tool', t, toolName(t), f.tool === t, countWith(all, f, { tool: t }), missing ? ' missing' : '');
  }).join('');
  const gear = GEAR_CHOICES.filter((g) => all.some((r) => r.gear === g.id))
    .map((g) => chip('gear', g.id, g.name, f.gear === g.id, countWith(all, f, { gear: g.id }))).join('');
  return `
    <div class="filter-row"><span class="label">Show</span>${show}${sortHtml(f)}${f.tool || f.gear || f.material || f.show !== 'all' ? '<button type="button" class="clear" data-clear>Clear</button>' : ''}</div>
    <div class="filter-row"><span class="label">Tool</span>${tools}</div>
    <div class="filter-row"><span class="label">Gear</span>${gear}<label class="material"><span class="label">Material</span>${materialSelect(c, all, f)}</label></div>`;
}

/** The sort choice: ready first, or the most practice first. */
function sortHtml(f: RecipeFilters): string {
  const practice = f.sort === 'practice';
  return `<button type="button" class="chip${practice ? ' on' : ''}" data-sort="${practice ? 'ready' : 'practice'}" aria-pressed="${practice}" title="Among what you can make, the recipes that teach your craft most come first.">Best for practice</button>`;
}

/** The material picker: what is in your bag first, then every material by family. */
function materialSelect(c: Character, all: readonly RecipeFacts[], f: RecipeFilters): string {
  const used = [...new Set(all.flatMap((r) => r.materials.map((m) => m.item)))]
    .filter((id) => ITEMS[id])
    .sort((a, b) => ITEMS[a]!.name.localeCompare(ITEMS[b]!.name));
  const option = (id: string) => `<option value="${escapeHtml(id)}"${f.material === id ? ' selected' : ''}>${escapeHtml(ITEMS[id]!.name)}</option>`;
  const carried = used.filter((id) => c.inventory.some((s) => s.item === id));
  const groups = MATERIAL_FAMILIES.map((fam) => {
    const ids = used.filter((id) => ITEMS[id]!.material?.family === fam);
    return ids.length ? `<optgroup label="${FAMILY_NAMES[fam]}">${ids.map(option).join('')}</optgroup>` : '';
  }).join('');
  const others = used.filter((id) => !ITEMS[id]!.material);
  return `<select data-material aria-label="Material">
    <option value=""${f.material ? '' : ' selected'}>Any</option>
    ${carried.length ? `<optgroup label="In your bag">${carried.map(option).join('')}</optgroup>` : ''}
    ${groups}${others.length ? `<optgroup label="Other things">${others.map(option).join('')}</optgroup>` : ''}
  </select>`;
}

/** The craft skills: masteries first, each with level and cap, practice and tool. Clicking one filters by its tool. */
export function skillsHtml(c: Character, f: RecipeFilters): string {
  const crafts = [...CRAFT_IDS].sort((a, b) => Number(isMastered(c, b)) - Number(isMastered(c, a)));
  const rows = crafts.map((k) => {
    const level = craftLevel(c, k);
    const cap = craftLevelCap(c, k);
    const xp = c.crafts?.[k]?.xp ?? 0;
    const share = level >= cap ? 100 : Math.min(100, Math.round((xp / craftXpToNext(level)) * 100));
    const tool = bestTool(c, k);
    const master = isMastered(c, k);
    const toolLine = tool ? `${escapeHtml(CRAFTS[k].tool)}, tier ${tool.tier}` : `No ${escapeHtml(CRAFTS[k].tool.toLowerCase())}`;
    return `<button type="button" class="skill${f.tool === k ? ' on' : ''}" data-tool="${k}" aria-pressed="${f.tool === k}"
      title="${escapeHtml(`${CRAFTS[k].name}: level ${level} of ${cap}${level < cap ? `, ${xp} of ${craftXpToNext(level)} practice to the next` : ''}.${master ? ' You are a master.' : cap < 20 ? ' A master goes on to 20.' : ''} Click to show its recipes.`)}">
      <span class="name">${escapeHtml(CRAFTS[k].name)}${master ? ' <span class="star" aria-label="master">★</span>' : ''}</span>
      <span class="lvl">${level} / ${cap}</span>
      <span class="bar"><span style="width:${share}%"></span></span>
      <span class="tool${tool ? '' : ' missing'}">${toolLine}</span></button>`;
  }).join('');
  return `<h3>Your crafts</h3>${rows}`;
}

/** The recipe list: short rows, ready first. */
export function listHtml(shown: readonly RecipeFacts[], total: number, picked: string | undefined, sortedBy = 'ready first'): string {
  if (!shown.length) return `<h3>No recipes</h3><p class="note">Nothing matches these filters.</p><button type="button" class="quiet" data-clear>Clear the filters</button>`;
  const rows = shown.map((r) => {
    const def = ITEMS[r.recipe.result.item]!;
    return `<li><button type="button" class="recipe ${r.readiness}${r.id === picked ? ' picked' : ''}" data-pick="${escapeHtml(r.id)}" title="${READY_WORDS[r.readiness]}">
      <span class="dot" aria-label="${READY_WORDS[r.readiness]}"></span><img src="${escapeHtml(itemIcon(def))}" alt="">
      <span class="name rarity-${def.rarity ?? 'common'}">${escapeHtml(r.name)}${r.recipe.result.qty > 1 ? ` × ${r.recipe.result.qty}` : ''}</span>
      <span class="lvl">${r.craft && r.recipe.level > 1 ? `level ${r.recipe.level}` : ''}</span></button></li>`;
  }).join('');
  return `<h3>${shown.length === total ? `${total} recipes` : `${shown.length} of ${total} recipes`}, ${sortedBy}</h3><ul class="recipes">${rows}</ul>
    <p class="key"><span class="dot ready"></span>make now <span class="dot almost"></span>almost <span class="dot locked"></span>not yet</p>`;
}

/** What is being made now, as the book shows it: the recipe, how far along, and when the item under way began. */
export interface MakingView {
  recipe: string;
  done: number;
  total: MakeCount;
  ms: number;
  /** performance.now() when the item under way began. */
  since: number;
}

/** A bar that fills over the item under way, picking up where it is when redrawn. */
export function progressHtml(m: MakingView): string {
  const elapsed = Math.max(0, Math.min(m.ms, performance.now() - m.since));
  return `<span class="progress" aria-hidden="true"><span style="animation-duration:${m.ms}ms;animation-delay:-${Math.round(elapsed)}ms"></span></span>`;
}

/** The HUD line while making things: what, how many, the bar and Stop. */
export function makingBarHtml(m: MakingView): string {
  return `<span>Making <b>${escapeHtml(recipeName(m.recipe))}</b> · ${escapeHtml(makingWords(m.done, m.total))}</span>${progressHtml(m)}<button type="button" class="quiet" data-stop>Stop</button>`;
}

/** Make: how many, Make and Make all you can; while this recipe is being made, how far along and Stop. */
function makeHtml(r: RecipeFacts, count: number, making: MakingView | undefined): string {
  if (making?.recipe === r.id) {
    return `<div class="make making"><span>Making · ${escapeHtml(makingWords(making.done, making.total))}</span>${progressHtml(making)}<button type="button" class="quiet" data-stop>Stop</button></div>`;
  }
  const why = r.blockers[0]?.words;
  const off = why ? ` disabled title="${escapeHtml(why)}"` : '';
  return `<div class="make">
      <label>How many <input type="number" min="1" step="1" value="${count}" data-count aria-label="How many to make"></label>
      <button type="button" data-recipe="${escapeHtml(r.id)}"${off}>Make</button>
      <button type="button" class="quiet" data-make-all="${escapeHtml(r.id)}"${off}>Make all you can</button></div>
    <p class="note">Each one takes ${CRAFT_MS / 1000} seconds. Being hit or walking away stops it; what is made is kept.</p>`;
}

/** The chosen recipe: what it makes, its materials, what stops you, where to get the tool, the lean and Make. */
export function detailHtml(c: Character, r: RecipeFacts | undefined, lean: keyof Stats | undefined, count = 1, making?: MakingView): string {
  if (!r) return '<p class="note">Pick a recipe to see what it needs.</p>';
  const made = ITEMS[r.recipe.result.item]!;
  const craftWords = r.craft ? `${CRAFTS[r.craft].name}${r.recipe.level > 1 ? ` level ${r.recipe.level}` : ''}` : 'Anyone can make it';
  const tier = r.tier !== 'common' ? ` · ${recipeTierWords(r.tier)}` : '';
  const materials = r.materials.map((m) => {
    const from = materialSourceWords(m.item);
    return `<li class="${m.have >= m.qty ? 'have' : 'need'}">${itemLabel(m.item)}
      <span class="count">${m.have} / ${m.qty}</span>${m.stash ? `<span class="stash">+${m.stash} in your stash</span>` : ''}${from ? `<span class="from">${escapeHtml(from)}</span>` : ''}</li>`;
  }).join('');
  const stops = r.blockers.length ? `<h4>What stops you</h4><ul class="stops">${r.blockers.map((b) => `<li>${escapeHtml(b.words)}</li>`).join('')}</ul>` : '';
  const toolMissing = r.craft && r.blockers.some((b) => b.kind === 'tool');
  return `<button type="button" class="quiet back" data-back>Back to the list</button>
    <div class="item-card-inline">${itemCardHtml(c, r.recipe.result.item, { qty: r.recipe.result.qty, unmade: true })}</div>
    <p class="made-by">${escapeHtml(craftWords + tier)}${r.name !== made.name ? ` · <i>${escapeHtml(r.name)}</i>` : ''}</p>
    ${outcomeHtml(c, r)}
    <button type="button" class="link track" data-track="${escapeHtml(r.id)}">${trackedRecipes().includes(r.id) ? 'Stop tracking it' : 'Track it in the quest list'}</button>
    <h4>Materials</h4><ul class="materials">${materials}</ul>
    ${stops}
    ${toolMissing ? whereToGetHtml(c, r.craft!) : ''}
    ${made.slot ? leanLine(c, lean) : ''}
    ${makeHtml(r, count, making)}`;
}

/** What one make gives: its likely quality (gear only) and the practice it gives the craft. */
function outcomeHtml(c: Character, r: RecipeFacts): string {
  const lines: string[] = [];
  const range = makesCopies(ITEMS[r.recipe.result.item]) ? qualityRange(c, r.id) : undefined;
  if (range) lines.push(range[0] === range[1] ? `Quality ${range[0]}` : `Likely quality ${range[0]} to ${range[1]}`);
  if (r.craft) lines.push(`${r.practice} practice${practiceIsLow(c, r.id) ? ' (a quarter: it is far below your level)' : ''}`);
  return lines.length ? `<p class="outcome">${escapeHtml(lines.join(' · '))}</p>` : '';
}

/** Where to get a craft's tool: who sells it and where, the recipe that makes it, and a people's free first one. */
export function whereToGetHtml(c: Character, craft: CraftId): string {
  const s = toolSources(craft, c);
  // One line per seller, with each tier they sell and its price.
  const bySeller = new Map<string, typeof s.sellers>();
  for (const x of s.sellers) bySeller.set(x.npc, [...(bySeller.get(x.npc) ?? []), x]);
  const lines = [...bySeller.values()].map((xs) => `<li><b>${escapeHtml(xs[0]!.name)}</b>${xs[0]!.land ? ` in ${escapeHtml(xs[0]!.land)}` : ''}: ${xs
    .map((x) => `${escapeHtml(ITEMS[x.item]?.name ?? x.item)} for ${x.price} gold`).join(', ')}.</li>`);
  // One line per maker, each tool's name opening its recipe.
  const byMaker = new Map<string, typeof s.recipes>();
  for (const r of s.recipes) byMaker.set(makerOf(r.id), [...(byMaker.get(makerOf(r.id)) ?? []), r]);
  for (const [maker, rs] of byMaker) {
    lines.push(`<li>${escapeHtml(maker)} make them: ${rs.map((r) => `<button type="button" class="link" data-pick="${escapeHtml(r.id)}">${escapeHtml(ITEMS[r.item]?.name ?? r.item)}</button>`).join(', ')}.</li>`);
  }
  if (s.homeTool) lines.push('<li>Your people get their first one free when they come into the world.</li>');
  return `<h4>Where to get ${escapeHtml(toolPhrase(craft))}</h4><ul class="sources">${lines.join('') || '<li>Nobody sells one yet.</li>'}</ul>`;
}

/** Who makes a recipe, in words: "Smiths", or "Players" for bare-hand recipes. */
function makerOf(id: string): string {
  const r = RECIPES[id];
  const k = r && recipeCraft(r);
  return k ? MAKERS[k] : 'Players';
}

const MAKERS: Record<CraftId, string> = {
  woodcarving: 'Woodcarvers', leatherwork: 'Leatherworkers', tailoring: 'Tailors', smithing: 'Smiths',
  fletching: 'Fletchers', herbalism: 'Herbalists', jewellery: 'Jewellers',
};

/** The choice of which lifted attribute the gear you make leans toward (Region fashion plan). */
export function leanLine(c: Character, lean: keyof Stats | undefined): string {
  const race = c.race;
  if (!race) return '';
  const stats = liftedStats(race);
  const chosen = lean && stats.includes(lean) ? lean : stats[0];
  const buttons = stats.map((k) => `<button type="button" data-lean="${k}"${k === chosen ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"'}>${STAT_NAMES[k]}</button>`).join(' ');
  return `<p class="note lean">Gear you make carries your ${escapeHtml(RACES[race].name)} hand. Lean it toward ${buttons}</p>`;
}

/** The recipes the list shows for these filters. */
export function shownRecipes(all: readonly RecipeFacts[], f: RecipeFilters): RecipeFacts[] {
  return filterRecipes(all, f);
}
