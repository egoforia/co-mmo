// The old bell tower's outlines, traced on its first painted picture
// (assets/anchors/raw/sanctum-bell-tower.png, 1024 by 1024) in its pixels.
// bell-tower.ts sets them on the walls they were painted on.

import type { Vec2 } from './geometry.ts';

/** The outer face of the wall on screen left, from its near foot round to the broken corner at the top. */
export const LEFT: Vec2[] = [
  [512, 899], [357, 809.5], [357, 133], [374, 143], [374, 168], [380, 152], [390, 158], [390, 180], [414, 194], [414, 167], [428, 175],
  [434, 184], [437, 200], [448, 212], [452, 232], [457, 250], [470, 262], [472, 292], [465, 305],
  [463, 305], [450, 284], [440, 270], [430, 274], [418, 285], [409, 305], [406, 330], [406, 413], [473, 452], [473, 420], [482, 424], [482, 419], [497, 429], [512, 437],
];

/** The outer face of the wall on screen right: the broken pier, the far corner's merlon, down to its foot. */
export const FRONT: Vec2[] = [
  [512, 899], [512, 437], [527, 428], [531, 430], [531, 405], [538, 390], [536, 352], [541, 340], [545, 310], [549, 290], [556, 275], [560, 256],
  [566, 250], [568, 240], [580, 234], [580, 180], [608, 164], [608, 190], [634, 175], [634, 151], [645, 145], [667, 132], [667, 809.5],
];

/** The doorway in the left wall. */
export const DOOR: Vec2[] = [[408, 839], [408, 765], [412, 742], [421, 724], [431, 714], [442, 727], [454, 750], [461, 775], [461, 869.6]];

/** The belfry's arch in the right wall; the other walls had the same. */
export const ARCH: Vec2[] = [[551, 447], [551, 360], [555, 335], [565, 305], [575, 285], [585, 272], [596, 277], [606, 290], [614, 310], [617, 335], [617, 409]];

/** The far walls' tops seen from inside, from the far corner outwards. */
export const FAR_RIGHT: Vec2[] = [[512, 70], [527, 78], [527, 108], [552, 122], [552, 95], [583, 113], [583, 143], [609, 158], [609, 141], [645, 160], [660, 170]];
export const FAR_LEFT: Vec2[] = [[512, 70], [497, 78], [497, 108], [471, 122], [471, 101], [460, 107], [456, 116], [443, 130], [426, 128], [424, 144], [412, 152], [395, 160], [366, 176]];

/** Where sight passes through the broken corner. */
export const LEFT_OPEN: Vec2[] = [[512, 437], [406, 413], [406, 250], [440, 170], [512, 120]];
export const FRONT_OPEN: Vec2[] = [[512, 437], [566, 420], [580, 150], [512, 120]];

/** The pale string courses, each a strip on one wall. */
export const COURSES: { wall: 'left' | 'front'; line: Vec2[] }[] = [
  { wall: 'left', line: [[512, 697], [512, 681], [396, 614], [396, 630]] },
  { wall: 'front', line: [[512, 697], [512, 681], [578, 643], [578, 659]] },
  { wall: 'front', line: [[618, 636], [618, 620], [667, 592], [667, 608]] },
  { wall: 'left', line: [[512, 502], [512, 484], [357, 394.5], [357, 412.5]] },
  { wall: 'front', line: [[512, 502], [512, 484], [667, 394.5], [667, 412.5]] },
  { wall: 'left', line: [[457, 252], [457, 238], [357, 180], [357, 194]] },
  { wall: 'front', line: [[566, 253], [566, 239], [667, 181], [667, 195]] },
];

/** The buttress on the right wall, two stages: where it stands along the wall, and its side view in bays. */
export const BUTTRESS: { at: Vec2; side: { out: number; foot: number; low: number; high: number } }[] = [
  { at: [0.87, 1.21], side: { out: 0.37, foot: 0.14, low: 2.1, high: 2.42 } },
  { at: [0.8, 1.14], side: { out: 0.29, foot: 0.14, low: 3.68, high: 4.02 } },
];

/** The bell's outline from its crown to its lip: half its width, and the height of its middle. */
export const BELL: Vec2[] = [[14, 262], [26, 270], [31, 284], [34, 306], [39, 324], [50, 338], [58, 347], [63, 355], [63, 362]];

/** The lantern: where it hangs (in bays), half its width, and the heights of its foot, glass, eave and tip. */
export const LANTERN = { at: [-0.34, 0.24] as Vec2, half: 0.09, foot: 801, glass: [777, 795] as Vec2, eave: 772, tip: 757 };
