// The talk window: what someone near you says when you press E, with their
// quest offer, their shop and, at a Path mentor, the Paths to choose.
// The server says everything (region/quests.ts, a `dialogue` message); this
// only draws it and sends the player's choice back.
import type { DialogueMessage, ShopDef } from '@co-mmo/shared';
import { pathChoicesHtml } from '../path-ui.ts';
import { escapeHtml } from '../ui.ts';
import { artSrc } from '../wished.ts';

/** What the talk window asks of the game when the player picks something. */
export interface DialogueActions {
  accept(quest: string): void;
  choosePath(npc: string, path: string): void;
  openShop(npc: { id: string; name: string; shop?: ShopDef }): void;
}

/** The talk window (#dialogue). */
export class DialogueBox {
  /** The shop of the person last spoken to, when the world editor gave them one. */
  private wares: ShopDef | undefined;

  constructor(
    private readonly el: HTMLElement,
    private readonly actions: DialogueActions,
  ) {
    el.addEventListener('click', (e) => this.onClick(e));
  }

  /** Whether the window is showing. */
  get open(): boolean {
    return !this.el.hidden;
  }

  /** Shows what someone says. */
  show(d: DialogueMessage): void {
    this.wares = d.wares;
    const paragraphs = d.text.split('\n\n').map((p) => `<p>${escapeHtml(p)}</p>`).join('');
    const shop = d.shop ? `<button type="button" data-shop="${escapeHtml(d.npc.id)}" data-name="${escapeHtml(d.npc.name)}">Trade</button>` : '';
    const offer = d.offer
      ? `<div class="offer"><b>${escapeHtml(d.offer.title)}</b><span>Reward: ${escapeHtml(d.offer.reward)}</span></div>
         <div class="buttons"><button type="button" data-accept="${escapeHtml(d.offer.quest)}">Accept</button>${shop}<button type="button" class="quiet" data-close>Not now</button></div>`
      : `<div class="buttons">${shop}<button type="button" class="quiet" data-close>Goodbye</button></div>`;
    this.el.innerHTML = `
      <img src="${escapeHtml(artSrc(d.npc.asset))}" alt="">
      <div class="words"><h3>${escapeHtml(d.npc.name)}</h3>${paragraphs}${d.paths?.length ? pathChoicesHtml(d.npc.id, d.paths) : ''}${offer}</div>`;
    this.el.hidden = false;
  }

  /** Ends the talk. */
  close(): void {
    this.el.hidden = true;
  }

  private onClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const quest = target.closest<HTMLElement>('[data-accept]')?.dataset.accept;
    if (quest) this.actions.accept(quest);
    const path = target.closest<HTMLElement>('[data-path]');
    if (path) this.actions.choosePath(path.dataset.npc!, path.dataset.path!);
    const shop = target.closest<HTMLElement>('[data-shop]');
    if (shop) this.actions.openShop({ id: shop.dataset.shop!, name: shop.dataset.name ?? '', ...(this.wares ? { shop: this.wares } : {}) });
    if (quest || shop || path || target.closest('[data-close]')) this.close();
  }
}
