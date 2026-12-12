import { BELT_KEYS, ITEMS, beltCount, beltKey, type Character } from '@co-mmo/shared';
import { isEditing, isTyping } from '../ui.ts';

// The belt's keys (docs/inventory.md, The belt): Q, R and F take the tonic
// each points at from the bag, and Shift with one gives it to the player
// you have picked. The server checks the bag, the reach and the use cap.

/** What the belt's keys need from the rest of the game. */
export interface BeltKeyActions {
  /** The character as last sent by the server. */
  character(): Character | null;
  /** Take or give an item, as a click in the bag does. */
  use(item: string, target?: string): void;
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
    const c = actions.character();
    if (i === undefined || !c) return;
    e.preventDefault();
    const target = e.shiftKey ? actions.playerTarget() : undefined;
    const words = beltPress(c, i, e.shiftKey, target);
    if (words) return actions.say(words);
    actions.use(c.belt[i]!, target);
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

/** Why pressing belt key `i` does nothing, in words, or undefined when it sends the tonic. */
export function beltPress(c: Character, i: number, shift: boolean, target: string | undefined): string | undefined {
  const id = c.belt[i];
  if (!id || !ITEMS[id]) return `Nothing is on your belt's ${BELT_KEYS[i]} key. Open your bag (I) and put a tonic on it.`;
  if (beltCount(c, i) === 0) return `You have no ${ITEMS[id].name} left.`;
  if (shift && !target) return 'Pick a player first, then Shift and the belt key gives them the tonic.';
  return undefined;
}
