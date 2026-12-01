import {
  goldOf,
  skillName,
  ABILITIES,
  HOTBAR_SIZE,
  GOLD,
  ITEMS,
  SHOPS,
  bonusText,
  itemCount,
  sellPrice,
  CRAFTS,
  MASTERY_CHANGE_GOLD,
  MAX_MASTERIES,
  isMastered,
  type CraftId,
  type Stats,
  type ShopDef,
  type ShopMessage,
  type Character,
  type MakeCount,
  type MakingMessage,
  type InventorySlot,
  type TradeActionMessage,
  type TradeOffer,
  type TradeRequestMessage,
  type TradeView,
} from '@co-mmo/shared';
import { PRESS_KEPT_MS, type SkillCast } from './held-strike.ts';
import { ReadiedSkill, readyKey } from './readied-skill.ts';
import { SpellbookUi } from './spellbook-ui.ts';
import { escapeHtml } from './ui.ts';
import { itemIcon } from './wished.ts';
import { itemLabel } from './item-label.ts';
import { CraftingBook } from './crafting/book.ts';

export { itemLabel };

const $ = (id: string) => document.getElementById(id)!;

export interface KitActions {
  ability(id: string): void;
  /** Pointing at a skill's key shows the tiles it would cover; none when the pointer leaves. */
  aim?(id: string | undefined): void;
  /** Arrange keys 1 to 6: an ability id per key, or '' for none. */
  hotbar(slots: string[]): void;
  /** Make a recipe `count` times; `lean` is which of the maker's people's two lifted attributes gets the larger share. */
  craft(recipe: string, lean?: keyof Stats, count?: MakeCount): void;
  /** Stop making things. */
  stopMaking(): void;
  shop(action: ShopMessage['action'], npc: string, id: string, qty?: number, replace?: string): void;
  trade(message: TradeActionMessage): void;
  /** The shared stash as last seen, for the Crafting book's counts. */
  stash?(): readonly InventorySlot[];
  /** True while typing in chat, so keys are not shortcuts. */
  typing(): boolean;
  /** A line in the player's log. */
  say?(text: string): void;
}

/**
 * The Adventurer's kit on screen: the ability bar (keys 1 to 6, arranged in
 * the spellbook, K), the crafting book (C), shop and trainer windows, and
 * trading with players.
 */
export class KitUi {
  private character: Character;
  private energy: number;
  /** When each ability is ready again, by performance.now(). */
  private readonly readyAt = new Map<string, number>();
  private shopNpc: { id: string; name: string; shop?: ShopDef } | null = null;
  private trade: TradeView | null = null;
  private timer: number | undefined;
  private readonly spellbook: SpellbookUi;
  /** The Crafting book (C), in crafting/book.ts. */
  private readonly book: CraftingBook;
  /** The skill readied with Ctrl or Shift and its key, cast by the next Space (readied-skill.ts). */
  private readonly readied: ReadiedSkill;

  constructor(character: Character, private readonly actions: KitActions) {
    this.character = character;
    this.energy = character.energy;
    this.spellbook = new SpellbookUi(character, (slots) => actions.hotbar(slots));
    this.book = new CraftingBook($('crafting'), character, actions);
    // A readied skill shows its tiles on the ground until it is cast.
    this.readied = new ReadiedSkill((id) => {
      this.renderBar();
      actions.aim?.(id);
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
    $('abilities').addEventListener('click', (e) => {
      const id = (e.target as HTMLElement).closest<HTMLElement>('[data-ability]')?.dataset.ability;
      if ((e.target as HTMLElement).closest('[data-open-book]')) this.spellbook.toggle(true);
      (e.target as HTMLElement).closest('button')?.blur();
      if (id && (e.ctrlKey || e.shiftKey)) this.readied.toggle(id);
      else if (id) this.use(id);
    });
    $('abilities').addEventListener('pointerover', (e) => {
      actions.aim?.((e.target as HTMLElement).closest<HTMLElement>('[data-ability]')?.dataset.ability ?? this.readied.current);
    });
    $('abilities').addEventListener('pointerleave', () => actions.aim?.(this.readied.current));
    $('keys').addEventListener('click', (e) => {
      const open = (e.target as HTMLElement).closest<HTMLElement>('[data-open]')?.dataset.open;
      if (open === 'crafting') this.toggleCrafting(true);
      if (open === 'spellbook') this.spellbook.toggle(true);
    });
    $('shop').addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      const button = target.closest<HTMLElement>('[data-action]');
      if (button && this.shopNpc) {
        const qty = button.dataset.qty ? Number(button.dataset.qty) : undefined;
        actions.shop(button.dataset.action as ShopMessage['action'], this.shopNpc.id, button.dataset.id!, qty, button.dataset.replace);
      }
      if (target.closest('[data-close]')) this.closeShop();
    });
    $('trade').addEventListener('click', (e) => this.onTradeClick(e));
    $('trade').addEventListener('change', (e) => {
      const input = e.target as HTMLInputElement;
      if (input.name === 'gold' && this.trade) this.offer({ ...this.trade.mine, gold: Math.max(0, Math.floor(Number(input.value) || 0)) });
    });
    $('trade-request').addEventListener('click', (e) => {
      const answer = (e.target as HTMLElement).dataset.answer as 'accept' | 'decline' | undefined;
      if (!answer) return;
      actions.trade({ t: 'trade', action: answer });
      $('trade-request').hidden = true;
    });
    this.render();
  }

  setCharacter(character: Character): void {
    this.character = character;
    this.energy = character.energy;
    this.spellbook.setCharacter(character);
    this.book.setCharacter(character);
    this.render();
  }

  setEnergy(energy: number): void {
    if (energy === this.energy) return;
    this.energy = energy;
    this.renderBar();
  }

  /** The server says an ability is resting. */
  cooldown(ability: string, seconds: number): void {
    this.readyAt.set(ability, performance.now() + seconds * 1000);
    this.renderBar();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => {
      this.renderBar();
      if ([...this.readyAt.values()].every((t) => t <= performance.now())) clearInterval(this.timer);
    }, 200);
  }

  openShop(npc: { id: string; name: string; shop?: ShopDef }): void {
    this.shopNpc = npc;
    $('shop').hidden = false;
    this.renderShop();
  }

  toggleCrafting(open?: boolean): void {
    this.book.toggle(open);
  }

  /** Opens the Crafting book on the recipes that use `item` (the bag's "What can I make with this?"). */
  craftWith(item: string): void {
    this.book.openWith({ material: item });
  }

  /** The server says what is being made, or that making stopped. */
  making(m: MakingMessage): void {
    this.book.making(m);
  }

  tradeRequested(m: TradeRequestMessage): void {
    const el = $('trade-request');
    el.innerHTML = `<p><b>${escapeHtml(m.from.name)}</b> wants to trade with you.</p>
      <button type="button" data-answer="accept">Trade</button> <button type="button" class="quiet" data-answer="decline">No thanks</button>`;
    el.hidden = false;
  }

  showTrade(view: TradeView | null): void {
    this.trade = view;
    $('trade').hidden = !view;
    if (view) $('trade-request').hidden = true;
    this.renderTrade();
  }

  /** Redraws open windows, e.g. when wished things change. */
  refresh(): void {
    this.render();
  }

  private onKey(e: KeyboardEvent): void {
    if (this.actions.typing()) return;
    const ready = readyKey(e);
    if (ready) {
      // Ctrl + a number would switch the browser's tab.
      e.preventDefault();
      const id = this.character.hotbar[ready - 1];
      if (id && ABILITIES[id]) this.readied.toggle(id);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const n = Number(e.key);
    if (n >= 1 && n <= HOTBAR_SIZE) {
      // The key as the bar shows it: an ability whose wish is switched off does nothing.
      const id = this.character.hotbar[n - 1];
      if (id && ABILITIES[id]) this.use(id);
    } else if (e.key.toLowerCase() === 'c') {
      this.toggleCrafting();
    } else if (e.key.toLowerCase() === 'k') {
      this.spellbook.toggle();
    } else if (e.key === 'Escape') {
      this.readied.clear();
      this.book.toggle(false);
      this.spellbook.toggle(false);
      this.closeShop();
    }
  }

  /** Casts a skill now; one that will be ready within PRESS_KEPT_MS is sent too, and the server keeps it until then. */
  private use(id: string): void {
    if (this.restMs(id) > PRESS_KEPT_MS) return;
    this.actions.ability(id);
  }

  /** How long a skill still rests, ms. */
  private restMs(id: string): number {
    return Math.max(0, (this.readyAt.get(id) ?? 0) - performance.now());
  }

  /** The readied skill for the next Space (held-strike.ts), or none. A skill taken off the hotbar is put down. */
  readiedCast(): SkillCast | undefined {
    const id = this.readied.current;
    if (!id) return undefined;
    const a = ABILITIES[id];
    if (!a || !this.character.hotbar.includes(id)) {
      this.readied.clear();
      return undefined;
    }
    return {
      restMs: this.restMs(id),
      cast: () => {
        if (this.energy < a.energy) {
          this.actions.say?.(`Not enough Energy for ${skillName(this.character, id)}.`);
          return false;
        }
        this.readied.clear();
        this.actions.ability(id);
        return true;
      },
    };
  }

  /** Space came up while the readied skill still rested: says how long is left. */
  readiedTooEarly(restMs: number): void {
    const id = this.readied.current;
    if (!id) return;
    const seconds = Math.max(1, Math.ceil(restMs / 1000));
    this.actions.say?.(`${skillName(this.character, id)} is ready in ${seconds} second${seconds === 1 ? '' : 's'}.`);
  }

  /** Puts the readied skill down (falling, or opening the world editor). */
  clearReadied(): void {
    this.readied.clear();
  }

  private closeShop(): void {
    $('shop').hidden = true;
    this.shopNpc = null;
  }

  private render(): void {
    this.renderBar();
    this.book.refresh();
    if (!$('shop').hidden) this.renderShop();
    if (!$('trade').hidden) this.renderTrade();
  }

  private renderBar(): void {
    const keys = Array.from({ length: HOTBAR_SIZE }, (_, i) => this.character.hotbar[i] ?? '');
    const bar = $('abilities');
    bar.hidden = !keys.some((id) => id && ABILITIES[id]);
    const now = performance.now();
    bar.innerHTML = keys
      .map((id, i) => {
        const a = id ? ABILITIES[id] : undefined;
        if (!a) return `<button type="button" class="empty" data-open-book title="An empty key. Open your spellbook (K) to put a skill here."><kbd>${i + 1}</kbd></button>`;
        const wait = Math.max(0, (this.readyAt.get(id) ?? 0) - now) / 1000;
        const low = this.energy < a.energy;
        // A Calling Wish may have renamed it (calling-wish.ts).
        const name = skillName(this.character, id);
        const readied = this.readied.current === id;
        const tip = `${name}: ${a.description} Costs ${a.energy} Energy, rests ${a.cooldown} s.${readied ? ' Readied: Space casts it.' : ' Ctrl or Shift + its key readies it for Space.'}`;
        return `<button type="button" data-ability="${escapeHtml(id)}" class="${low ? 'low' : ''}${wait ? ' resting' : ''}${readied ? ' readied' : ''}"
          ${readied ? 'aria-pressed="true" ' : ''}title="${escapeHtml(tip)}">
          <kbd>${i + 1}</kbd> ${escapeHtml(name)}${wait ? `<span class="wait">${Math.ceil(wait)}</span>` : ''}</button>`;
      })
      .join('');
  }

  /** What a master offers: taking up their craft, or changing a mastery for it. */
  private masteryRows(crafts: CraftId[]): string[] {
    const c = this.character;
    const held = c.masteries ?? [];
    return crafts.map((k) => {
      const name = escapeHtml(CRAFTS[k].name);
      const info = `<span class="info">Rise past level 10 in ${name}, work the rarest materials and make the finest pieces.</span>`;
      if (isMastered(c, k)) return `<li><b>${name}</b>${info}<button type="button" disabled>You are a master</button></li>`;
      if (held.length < MAX_MASTERIES) return `<li><b>${name}</b>${info}<button type="button" data-action="master" data-id="${k}">Become a master</button></li>`;
      return `<li><b>${name}</b>${info}${held.map((old) => `<button type="button" data-action="master" data-id="${k}" data-replace="${old}"${goldOf(c) < MASTERY_CHANGE_GOLD ? ' disabled' : ''}
        title="${escapeHtml(`Your ${CRAFTS[old].name} drops back to level 10.`)}">Give up ${escapeHtml(CRAFTS[old].name)} · ${MASTERY_CHANGE_GOLD} gold</button>`).join('')}</li>`;
    });
  }

  private renderShop(): void {
    const npc = this.shopNpc;
    const shop = npc && (npc.shop ?? SHOPS[npc.id]);
    if (!npc || !shop) return;
    const c = this.character;
    const sells = shop.sells.filter((s) => ITEMS[s.item]).map((s) => {
      const def = ITEMS[s.item]!;
      const bonus = bonusText(def.bonus);
      return `<li data-card="${escapeHtml(s.item)}">${itemLabel(s.item)}<span class="info">${escapeHtml(bonus || def.description)}</span>
        <button type="button" data-action="buy" data-id="${escapeHtml(s.item)}"${goldOf(c) < s.price ? ' disabled' : ''}>Buy · ${s.price} gold</button></li>`;
    });
    const teaches = shop.teaches.filter((t) => ABILITIES[t.ability]).map((t) => {
      const a = ABILITIES[t.ability]!;
      const known = c.abilities.includes(t.ability);
      return `<li><b>${escapeHtml(a.name)}</b><span class="info">${escapeHtml(a.description)} ${a.energy} Energy.</span>
        <button type="button" data-action="learn" data-id="${escapeHtml(t.ability)}"${known || goldOf(c) < t.price ? ' disabled' : ''}>${known ? 'Known' : `Learn · ${t.price} gold`}</button></li>`;
    });
    const buys = shop.buys
      ? c.inventory.filter((s) => sellPrice(s.item) > 0).map((s) => {
        const price = sellPrice(s.item);
        return `<li data-card="${escapeHtml(s.item)}" data-card-qty="${s.qty}">${itemLabel(s.item)}${s.qty > 1 ? ` × ${s.qty}` : ''}<span class="info">${price} gold each</span>
          <button type="button" data-action="sell" data-id="${escapeHtml(s.item)}">Sell one</button>
          ${s.qty > 1 ? `<button type="button" class="quiet" data-action="sell" data-id="${escapeHtml(s.item)}" data-qty="${s.qty}">Sell all</button>` : ''}</li>`;
      })
      : [];
    $('shop').innerHTML = `
      <h2>${escapeHtml(npc.name)} <small>${goldOf(c)} gold</small> <button type="button" class="close" data-close aria-label="Close">×</button></h2>
      ${sells.length ? `<h3>For sale</h3><ul class="rows">${sells.join('')}</ul>` : ''}
      ${teaches.length ? `<h3>Lessons</h3><ul class="rows">${teaches.join('')}</ul>` : ''}
      ${shop.masters?.length ? `<h3>Mastery</h3><ul class="rows">${this.masteryRows(shop.masters).join('')}</ul>` : ''}
      ${shop.buys ? `<h3>Sell your things</h3>${buys.length ? `<ul class="rows">${buys.join('')}</ul>` : '<p class="note">Nothing to sell. Worn gear must be taken off first.</p>'}` : ''}`;
  }

  private onTradeClick(e: Event): void {
    const target = e.target as HTMLElement;
    const t = this.trade;
    if (!t) return;
    const add = target.closest<HTMLElement>('[data-add]')?.dataset.add;
    const remove = target.closest<HTMLElement>('[data-remove]')?.dataset.remove;
    if (add) {
      this.offerOne(add);
    } else if (remove) {
      this.offer({ ...t.mine, items: t.mine.items.filter((s) => s.item !== remove) });
    } else if (target.closest('[data-confirm]')) {
      this.actions.trade({ t: 'trade', action: 'confirm' });
    } else if (target.closest('[data-cancel]')) {
      this.actions.trade({ t: 'trade', action: 'cancel' });
    }
  }

  /**
   * Shift-click in the docked bag (inventory refactor, step 8): sells one to
   * the open shop, or adds one to your side of the open trade. False when
   * neither window is open or it takes no such thing.
   */
  fromBag(item: string): boolean {
    const shop = this.shopNpc && !$('shop').hidden ? (this.shopNpc.shop ?? SHOPS[this.shopNpc.id]) : undefined;
    if (shop?.buys && sellPrice(item) > 0) {
      this.actions.shop('sell', this.shopNpc!.id, item);
      return true;
    }
    return this.offerOne(item);
  }

  /** Adds one more of `item` to your side of the open trade; false when no trade is open or it can't be traded. */
  private offerOne(item: string): boolean {
    const t = this.trade;
    if (!t || ITEMS[item]?.bound || item === GOLD) return false;
    const items = t.mine.items.map((s) => ({ ...s }));
    const slot = items.find((s) => s.item === item);
    if (slot) slot.qty = Math.min(slot.qty + 1, itemCount(this.character, item));
    else items.push({ item, qty: 1 });
    this.offer({ ...t.mine, items });
    return true;
  }

  private offer(offer: TradeOffer): void {
    this.actions.trade({ t: 'trade', action: 'offer', offer });
  }

  private renderTrade(): void {
    const t = this.trade;
    if (!t) return;
    const list = (o: TradeOffer, mine: boolean) => `
      <ul class="rows">${o.items.map((s) => `<li>${itemLabel(s.item)} × ${s.qty}${mine ? ` <button type="button" class="quiet" data-remove="${escapeHtml(s.item)}">Take back</button>` : ''}</li>`).join('') || '<li class="note">Nothing yet.</li>'}</ul>
      ${mine ? `<label>Gold <input name="gold" type="number" min="0" max="${goldOf(this.character)}" value="${o.gold}"></label>` : `<p><b>${o.gold}</b> gold</p>`}`;
    const bag = this.character.inventory
      .filter((s) => !ITEMS[s.item]?.bound && ITEMS[s.item])
      .map((s) => `<button type="button" class="slot" data-add="${escapeHtml(s.item)}" title="Add one to your side">
        <img src="${escapeHtml(itemIcon(ITEMS[s.item]!))}" alt="">${s.qty > 1 ? `<span class="qty">${s.qty}</span>` : ''}
        <span class="name">${escapeHtml(ITEMS[s.item]!.name)}</span><span class="hint">Add one</span></button>`)
      .join('');
    $('trade').innerHTML = `
      <h2>Trading with ${escapeHtml(t.with.name)}</h2>
      <div class="sides">
        <section><h3>You give ${t.myConfirm ? '<span class="ok">✓ agreed</span>' : ''}</h3>${list(t.mine, true)}</section>
        <section><h3>${escapeHtml(t.with.name)} gives ${t.theirConfirm ? '<span class="ok">✓ agreed</span>' : ''}</h3>${list(t.theirs, false)}</section>
      </div>
      <h3>Your bag</h3>
      <div class="slots">${bag || '<p class="note">Nothing you can trade.</p>'}</div>
      <p class="note">Any change clears both agreements. The swap happens when you both agree.</p>
      <div class="buttons"><button type="button" data-confirm${t.myConfirm ? ' disabled' : ''}>${t.myConfirm ? `Waiting for ${escapeHtml(t.with.name)}` : 'Agree'}</button>
      <button type="button" class="quiet" data-cancel>Call it off</button></div>`;
  }
}
