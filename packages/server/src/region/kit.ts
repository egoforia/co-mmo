import {
  ITEM_REACH,
  ITEM_USE_MS,
  goldOf,
  ABILITIES,
  ITEMS,
  RECIPES,
  shopOf,
  buy,
  craft,
  crafted,
  shopMade,
  copyWords,
  bindOnWear,
  CRAFTS,
  MAX_CRAFT_LEVEL,
  craftLevel,
  isCraft,
  master,
  practise,
  type CraftId,
  equip,
  readScroll,
  sell,
  spendPoint,
  STAT_NAMES,
  train,
  unequip,
  TALK_RANGE,
  itemCount,
  isTonic,
  canAct,
  takenWords,
  keyWords,
  setHotbar,
  BELT_KEYS,
  beltPut,
  beltTake,
  beltUse,
  type BeltMessage,
  NPC_NAMES,
  npcName,
  takeItem,
  type EquipSlot,
  type ShopMessage,
  type Stats,
} from '@co-mmo/shared';
import type { PlayerState, RegionState } from './state.ts';
import { takeTonic, wouldWaste } from './drinks.ts';
import type { Townsperson } from '../townsfolk.ts';

/** What a shopkeeper is called in lines about trading: the game's way for its own people ("the Cactus Elder"), else the name they were given. */
const called = (n: Townsperson) => (Object.hasOwn(NPC_NAMES, n.id) ? npcName(n.id) : n.name);

/**
 * The Adventurer's kit: wearing gear, using items and scrolls, crafting,
 * and shops (buying, selling and lessons).
 */
export class Kit {
  constructor(
    private readonly s: RegionState,
  ) {}

  /** Wears an item from the bag, or takes off what is in a slot. */
  wear(p: PlayerState, item?: string, slot?: EquipSlot): void {
    if (item) {
      // A unique piece binds to whoever first wears it.
      const was = ITEMS[item];
      const why = equip(p.character, item, (id) => bindOnWear(p.character, id));
      if (why) return this.s.notice(p, why);
      const bound = was?.unique && !was.copy?.bound && was.copy;
      this.s.notice(p, `You put on the ${was!.name}.${bound ? ' It binds to you.' : ''}`);
      this.s.credit(item, p, 'equip');
    } else if (slot && !unequip(p.character, slot)) {
      return;
    }
    p.dirty = true;
  }

  /** Places a free attribute point; the server checks there is one to place. */
  placePoint(p: PlayerState, stat: keyof Stats): void {
    const why = spendPoint(p.character, stat);
    if (why) return this.s.notice(p, why);
    this.s.notice(p, `${STAT_NAMES[stat]} rises to ${p.character.stats[stat]}.`);
    p.dirty = true;
  }

  /** Arranges keys 1 to 6 from the spellbook; the server checks every ability is known. */
  arrangeHotbar(p: PlayerState, slots: string[]): void {
    const why = setHotbar(p.character, slots);
    if (why) return this.s.notice(p, why);
    p.dirty = true;
  }

  /** The belt's pouch (rpg/belt.ts): put a bag stack on a key, take one back, or take a tonic from it. */
  belt(p: PlayerState, m: BeltMessage): void {
    if (m.action === 'use') {
      const stack = p.character.belt[m.key];
      if (!stack) return this.s.notice(p, `Nothing is on your belt's ${BELT_KEYS[m.key]} key.`);
      // Gear is never on the belt; worn things go through the bag.
      return this.useItem(p, stack.item, m.target, m.key);
    }
    const why = m.action === 'put' ? beltPut(p.character, m.from, m.key) : beltTake(p.character, m.key);
    if (why) return this.s.notice(p, why);
    p.dirty = true;
  }

  /**
   * Makes a recipe from what is in the bag; the craft grows and the tool may
   * wear out. False (and the player told why) when it can't be made. Players
   * make things through region/making.ts, which takes CRAFT_MS for each.
   */
  craft(p: PlayerState, recipe: string, lean?: keyof Stats): boolean {
    const before = new Set(p.character.inventory.map((s) => s.item));
    const why = craft(p.character, recipe, crafted(p.character, p.info.name, recipe, this.s.random, lean));
    if (why) {
      this.s.notice(p, why);
      return false;
    }
    const r = RECIPES[recipe]!;
    this.s.ownedSince(p, before, 'crafted');
    // A crafted piece of gear says how well it came out.
    const copy = p.character.inventory.find((s) => !before.has(s.item) && ITEMS[s.item]?.copy);
    const done = practise(p.character, recipe, this.s.random);
    const grew = done.craft && done.level ? ` Your ${CRAFTS[done.craft].name} rises to level ${done.level}.` : '';
    const broke = done.broke ? ` Your ${done.broke} wore out.` : '';
    this.s.notice(p, `You made ${r.result.qty > 1 ? `${r.result.qty} × ` : 'a '}${ITEMS[r.result.item]!.name}.${copy ? ` ${copyWords(ITEMS[copy.item])}` : ''}${grew}${broke}`);
    this.s.credit(recipe, p, 'craft');
    p.dirty = true;
    return true;
  }

  /** Taking up a mastery, or changing one, with the craft's master. */
  private master(p: PlayerState, m: ShopMessage, keeper: Townsperson): void {
    const ch = p.character;
    if (!isCraft(m.id) || (m.replace !== undefined && !isCraft(m.replace))) return;
    const replace = m.replace as CraftId | undefined;
    const why = master(ch, keeper, m.id, replace);
    if (why) return this.s.notice(p, why);
    this.s.notice(p, `${called(keeper)} names you a master of ${CRAFTS[m.id].name}. You can now rise to level ${MAX_CRAFT_LEVEL} and work the rarest materials.${replace ? ` Your ${CRAFTS[replace].name} drops back to level ${craftLevel(ch, replace)}.` : ''}`);
    p.dirty = true;
  }

  /** Buying, selling and lessons, only while standing by the shopkeeper. */
  shop(p: PlayerState, m: ShopMessage): void {
    const keeper = this.s.townsfolk.find((n) => n.id === m.npc);
    if (!keeper || !shopOf(keeper) || keeper.floor !== p.floor || Math.hypot(keeper.x - p.x, keeper.y - p.y) > TALK_RANGE + 1) {
      return this.s.notice(p, `Walk up to ${keeper?.name ?? npcName(m.npc)} to trade.`);
    }
    if (m.action === 'master') return this.master(p, m, keeper);
    const ch = p.character;
    const before = goldOf(ch);
    const held = new Set(ch.inventory.map((s) => s.item));
    const why = m.action === 'buy' ? buy(ch, keeper, m.id, shopMade(called(keeper), this.s.random, m.npc)) : m.action === 'sell' ? sell(ch, keeper, m.id, m.qty ?? 1) : train(ch, keeper, m.id);
    if (why) return this.s.notice(p, why);
    if (m.action === 'buy') this.s.ownedSince(p, held, 'bought');
    const name = m.action === 'learn' ? ABILITIES[m.id]!.name : ITEMS[m.id]?.name ?? m.id;
    this.s.notice(p, m.action === 'buy'
      ? `You bought a ${name} for ${before - goldOf(ch)} gold.`
      : m.action === 'sell'
        ? `You sold ${m.qty && m.qty > 1 ? `${m.qty} × ` : 'a '}${name} for ${goldOf(ch) - before} gold.`
        : `${called(keeper)} teaches you ${name}. ${keyWords(ch, m.id)}`);
    p.dirty = true;
  }

  /**
   * Uses a thing from the bag, or with `key` from that belt key:
   * wears gear, reads a scroll, drinks a potion, or tells scripted rules.
   */
  useItem(p: PlayerState, item: string, target?: string, key?: number): void {
    const def = ITEMS[item];
    const ch = p.character;
    const has = key === undefined ? itemCount(ch, item) > 0 : ch.belt[key]?.item === item;
    if (!def || !has || ch.hp <= 0) return;
    // Two a second at most, however fast the keys go.
    const now = this.s.now();
    if (p.lastUse !== undefined && now - p.lastUse < ITEM_USE_MS) return;
    // Stunned means no acting: no drinking your way out of it, for yourself or a friend.
    if (isTonic(def) && !canAct(p, now)) return this.s.notice(p, 'You are Stunned and cannot act.');
    p.lastUse = now;
    if (target !== undefined && target !== p.info.id) return this.useOn(p, item, target, key);
    if (def.slot) return this.wear(p, item);
    if (def.teaches) {
      const why = readScroll(ch, item, () => (key === undefined ? takeItem(ch, item) : beltUse(ch, key)));
      if (why) return this.s.notice(p, why);
      this.s.notice(p, `You read the scroll and learn ${ABILITIES[def.teaches]!.name}. ${keyWords(ch, def.teaches)}`);
      this.s.credit(item, p, 'learn');
      p.dirty = true;
      return;
    }
    // Items without a built-in use are for scripted rules (a fishing rod).
    if (!isTonic(def)) {
      if (def.kind !== 'book') {
        this.s.hooks.event?.('use', p.info.id, { item });
        this.s.credit(item, p, 'use');
      }
      return;
    }
    const why = wouldWaste(this.s, p, def);
    if (why) return this.s.notice(p, why);
    this.spend(p, item, key);
    takeTonic(this.s, p, def);
    this.s.notice(p, takenWords(def));
    this.s.credit(item, p, 'use');
  }

  /** Gives a tonic to another player close by, who takes it at once (combat decisions, step 4). */
  private useOn(p: PlayerState, item: string, target: string, key?: number): void {
    const def = ITEMS[item]!;
    if (!isTonic(def)) return this.s.notice(p, `You can only use a ${def.name} yourself.`);
    const m = this.s.players.get(target);
    if (!m || m.floor !== p.floor || Math.hypot(m.x - p.x, m.y - p.y) > ITEM_REACH) return this.s.notice(p, 'Step closer to them first.');
    if (m.character.hp <= 0) return this.s.notice(p, `${m.info.name} has fallen. A ${def.name} cannot help them now.`);
    const why = wouldWaste(this.s, m, def, m.info.name);
    if (why) return this.s.notice(p, why);
    this.spend(p, item, key);
    takeTonic(this.s, m, def);
    this.s.notice(p, `You give ${m.info.name} a ${def.name}.`);
    this.s.notice(m, `${p.info.name} gives you a ${def.name}.`);
    this.s.credit(item, p, 'use');
    p.dirty = true;
  }

  /** Takes one used tonic away: from the belt key it came from, else from the bag. */
  private spend(p: PlayerState, item: string, key: number | undefined): void {
    if (key === undefined) takeItem(p.character, item);
    else beltUse(p.character, key);
    p.dirty = true;
  }
}
