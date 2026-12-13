import { BELT_KEYS, ITEMS, beltKey, type BeltMessage, type Character } from '@co-mmo/shared';
import { isEditing, isTyping } from '../ui.ts';

// The belt's keys (docs/inventory.md, The belt): Q, R and F use the thing in
// that pocket of the belt's pouch, and Shift with one gives a tonic to the
// player you picked. The server checks the pouch, the reach and the use cap.

/** What the belt's keys need from the rest of the game. */
export interface BeltKeyActions {
  /** The character as last sent by the server. */
  character(): Character | null;
  send(m: BeltMessage): void;
  /** The player picked as target, if any. */
  playerTarget(): string | undefined;
  /** A line in the player's log. */
  say(text: string): void;
}

/** Listens for Q, R and F (and Shift with them) while playing. */
export function listenForBeltKeys(actions: BeltKeyActions): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping() || isEditing()) return;
    const i = beltKey(e.code);
    if (i === undefined || !actions.character()) return;
    e.preventDefault();
    pressBelt(actions, i, e.shiftKey);
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

/** Belt key `i` pressed (or its pocket clicked): uses what is there, or with Shift gives it to the picked player. */
export function pressBelt(actions: BeltKeyActions, i: number, shift: boolean): void {
  const c = actions.character();
  if (!c) return;
  const target = shift ? actions.playerTarget() : undefined;
  const words = beltPress(c, i, shift, target);
  if (words) return actions.say(words);
  actions.send({ t: 'belt', action: 'use', key: i, ...(target ? { target } : {}) });
}

/** Why pressing belt key `i` does nothing, in words, or undefined when it is sent. */
export function beltPress(c: Character, i: number, shift: boolean, target: string | undefined): string | undefined {
  const s = c.belt[i];
  if (!s || !ITEMS[s.item]) return `Nothing is on your belt's ${BELT_KEYS[i]} key. Open your bag (I) and put something on it.`;
  if (shift && !target) return 'Pick a player first, then Shift and the belt key gives them the tonic.';
  return undefined;
}
