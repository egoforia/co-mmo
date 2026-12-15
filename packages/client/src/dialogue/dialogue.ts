// The talk window: what someone near you says when you press E, as pages
// of words with numbered choices under them (pages.ts). The server says
// everything (region/quests.ts, a `dialogue` message); this draws it and
// sends the player's choice back. Number keys pick while it is open, Esc
// always ends the talk.
import { TALK_RANGE, type DialogueMessage, type NpcState, type ShopDef } from '@co-mmo/shared';
import { escapeHtml } from '../ui.ts';
import { artSrc } from '../wished.ts';
import { choiceKey, dialoguePages, type Choice, type DialoguePage } from './pages.ts';

/** What the talk window asks of the game when the player picks something. */
export interface DialogueActions {
  accept(quest: string): void;
  choosePath(npc: string, path: string): void;
  openShop(npc: { id: string; name: string; shop?: ShopDef }): void;
  /** Asks the person one of their questions; the answer comes back as a new talk. */
  askNpc(npc: string, topic: string): void;
  /** True while typing in chat, so number keys are words, not choices. */
  typing(): boolean;
}

/** The talk window (#dialogue). */
export class DialogueBox {
  private talk: DialogueMessage | undefined;
  private pages: Record<string, DialoguePage> = {};
  private page = 'main';
  /** The highlighted choice, for Up, Down and Enter. */
  private selected = 0;

  constructor(
    private readonly el: HTMLElement,
    private readonly actions: DialogueActions,
  ) {
    el.addEventListener('click', (e) => {
      const index = (e.target as HTMLElement).closest<HTMLElement>('[data-choice]')?.dataset.choice;
      if (index !== undefined) this.pick(Number(index));
    });
    // Capturing first, so number keys pick here instead of readying skills.
    window.addEventListener('keydown', (e) => this.onKey(e), true);
  }

  /** Whether the window is showing. */
  get open(): boolean {
    return !this.el.hidden;
  }

  /** Ends the talk when the speaker is out of talking range (or gone from view). */
  follow(npcs: readonly NpcState[], me: { x: number; y: number }): void {
    if (!this.open || !this.talk) return;
    const npc = npcs.find((n) => n.id === this.talk!.npc.id);
    if (!npc || Math.hypot(npc.x - me.x, npc.y - me.y) > TALK_RANGE + 1) this.close();
  }

  /** Shows what someone says, from the first page. */
  show(d: DialogueMessage): void {
    this.talk = d;
    this.pages = dialoguePages(d);
    this.go('main');
    this.el.hidden = false;
  }

  /** Ends the talk. */
  close(): void {
    this.el.hidden = true;
  }

  private go(page: string): void {
    this.page = this.pages[page] ? page : 'main';
    this.selected = 0;
    this.render();
  }

  private get choices(): Choice[] {
    return this.pages[this.page]?.choices ?? [];
  }

  private pick(index: number): void {
    const choice = this.choices[index];
    const d = this.talk;
    if (!choice || !d) return;
    const a = choice.action;
    if (a.kind === 'page') return this.go(a.page);
    // The answer comes back from the server as the next talk; the window stays open.
    if (a.kind === 'ask') return this.actions.askNpc(d.npc.id, a.topic);
    if (a.kind === 'accept') this.actions.accept(a.quest);
    if (a.kind === 'path') this.actions.choosePath(d.npc.id, a.path);
    if (a.kind === 'shop') this.actions.openShop({ id: d.npc.id, name: d.npc.name, ...(d.wares ? { shop: d.wares } : {}) });
    this.close();
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.open || this.actions.typing() || e.ctrlKey || e.metaKey || e.altKey) return;
    const n = Number(e.key);
    if (e.key === 'Escape') this.close();
    else if (Number.isInteger(n) && n >= 1 && n <= 9) {
      const choices = this.choices;
      // Goodbye has Esc, so the numbers count the other choices.
      if (n - 1 < choices.length && choices[n - 1]!.action.kind !== 'close') this.pick(n - 1);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const count = this.choices.length;
      this.selected = (this.selected + (e.key === 'ArrowDown' ? 1 : count - 1)) % count;
      this.render();
    } else if (e.key === 'Enter') this.pick(this.selected);
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  private render(): void {
    const d = this.talk!;
    const page = this.pages[this.page]!;
    const rows = page.choices.map((c, i) => `
      <li><button type="button" data-choice="${i}" class="${[c.quiet ? 'quiet' : '', i === this.selected ? 'on' : ''].join(' ').trim()}">
        <span class="k">${choiceKey(c, i)}</span><span class="say">${escapeHtml(c.label)}</span><span class="tag${c.fresh ? ' fresh' : ''}">${c.tag ? escapeHtml(c.tag) : ''}</span>
      </button></li>`).join('');
    this.el.innerHTML = `
      <div class="portrait"><img src="${escapeHtml(artSrc(d.npc.asset))}" alt=""></div>
      <div class="words">
        <h3 class="who">${escapeHtml(d.npc.name)}</h3>
        ${page.role ? `<p class="role">${escapeHtml(page.role)}</p>` : ''}
        ${page.doing ? `<p class="doing">${escapeHtml(page.doing)}</p>` : ''}
        ${page.said.map((p) => `<p class="said">${escapeHtml(p)}</p>`).join('')}
        ${page.note ? `<p class="note">${escapeHtml(page.note)}</p>` : ''}
      </div>
      <ol class="choices">${rows}</ol>`;
  }
}
