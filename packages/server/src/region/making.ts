import { CRAFT_MS, CRAFT_STAY, ITEMS, RECIPES, bestTool, cannotCraft, recipeCraft, type MakeCount, type Stats } from '@co-mmo/shared';
import type { Kit } from './kit.ts';
import type { PlayerState, RegionState } from './state.ts';

/** What a player is making (region/making.ts): the recipe, how many, and the item under way. */
export interface MakingState {
  recipe: string;
  lean?: keyof Stats;
  total: MakeCount;
  done: number;
  /** When the item under way started and is done. */
  started: number;
  until: number;
  /** Where they stood when they began; walking off stops it. */
  x: number;
  y: number;
  floor: number;
  tool?: string;
}

/**
 * Making things (Crafting book v2): each item takes CRAFT_MS, one after
 * another, as many as asked or as the bag allows. Each one is checked and
 * made by the kit's own craft, so materials, practice and tool wear are as
 * before. A hit, a fall, a walk away, running out or Stop ends it; what
 * was made is kept.
 */
export class Making {
  constructor(private readonly s: RegionState, private readonly kit: Kit) {}

  /** Starts making `count` of `recipe`; says why when not even one can be made. */
  start(p: PlayerState, recipe: string, lean: keyof Stats | undefined, count: MakeCount = 1): void {
    if (p.character.hp <= 0) return;
    if (p.gathering) return this.s.notice(p, 'Finish gathering first.');
    const why = cannotCraft(p.character, recipe);
    if (why) return this.s.notice(p, why);
    if (p.making) this.stop(p);
    const now = this.s.now();
    const craft = recipeCraft(RECIPES[recipe]!);
    const tool = craft ? bestTool(p.character, craft)?.id : undefined;
    p.making = { recipe, ...(lean ? { lean } : {}), total: count, done: 0, started: now, until: now + CRAFT_MS, x: p.x, y: p.y, floor: p.floor, ...(tool ? { tool } : {}) };
    this.send(p);
  }

  /** Stops making, telling the player why when there are words. */
  stop(p: PlayerState, words?: string): void {
    if (!p.making) return;
    delete p.making;
    p.conn.send({ t: 'making' });
    if (words) this.s.notice(p, words);
  }

  /** Finishes items that are done, starts the next, and stops what a hit, a fall or a walk away cut short. */
  tick(now: number): void {
    for (const p of this.s.players.values()) {
      const m = p.making;
      if (!m) continue;
      const name = ITEMS[RECIPES[m.recipe]?.result.item ?? '']?.name ?? 'it';
      if (p.character.hp <= 0 || p.floor !== m.floor || Math.hypot(p.x - m.x, p.y - m.y) > CRAFT_STAY) {
        this.stop(p, `You stop making ${name}.${this.madeWords(m)}`);
      } else if (p.lastHurt > m.started) {
        this.stop(p, `You were hit and stopped making ${name}.${this.madeWords(m)}`);
      } else if (now >= m.until) {
        this.finishOne(p, m, now);
      }
    }
  }

  private finishOne(p: PlayerState, m: MakingState, now: number): void {
    // The kit makes it with every check, and says so; a refusal there stops the run.
    if (!this.kit.craft(p, m.recipe, m.lean)) return this.stop(p);
    m.done++;
    if (m.total !== 'all' && m.done >= m.total) return this.stop(p);
    const why = cannotCraft(p.character, m.recipe);
    if (why) return this.stop(p, `${m.total === 'all' ? `You made ${m.done}. ` : ''}${why}`);
    m.started = now;
    m.until = now + CRAFT_MS;
    // A tool that wore out on the last one may leave a lesser one in hand.
    const craft = recipeCraft(RECIPES[m.recipe]!);
    m.tool = craft ? bestTool(p.character, craft)?.id : undefined;
    this.send(p);
  }

  private madeWords(m: MakingState): string {
    return m.done ? ` You made ${m.done}.` : '';
  }

  private send(p: PlayerState): void {
    const m = p.making!;
    p.conn.send({ t: 'making', recipe: m.recipe, ...(m.tool ? { tool: m.tool } : {}), ms: m.until - m.started, done: m.done, total: m.total });
  }
}
