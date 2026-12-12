// The quick-use belt (docs/inventory.md, The belt): a pouch of three
// stacks of usable things (tonics, scrolls, tools) outside the bag, one on each of the keys Q, R and F.
// They do not take bag slots; the pouch has its own 15% chance to drop when
// its wearer falls (death.ts). Taking one still goes through the server's
// use, with its two-a-second cap.

import { addItem } from './bag.ts';
import { MAX_STACK, type Character, type InventorySlot } from './character.ts';
import { ITEMS } from './items.ts';

/** How many stacks the belt holds. */
export const BELT_SIZE = 3;
/** The belt's keys, by where they sit on the keyboard (KeyboardEvent.code), so they work on any layout. */
export const BELT_CODES: readonly string[] = ['KeyQ', 'KeyR', 'KeyF'];
/** The belt's keys as players read them. */
export const BELT_KEYS: readonly string[] = ['Q', 'R', 'F'];

/** One belt key's stack, or null when it is empty. */
export type BeltSlot = InventorySlot | null;

/** Kinds of things that go on the belt: those with a use of their own (egoforia, 2026-12-12: anything usable). Gear is worn, not used. */
const BELT_KINDS: readonly string[] = ['consumable', 'scroll', 'tool'];

/** True when the item may go on the belt: a tonic, a scroll, or a tool or other thing a wish gives a use. */
export function canBelt(item: string): boolean {
  const def = ITEMS[item];
  return !!def && !def.bound && BELT_KINDS.includes(def.kind);
}

/** An empty belt. */
export function emptyBelt(): BeltSlot[] {
  return Array<BeltSlot>(BELT_SIZE).fill(null);
}

/**
 * Moves the bag's stack at `from` onto belt key `key`: onto an empty key, or
 * onto the same tonic up to a full stack (the rest stays in the bag); a
 * different tonic there swaps into the bag's place. Returns why not, in words.
 */
export function beltPut(c: Character, from: number, key: number): string | undefined {
  const stack = c.inventory[from];
  if (!stack || key < 0 || key >= BELT_SIZE) return 'That is not there any more.';
  if (!canBelt(stack.item)) return 'Only things you use go on your belt: tonics, scrolls and tools, not gear or materials.';
  const there = c.belt[key] ?? null;
  if (there && there.item === stack.item) {
    const n = Math.min(stack.qty, MAX_STACK - there.qty);
    if (n <= 0) return 'That belt key is full.';
    there.qty += n;
    stack.qty -= n;
    if (stack.qty === 0) c.inventory.splice(from, 1);
    return undefined;
  }
  c.belt[key] = { ...stack };
  if (there) c.inventory[from] = there;
  else c.inventory.splice(from, 1);
  return undefined;
}

/** Moves belt key `key`'s stack back into the bag, as much as fits. Returns why not, in words. */
export function beltTake(c: Character, key: number): string | undefined {
  const there = c.belt[key];
  if (!there) return 'That belt key is empty.';
  const n = addItem(c, there.item, there.qty);
  there.qty -= n;
  if (there.qty === 0) c.belt[key] = null;
  return there.qty > 0 ? 'Your bag is full.' : undefined;
}

/** Takes one tonic off belt key `key` (it was used); false when there is none. */
export function beltUse(c: Character, key: number): boolean {
  const there = c.belt[key];
  if (!there || there.qty <= 0) return false;
  there.qty -= 1;
  if (there.qty === 0) c.belt[key] = null;
  return true;
}

/**
 * A saved belt made whole: three keys, each a stack of a tonic that still
 * exists, or null. A belt saved as item ids (before it was a pouch) held
 * nothing, so it comes back empty.
 */
export function loadBelt(saved: unknown): BeltSlot[] {
  const list: unknown[] = Array.isArray(saved) ? saved : [];
  return Array.from({ length: BELT_SIZE }, (_, i) => {
    const s = list[i] as Partial<InventorySlot> | null | undefined;
    return s && typeof s === 'object' && typeof s.item === 'string' && canBelt(s.item) && Number.isInteger(s.qty) && s.qty! > 0
      ? { item: s.item, qty: Math.min(s.qty!, MAX_STACK) }
      : null;
  });
}

/** How many belt key `key` holds. */
export function beltCount(c: Pick<Character, 'belt'>, key: number): number {
  return c.belt[key]?.qty ?? 0;
}

/** The belt key (0 to 2) a key press asks for, by where the key sits; undefined for any other key. */
export function beltKey(code: string): number | undefined {
  const i = BELT_CODES.indexOf(code);
  return i < 0 ? undefined : i;
}
