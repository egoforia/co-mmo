// Shots of the Sanctum's old bell tower (shared world/bell-tower.ts): from the
// road outside, and opened up on each of its three floors.

import type { Page } from 'playwright';
import type { RegionMap } from '@co-mmo/shared';
import type { Shot } from './list.ts';

const STYLE = 'sanctum-bell-tower';

/** A spot by the tower: `dx`, `dy` tiles from its doorway, on a floor. */
const byTower = (dx: number, dy: number, floor = 0) => (map: RegionMap) => {
  const b = map.buildings.find((x) => x.style === STYLE);
  if (!b) throw new Error('There is no bell tower here.');
  return { x: b.door.x + 1 + dx, y: b.door.y + 0.5 + dy, floor };
};

/** Draws the camera back and up, so the whole tower fits the screen. */
const stepBack = async (page: Page) => {
  await page.evaluate(() => {
    const { game } = window as unknown as { game: { scene: { getScene(key: string): { cameras: { main: { scrollY: number; setZoom(zoom: number): void; stopFollow(): void } } } } } };
    const camera = game.scene.getScene('world').cameras.main;
    camera.stopFollow();
    camera.setZoom(0.35);
    camera.scrollY -= 740;
  });
};

export const BELL_TOWER_SHOTS: Shot[] = [
  {
    name: 'bell-tower-outside',
    about: 'The Sanctum\'s old bell tower from the road, out of reach of its cutaway: the shape and paint of its first picture.',
    region: 'sanctum',
    hideUi: true,
    at: byTower(0, 8),
    open: stepBack,
    mustSee: ['a tall slate tower with pale corner stones, ivy up its left corner and a buttress on its right wall', 'a pointed doorway with a lit lantern, where the road meets it', 'the broken, roofless belfry with a big green bell showing through its arches and its fallen corner'],
  },
  {
    name: 'bell-tower-ground',
    about: 'Inside the bell tower\'s ground floor, the hall, its near walls cut low.',
    region: 'sanctum',
    hideUi: true,
    at: byTower(0, -2),
    mustSee: ['the hall\'s floor inside tall far walls, the near walls cut low', 'a flight of stairs up in the north-west corner'],
  },
  {
    name: 'bell-tower-ringers-floor',
    about: 'The ringers\' floor, the bell tower\'s first floor, from the top of the stairs.',
    region: 'sanctum',
    hideUi: true,
    at: byTower(-2, -4, 1),
    mustSee: ['the first floor open, with no roof over it', 'the head of the stairs from the hall and a second flight on up'],
  },
  {
    name: 'bell-tower-belfry',
    about: 'The belfry at the top of the bell tower, with the bell rack hung along its north wall.',
    region: 'sanctum',
    hideUi: true,
    at: byTower(0, -3, 2),
    mustSee: ['the belfry open, the bell rack with its bells standing along the far wall', 'the far walls standing whole, as every kit house\'s upper floors are drawn', 'nothing of the floors below in front of it'],
  },
];
