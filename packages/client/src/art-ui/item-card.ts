// A picture's card on the Studio's pages, kept small (egoforia, 2026-12-14:
// the old card stacked up to nine buttons and lines): the picture, its name,
// a row of badges whose words show on hover, one paint button, and a ⋯ menu
// for the rest. Its normal map, light preview and every other paint sit in
// the Inspector when the card is picked (normalHtml there, create-dock.ts).

import { queueButtonHtml } from './queue-button.ts';
import { HOLDABLE, SOURCE, type ArtItem, artState, esc, lightButton, usd } from './state.ts';

/** One badge: a short word on the card, and the full words on hover. */
interface Badge {
  text: string;
  title: string;
  kind?: 'ok' | 'bad' | 'gold';
}

/** The short name of a model: "openai/gpt-image-2" is "gpt-image-2". */
export function shortModel(model: string): string {
  return model.split('/').at(-1)!.split(':')[0]!;
}

/** True when a card needs the Owner's eye: a failed check, a stand-in, not painted yet, or older than the picture the game ships now. */
export function needsAttention(item: Pick<ArtItem, 'source' | 'standIn' | 'check' | 'shippedNewer'>): boolean {
  return item.source === 'missing' || !!item.standIn || (!!item.check && !item.check.pass) || !!item.shippedNewer;
}

/** The badges under a card's name. */
export function cardBadges(item: ArtItem, staged: boolean): Badge[] {
  const model = item.recipe?.steps.at(-1)?.model;
  const older = (item.versions?.length ?? 0) + (item.shipped ? 1 : 0);
  const isHoldable = item.place.tab === 'items' && HOLDABLE.includes(item.place.page);
  const grip = isHoldable ? artState.points[item.id]?.grip : undefined;
  const check = item.check;
  return [
    ...(model ? [{ text: shortModel(model), title: `${SOURCE[item.source]} · ${model}` }] : item.source !== 'missing' ? [{ text: item.source === 'shipped' ? 'shipped' : 'painted', title: SOURCE[item.source] }] : []),
    ...(item.reused ? [{ text: 'shared', title: `Shows the picture of ${item.reused}` }] : []),
    ...(check && check.pass ? [{ text: '✓ check', title: `Style check passed${check.tries > 1 ? ` on try ${check.tries}` : ''}`, kind: 'ok' as const }] : []),
    ...(check && !check.pass ? [{ text: '✗ check', title: `Style check not passed after ${check.tries} ${check.tries === 1 ? 'try' : 'tries'}: ${check.why ?? ''}`, kind: 'bad' as const }] : []),
    ...(item.shippedNewer ? [{ text: 'older than shipped', title: 'Painted here before the game shipped a newer picture, which this one hides. Put the shipped one back in Versions, or pick it for the batch.', kind: 'bad' as const }] : []),
    ...(item.standIn ? [{ text: 'stand-in', title: `Stand-in: ${item.standIn.name ?? item.standIn.id}`, kind: 'bad' as const }] : []),
    ...(older ? [{ text: `${older + 1} versions`, title: 'Earlier pictures are kept in Versions' }] : []),
    ...(item.normalMap ? [{ text: 'normal map', title: 'Its normal map is painted' }] : []),
    ...(isHoldable && item.url ? [grip ? { text: 'grip', title: `Grip: [${grip[0].toFixed(2)}, ${grip[1].toFixed(2)}]` } : { text: 'no grip', title: 'Grip: not found yet', kind: 'bad' as const }] : []),
    ...(staged ? [{ text: 'in queue', title: 'Waiting in the Up Next queue', kind: 'gold' as const }] : []),
  ];
}

/** A picture's card. */
export function itemHtml(item: ArtItem): string {
  const picture = item.url ? `<img src="${esc(item.url)}" alt="" loading="lazy">` : '<span class="ph">?</span>';
  const tags = [
    item.fashionStyle ? `<span class="tag-pill">${esc(item.fashionStyle)}</span>` : '',
    item.slot ? `<span class="tag-pill">${esc(item.slot)}</span>` : '',
    item.category === 'boss-unique' ? '<span class="tag-pill unique-pill">Boss Unique</span>' : '',
    item.category === 'craft-tool' ? '<span class="tag-pill">Craft Tool</span>' : '',
  ].filter(Boolean).join(' ');
  const entry = item.repaintable
    ? { kind: 'paint' as const, targetId: item.id, label: `${item.source === 'missing' || item.standIn ? 'Paint' : 'Repaint'} ${item.name}`, category: item.place.page, estimateUsd: item.estimateUsd }
    : undefined;
  const staged = !!entry && !!artState.upNext?.items.some((i) => i.kind === 'paint' && i.targetId === item.id && i.status === 'staged');
  const badges = cardBadges(item, staged).map((b) => `<span class="badge${b.kind ? ` ${b.kind}` : ''}" title="${esc(b.title)}">${esc(b.text)}</span>`).join('');
  const paint = item.repaintable
    ? `<button type="button" class="card-paint" data-art-review="${esc(JSON.stringify({ what: 'paint', asset: item.id }))}" data-note="${item.takesNote ? 'yes' : ''}">${item.source === 'missing' ? 'Paint' : item.standIn ? 'Paint its own' : 'Paint again'} · ${usd(item.estimateUsd)}</button>`
    : item.why ? `<small>${esc(item.why)}</small>` : '';
  const isHoldable = item.place.tab === 'items' && HOLDABLE.includes(item.place.page);
  const more = [
    entry ? queueButtonHtml(entry, 'Add to queue') : '',
    item.source !== 'missing' ? `<button type="button" class="quiet" data-art-versions="${esc(item.id)}">${(item.versions?.length ?? 0) + (item.shipped ? 1 : 0) ? 'Versions' : 'What made it'}</button>` : '',
    isHoldable && item.url && !artState.points[item.id]?.grip ? `<button type="button" class="quiet" data-hands-find="${esc(JSON.stringify({ ids: [item.id] }))}">Find grip</button>` : '',
  ].filter(Boolean).join('');
  const menu = more ? `<details class="card-more"><summary aria-label="More for ${esc(item.name)}" title="More">⋯</summary><div class="card-menu">${more}</div></details>` : '';
  const classes = ['art-item', item.source, item.standIn ? 'standin' : '', item.check && !item.check.pass ? 'flagged' : '', needsAttention(item) ? 'needs' : ''].filter(Boolean).join(' ');
  return `<figure class="${classes}" data-asset-card="${esc(item.id)}">${picture}<figcaption><b class="card-name">${esc(item.name)}</b>${tags ? ` ${tags}` : ''}<div class="badges">${badges}</div><div class="card-actions">${paint}${menu}</div></figcaption></figure>`;
}

/** Its normal map, for the Inspector: worked out by the game or painted, with buttons to see it, light it, paint one or go back. */
export function normalHtml(item: ArtItem): string {
  if (!item.normalPaintable) return '';
  const paint = `<button type="button" class="quiet" data-art-review="${esc(JSON.stringify({ what: 'normal', asset: item.id }))}">${item.normalMap ? 'Paint the normal map again' : 'Paint a normal map'} · about ${usd(item.estimateUsd)}</button>`;
  const back = item.normalMap ? `<button type="button" class="quiet" data-normal-drop="${esc(item.id)}">Use the worked-out map</button>` : '';
  const look = item.normalMap
    ? `<a href="${esc(item.normalMap)}" target="_blank" rel="noopener"><img class="normal-map" src="${esc(item.normalMap)}" alt="Its painted normal map" loading="lazy"></a>`
    : item.url ? `<button type="button" class="quiet" data-normal-show="${esc(item.url)}">Show the worked-out map</button>` : '';
  const light = item.url ? lightButton(item.url, item.normalMap, false) : '';
  return `<div class="normal">${look}<small>${item.normalMap ? 'Normal map: painted' : 'Normal map: worked out by the game, free'}</small><div class="card-actions">${light}${paint}${back}</div></div>`;
}

/** The Inspector's Normal map section for a picked picture, or nothing. */
export function normalPanelHtml(item: ArtItem | undefined): string {
  const body = item ? normalHtml(item) : '';
  return body ? `<h2 class="dock-title">Normal map and light</h2>${body}` : '';
}
