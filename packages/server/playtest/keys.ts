// Holding a key in a playtest browser the way a real keyboard does.

import type { Page } from 'playwright';

/**
 * Holds `key` until `done` says so, or `ms` has passed. A real keyboard
 * sends the key again and again while it is held; Playwright sends it once,
 * and a single press that lands while the game is still busy loading is
 * missed for good. So the press is repeated, as a keyboard would.
 */
export async function holdKey(page: Page, key: string, done: () => boolean | Promise<boolean>, ms = 60_000): Promise<boolean> {
  const end = Date.now() + ms;
  let ok = false;
  try {
    while (Date.now() < end && !(ok = await done())) {
      await page.keyboard.down(key);
      await page.waitForTimeout(200);
    }
  } finally {
    await page.keyboard.up(key);
  }
  return ok;
}
