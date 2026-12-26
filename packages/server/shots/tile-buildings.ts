// Shots of buildings drawn tile by tile, laid with the world editor's own
// edits on the testbed's open ground: from outside, opened up on each floor,
// round a courtyard, and lifted on pillars.

import type { Page } from 'playwright';
import { spacedWindows, withTowers, type PlanEdge, type PlanTile, type RegionMap, type StoreyPlan, type WorldEditDraft } from '@co-mmo/shared';
import type { Shot } from './list.ts';

/** The north-west corner of a stretch of open ground on the testbed. */
const [X, Y] = [130, 130];

const rect = (x: number, y: number, w: number, h: number): PlanTile[] => Array.from({ length: w * h }, (_, i): PlanTile => [X + x + (i % w), Y + y + Math.floor(i / w)]);

/** A storey with windows wherever its walls have room for them. */
const storey = (tiles: PlanTile[], doors: PlanEdge[] = [], pillars: PlanTile[] = []): StoreyPlan => ({ tiles, doors, windows: spacedWindows(tiles, doors), pillars });

/** Worked out only when a shot is taken: this list is also read on older commits, to compare with (docs/screenshots.md). */
const lay = (style: string, storeys: () => StoreyPlan[]) => (_map: RegionMap): WorldEditDraft[] => [{ kind: 'tile-building', style, storeys: storeys() }];

/** A house round three sides of a yard, with a second storey over its back. */
const uHouse = (style: string) => lay(style, () => [
  storey([...rect(0, 0, 4, 9), ...rect(4, 0, 6, 4), ...rect(10, 0, 4, 9)], [[X + 6, Y + 3, 'south']]),
  storey(rect(0, 0, 14, 4)),
]);

/** A room below and a bigger one above it, held up by two pillars. */
const lifted = (style: string) => lay(style, () => [
  storey(rect(0, 0, 5, 6), [[X + 1, Y + 5, 'south']], [[X + 7, Y + 1], [X + 7, Y + 5]]),
  storey(rect(0, 0, 8, 7)),
]);

/** Four wings round a courtyard, with a door in from the south and one out to the yard. */
const ring = (style: string) => {
  const yard = new Set(rect(3, 3, 5, 4).map(String));
  return lay(style, () => [storey(rect(0, 0, 11, 10).filter((t) => !yard.has(String(t))), [[X + 4, Y + 9, 'south'], [X + 4, Y + 2, 'south']])]);
};

/** The same storeys under sloping roofs, a chimney on the top one. */
const sloped = (laid: ReturnType<typeof lay>, chimney: PlanTile) => (map: RegionMap): WorldEditDraft[] => laid(map).map((d) => (d.kind === 'tile-building'
  ? { ...d, storeys: d.storeys.map((s, i): StoreyPlan => ({ ...s, roof: 'hip', ...(i === d.storeys.length - 1 ? { chimneys: [[X + chimney[0], Y + chimney[1]]] } : {}) })) } : d));

/** The U-shaped house with a dome on its back, a wide tower behind it and a slim one on each wing. */
const crowned = (style: string) => lay(style, () => {
  const [ground, back] = [
    { ...storey([...rect(0, 0, 4, 9), ...rect(4, 0, 6, 4), ...rect(10, 0, 4, 9)], [[X + 6, Y + 3, 'south']]), towers: [
      { at: [X, Y], size: 4, tall: 3, top: 'dome' },
      { at: [X + 4, Y + 9], size: 2, tall: 2, top: 'flat', square: true },
      { at: [X + 14, Y + 9], size: 2, tall: 2, top: 'cone' },
    ] } satisfies StoreyPlan,
    { ...storey(rect(0, 0, 14, 4)), domes: [[X + 8, Y, 4]] } satisfies StoreyPlan,
  ];
  return withTowers([ground, back]);
});

const at = (x: number, y: number, floor = 0) => () => ({ x: X + x + 0.5, y: Y + y + 0.5, floor });
/** Draws the camera back and up, so a whole house seen from outside its reach fits the screen. */
const stepBack = async (page: Page, up = 560, zoom = 0.45) => {
  await page.evaluate(([by, to]) => {
    const { game } = window as unknown as { game: { scene: { getScene(key: string): { cameras: { main: { scrollY: number; setZoom(zoom: number): void; stopFollow(): void } } } } } };
    const camera = game.scene.getScene('world').cameras.main;
    camera.stopFollow();
    camera.setZoom(to);
    camera.scrollY -= by;
  }, [up, zoom] as const);
};

const base = { region: 'arch-testbed', hideUi: true, built: true } as const;

export const TILE_BUILDING_SHOTS: Shot[] = [
  {
    ...base,
    name: 'tile-house-outside',
    about: 'A U-shaped timber house drawn tile by tile, its back two storeys high, seen from outside.',
    at: at(17, 11),
    open: (page) => stepBack(page),
    edits: uHouse('sanctum-inn'),
    mustSee: ['a U-shaped house with a flat roof and parapet, its back one storey higher', 'walls, windows and roof join without gaps or seams', 'a door in the yard between the wings'],
  },
  {
    ...base,
    name: 'tile-house-ground',
    about: 'The same house from inside its ground floor.',
    at: at(5, 2),
    edits: uHouse('sanctum-inn'),
    mustSee: ['the whole ground floor open, planks from wall to wall', 'the near walls cut low and the far walls whole', 'the player standing on the floor, no roof or upper storey over them'],
  },
  {
    ...base,
    name: 'tile-house-upstairs',
    about: 'The same house from its upper storey.',
    at: at(8, 2, 1),
    edits: uHouse('sanctum-inn'),
    mustSee: ['the upper floor open with its near walls cut low', 'the roofs of the two wings below, level with that floor', 'the ground-floor walls closed under the player'],
  },
  {
    ...base,
    name: 'tile-house-lifted',
    about: 'A castle house whose upper storey hangs over its ground floor on two pillars, from outside.',
    at: at(11, 10),
    open: (page) => stepBack(page),
    edits: lifted('woods-castle'),
    mustSee: ['the upper storey bigger than the one below, a beam along its underside', 'two pillars from the ground up to it', 'the ground running on under it'],
  },
  {
    ...base,
    name: 'tile-house-lifted-upstairs',
    about: 'The same house from its upper storey.',
    at: at(4, 3, 1),
    edits: lifted('woods-castle'),
    mustSee: ['the upper floor whole, over open air on its south and east', 'the pillars under it reaching the floor and no higher'],
  },
  {
    ...base,
    name: 'tile-house-courtyard',
    about: 'A temple round a courtyard in the evening, from outside.',
    at: at(14, 13),
    open: (page) => stepBack(page),
    hour: 18.5,
    edits: ring('sanctum-temple'),
    mustSee: ['a ring of roof with the courtyard open in its middle', 'the inner walls of the courtyard seen over the near wing'],
  },
  {
    ...base,
    name: 'tile-house-in-courtyard',
    about: 'The same temple from inside its courtyard.',
    at: at(5, 5),
    edits: ring('sanctum-temple'),
    mustSee: ['the four wings open round the player', 'the player standing on open ground, whole, with low walls in front'],
  },
  {
    ...base,
    name: 'tile-house-sloped',
    about: 'The U-shaped timber house under sloping roofs, with a chimney.',
    at: at(17, 11),
    open: (page) => stepBack(page, 900),
    edits: sloped(uHouse('sanctum-inn'), [4, 1]),
    mustSee: ['roofs climbing evenly from every wall to a ridge, their eaves a little over the walls', 'the roofs of the two wings running up to the walls of the taller back', 'rows of shingles meeting along the hips with no gaps', 'a stone chimney set into the back roof'],
  },
  {
    ...base,
    name: 'tile-house-sloped-courtyard',
    about: 'The temple round a courtyard under a sloping roof, from outside.',
    at: at(14, 13),
    open: (page) => stepBack(page),
    edits: sloped(ring('sanctum-temple'), [9, 5]),
    mustSee: ['a ring of roof with its ridge all the way round and the courtyard open in the middle', 'slopes facing the sun lighter than those turned from it'],
  },
  {
    ...base,
    name: 'tile-house-sloped-upstairs',
    about: 'The U-shaped house from its upper storey, over the sloping roofs of its wings.',
    at: at(8, 2, 1),
    edits: sloped(uHouse('sanctum-inn'), [4, 1]),
    mustSee: ['the upper floor open and nothing of the roofs below in front of it', 'the roofs of the two wings beside it'],
  },
  {
    ...base,
    name: 'tile-house-towers',
    about: 'The U-shaped house as a small castle, with three towers and a dome, from outside.',
    at: at(18, 14),
    open: (page) => stepBack(page, 1530, 0.32),
    edits: crowned('woods-castle'),
    mustSee: ['a wide round tower with a domed top on the far corner, a square one with battlements and a slim one with a pointed roof on the wings', 'each tower rising from a stone foot on the ground, the walls and roofs running into it with no gaps', 'a dome on a drum standing on the back roof'],
  },
  {
    ...base,
    name: 'tile-house-towers-inside',
    about: 'The same castle from inside its ground floor.',
    at: at(5, 2),
    edits: crowned('woods-castle'),
    mustSee: ['the wide tower standing whole in the far corner of the room', 'the towers on the near walls cut as low as those walls'],
  },
];
