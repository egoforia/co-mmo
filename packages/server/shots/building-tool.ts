import type { Page } from 'playwright';
import type { Shot } from './list.ts';

// Shots of the world editor's Building tool, used with the mouse as an
// editor would: a building drawn, a storey on it, a stroke half made.

type Tile = [x: number, y: number];
/** The part of the running game these shots read: where a tile is on the screen. */
interface World {
  currentMap: unknown;
  tileCorners(map: unknown, x: number, y: number): { x: number; y: number }[];
  cameras: { main: { worldView: { x: number; y: number }; zoom: number } };
}

/** The middle of a tile, on the floor shown, on the screen. */
const spot = (page: Page, tile: Tile) => page.evaluate(([x, y]) => {
  const world = (window as unknown as { game: { scene: { getScene(key: string): World } } }).game.scene.getScene('world');
  const [a, , c] = world.tileCorners(world.currentMap, x, y);
  const { worldView: view, zoom } = world.cameras.main;
  return { x: ((a!.x + c!.x) / 2 - view.x) * zoom, y: ((a!.y + c!.y) / 2 - view.y) * zoom };
}, tile);

/** Presses on a tile and drags to another, and lets go unless told to hold. */
async function stroke(page: Page, from: Tile, to: Tile, hold = false): Promise<void> {
  const [a, b] = [await spot(page, from), await spot(page, to)];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2);
  await page.mouse.move(b.x, b.y);
  if (hold) return;
  await page.mouse.up();
  await page.waitForFunction(() => !document.querySelector('#editor')?.textContent?.includes('Saving…'));
  await page.waitForTimeout(1500);
}

/** Opens the editor on its Building tool, zoomed right out. */
async function openTool(page: Page): Promise<void> {
  await page.click('#edit-world-button');
  await page.waitForSelector('#editor:not([hidden])');
  await page.click('#editor [data-group="build"]');
  await page.click('#editor [data-tool="tile-building"]');
  await page.mouse.move(600, 450);
  for (let i = 0; i < 2; i++) await page.mouse.wheel(0, 200);
  await page.waitForTimeout(1000);
}

const part = (page: Page, id: string) => page.selectOption('#editor select[name="part"]', id);

const base = { region: 'arch-testbed', at: () => ({ x: 138.5, y: 138.5 }), built: true } as const;

export const BUILDING_TOOL_SHOTS: Shot[] = [
  {
    ...base,
    name: 'editor-building-stroke',
    about: 'The Building tool adding an arm to a house just drawn with it, the pointer still held.',
    open: async (page) => {
      await openTool(page);
      await stroke(page, [129, 132], [134, 136]);
      await part(page, 'add');
      await stroke(page, [135, 134], [138, 136], true);
      await page.waitForTimeout(500);
    },
    mustSee: ['the house drawn a moment ago, opened up so its floor shows', 'the tiles of the stroke outlined beside it, and thin lines along the walls the whole house will have', 'the panel with Draw set to More of a storey and a line on how to draw it', 'the status strip saying it fits'],
  },
  {
    ...base,
    name: 'editor-building-storey',
    about: 'A house drawn with the Building tool, with a bigger second storey drawn on the floor above it.',
    open: async (page) => {
      await openTool(page);
      await stroke(page, [129, 132], [133, 136]);
      await part(page, 'add');
      await page.click('#editor [data-floor-step="1"]');
      await page.waitForTimeout(500);
      await stroke(page, [129, 132], [138, 136]);
      await page.waitForTimeout(1500);
    },
    mustSee: ['the second storey over the first and reaching out east of it', 'pillars holding up the far end', 'the floor stepper on floor 1'],
  },
  {
    ...base,
    name: 'editor-building-tower',
    about: 'A house drawn with the Building tool, one tower on its near corner and the outline of the next on another.',
    open: async (page) => {
      await openTool(page);
      await stroke(page, [129, 131], [135, 136]);
      await part(page, 'tower');
      await stroke(page, [135, 136], [135, 136]);
      await page.waitForTimeout(1500);
      await stroke(page, [129, 131], [129, 131], true);
      await page.waitForTimeout(500);
    },
    mustSee: ['a round tower on the near corner, cut low with the walls beside it', 'the outline of a second tower round the far corner', 'the panel with the tower\'s shape, width, top and height'],
  },
];
