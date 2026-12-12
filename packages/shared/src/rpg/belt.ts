// The quick-use belt (docs/inventory.md, The belt): three keys, Q, R and F,
// each pointing at a kind of tonic in the bag. The belt holds nothing
// itself: the tonics stay in the bag, take its slots and drop with it, and a
// belt key drinks from the first stack of its tonic. Drinking still goes
// through the server's `use`, with its two-a-second cap.

import type { Character } from './character.ts';
import { isTonic } from './drinks.ts';
import { ITEMS } from './items.ts';

/** How many tonics a belt points at. */
export const BELT_SIZE = 3;
/** The belt's keys, by where they sit on the keyboard (KeyboardEvent.code), so they work on any layout. */
export const BELT_CODES: readonly string[] = ['KeyQ', 'KeyR', 'KeyF'];
/** The belt's keys as players read them. */
export const BELT_KEYS: readonly string[] = ['Q', 'R', 'F'];

/** True when the item may go on the belt: something taken for its effect. */
export function canBelt(item: string): boolean {
  return isTonic(ITEMS[item]);
}

/**
 * Points the belt's keys at tonics: an item id per key, or '' for none. A
 * tonic may sit on one key only. Returns why not, in words, or undefined when done.
 */
export function setBelt(c: Character, slots: readonly string[]): string | undefined {
  if (slots.length > BELT_SIZE) return `Only ${BELT_SIZE} tonics fit on your belt.`;
  const placed = slots.filter((s) => s);
  if (new Set(placed).size !== placed.length) return 'Each tonic can sit on one belt key only.';
  if (!placed.every(canBelt)) return 'Only tonics go on your belt: things you drink, eat or burn.';
  c.belt = Array.from({ length: BELT_SIZE }, (_, i) => slots[i] ?? '');
  return undefined;
}

/** A saved belt made whole: three keys, each a tonic that still exists or ''. */
export function loadBelt(saved: unknown): string[] {
  const list = Array.isArray(saved) ? saved : [];
  return Array.from({ length: BELT_SIZE }, (_, i) => {
    const id: unknown = list[i];
    return typeof id === 'string' && canBelt(id) ? id : '';
  });
}

/** How many of the tonic on belt key `i` the bag holds, every stack counted. */
export function beltCount(c: Pick<Character, 'inventory' | 'belt'>, i: number): number {
  const id = c.belt[i];
  return id ? c.inventory.reduce((n, s) => n + (s.item === id ? s.qty : 0), 0) : 0;
}

/** The belt key (0 to 2) a key press asks for, by where the key sits; undefined for any other key. */
export function beltKey(code: string): number | undefined {
  const i = BELT_CODES.indexOf(code);
  return i < 0 ? undefined : i;
}
