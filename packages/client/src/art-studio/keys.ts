// The Studio's keys. 1 to 5 open the workspaces, / searches the assets, Esc
// puts the selected asset down, W A S D and the arrows step a picture being
// placed along the isometric grid (grid-move.ts: a quarter tile, Shift a whole
// tile, Alt one pixel), C centres it on its tiles, B chooses the tiles it
// blocks and Ctrl Z steps back. H opens a walker's hand workbench on its page,
// and ? lists every key (KEY_LIST).

import type { GridStep } from './grid-move.ts';

/** What a key press does in the Studio, if anything. */
export type StudioKey = { workspace: number } | { search: true } | { deselect: true } | { step: GridStep } | { undo: true } | { centre: true } | { hitbox: true } | { hands: true } | { help: true };

/** Each moving key: its way along the grid as the game walks ([east, south]), and straight across the screen. */
const MOVES: Record<string, { grid: [number, number]; screen: [number, number] }> = {
  arrowup: { grid: [0, -1], screen: [0, -1] },
  w: { grid: [0, -1], screen: [0, -1] },
  arrowdown: { grid: [0, 1], screen: [0, 1] },
  s: { grid: [0, 1], screen: [0, 1] },
  arrowleft: { grid: [-1, 0], screen: [-1, 0] },
  a: { grid: [-1, 0], screen: [-1, 0] },
  arrowright: { grid: [1, 0], screen: [1, 0] },
  d: { grid: [1, 0], screen: [1, 0] },
};

/** Every Studio key and what it does, for the ? list. */
export const KEY_LIST: readonly [string, string][] = [
  ['1 to 5', 'Open a workspace: Paint, Animate, Place, Sound, Queue'],
  ['/', 'Search the assets'],
  ['Esc', 'Put the selected asset down'],
  ['W A S D or arrows', 'Move the picture a quarter tile along the grid (Place)'],
  ['Shift + W A S D', 'Move it a whole tile'],
  ['Alt + W A S D', 'Move it one pixel straight across the screen'],
  ['Drag the picture', 'Move it freely; hold Shift to land on the grid\'s quarter marks'],
  ['C', 'Centre it on its tiles'],
  ['B', 'Choose the tiles it blocks'],
  ['Ctrl Z', 'Step back'],
  ['H', 'Open a walker\'s hands and gear'],
  ['?', 'Show this list'],
];

/** The Studio's meaning of a key press; nothing while typing, and only the moving keys with Alt held. */
export function studioKey(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey'> & { shiftKey?: boolean; code?: string }, typing: boolean): StudioKey | undefined {
  if (typing) return undefined;
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z' && !e.shiftKey) return { undo: true };
  if (e.ctrlKey || e.metaKey) return undefined;
  // With Alt held a Mac types a symbol (Alt W is ∑), so the key's place on the keyboard names it.
  const letter = e.altKey && e.code?.startsWith('Key') ? e.code.slice(3) : e.key;
  const move = MOVES[letter.toLowerCase()];
  if (move) return { step: { ...move, size: e.altKey ? 'pixel' : e.shiftKey ? 'tile' : 'quarter' } };
  if (e.altKey) return undefined;
  if (e.key === '?') return { help: true };
  if (/^[1-5]$/.test(e.key)) return { workspace: Number(e.key) };
  if (e.key === '/') return { search: true };
  if (e.key === 'c' || e.key === 'C') return { centre: true };
  if (e.key === 'b' || e.key === 'B') return { hitbox: true };
  if (e.key === 'h' || e.key === 'H') return { hands: true };
  if (e.key === 'Escape') return { deselect: true };
  return undefined;
}

/** True when the focus is somewhere keys type into. */
export function typingIn(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'submit', 'range'].includes(el.type);
  return (el as HTMLElement).isContentEditable;
}
