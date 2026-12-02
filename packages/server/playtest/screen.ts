// Where a land's tile is on a playtest browser's page, worked out by the game
// itself, so a test clicks the right tile whatever the camera's zoom.

import type { Page } from 'playwright';

/** Where a tile's middle is on the page, on the land and floor the scene shows. */
export async function tileOnScreen(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator('#game canvas').boundingBox())!;
  const at = await page.evaluate(([tx, ty]) => {
    // The scene is on the window for playtests (main.ts).
    const scene = (window as unknown as { scene: { currentMap: unknown; tileCorners(m: unknown, x: number, y: number): { x: number; y: number }[]; cameras: { main: { worldView: { x: number; y: number }; zoom: number } } } }).scene;
    const corners = scene.tileCorners(scene.currentMap, tx!, ty!);
    const cam = scene.cameras.main;
    const mid = corners.reduce((a, c) => ({ x: a.x + c.x / 4, y: a.y + c.y / 4 }), { x: 0, y: 0 });
    return { x: (mid.x - cam.worldView.x) * cam.zoom, y: (mid.y - cam.worldView.y) * cam.zoom };
  }, [x, y]);
  return { x: box.x + at.x, y: box.y + at.y };
}
