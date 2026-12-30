// Shots of the Sanctum's old bell tower (shared world/bell-tower.ts): from the
// road outside, and opened up on each of its three floors; and the High
// Cathedral's upper floor, the other one drawn in its house's own cutaway.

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

/** At the top of the cathedral's way up to a floor. */
const upInCathedral = (floor: number) => (map: RegionMap) => {
  const b = map.buildings.find((x) => x.style === 'sanctum-cathedral');
  const way = b && map.stairways.find((w) => w.upper === floor && w.x >= b.x && w.x < b.x + b.width && w.y >= b.y && w.y < b.y + b.height);
  if (!way) throw new Error('There is no way up in the cathedral here.');
  return { ...way.top, floor };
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
    mustSee: ['the first floor inside tall slate walls like the hall\'s, its near walls cut low', 'the tower\'s painted walls going on down under it', 'the head of the stairs from the hall and a second flight on up'],
  },
  {
    name: 'bell-tower-belfry',
    about: 'The belfry at the top of the bell tower, with the big bell hung in the middle.',
    region: 'sanctum',
    hideUi: true,
    at: byTower(1.5, -3, 2),
    mustSee: ['the big green bell hanging from its beam in the middle of the floor', 'an arch open in each far wall, under the broken battlements', 'the tower\'s painted walls going on down under it', 'nothing of the floors below in front of it'],
  },
  {
    name: 'sanctum-cathedral-upper-floor',
    about: 'The High Cathedral\'s first floor, in its house\'s own cutaway like the ground floor.',
    region: 'sanctum',
    hideUi: true,
    at: upInCathedral(1),
    mustSee: ['the first floor inside tall painted far walls with windows, its near walls cut low', 'the furniture and stairs standing on its floor', 'the cathedral\'s painted outside going on down under it'],
  },
  {
    name: 'sanctum-cathedral-high-belfry',
    about: 'The High Cathedral\'s second floor, an open terrace standing as high as its house\'s storeys.',
    region: 'sanctum',
    hideUi: true,
    at: upInCathedral(2),
    open: stepBack,
    mustSee: ['the terrace standing over the cathedral, whose two storeys below it are whole', 'the player on the terrace\'s floor'],
  },
];
