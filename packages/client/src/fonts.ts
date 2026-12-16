// The game's three typefaces (set B, chosen by the Owner on 2026-12-15),
// shipped in public/fonts/ and declared in style.css. Phaser draws names and
// numbers onto the canvas once, with whatever font is ready at that moment,
// so the world waits for these before it draws anything.

/** Titles and names over heads: carved capitals. */
export const DISPLAY_FONT = '"Marcellus SC", "Palatino Linotype", Georgia, serif';
/** What people say, lore and the Bible. */
export const STORY_FONT = 'Spectral, Georgia, "Times New Roman", serif';
/** The HUD, chat, windows and combat numbers. */
export const UI_FONT = '"Source Sans 3", system-ui, sans-serif';

/** The faces Phaser text uses, loaded before the world starts. */
const CANVAS_FACES = ['16px "Marcellus SC"', '600 16px "Source Sans 3"', '700 16px "Source Sans 3"'];

/**
 * Resolves once the canvas faces have loaded, or after `waitMs` at most: a
 * slow or failed font must never keep a player out of the world.
 */
export function fontsReady(waitMs = 3000): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const loaded = Promise.all(CANVAS_FACES.map((f) => document.fonts.load(f))).then(() => undefined, () => undefined);
  return Promise.race([loaded, new Promise<void>((done) => setTimeout(done, waitMs))]);
}
