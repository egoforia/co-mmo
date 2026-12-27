// Shots of the Crag Ridge, Frostpeak's mountain of rock east of the Eyrie
// (floors/mountains.ts in shared): from the ground by its west ramp, in a
// tunnel through it, on each of its tiers, and by a tunnel's mouth on its
// east cliff.

import type { RegionMap } from '@co-mmo/shared';
import type { Shot, Spot } from './list.ts';

/** Where the mountain's west ramp starts, on the ground. */
const WEST = { x: 70.5, y: 107.5 };

/** A spot up on the mountain; on a commit from before it (to compare with), the ground by its west side. */
const up = (x: number, y: number, floor: number) => (map: RegionMap): Spot => (map.storeys.some((s) => s.floor === floor && s.mountain) ? { x, y, floor } : WEST);

/** The mountain's shots, by day. */
export const MOUNTAIN_SHOTS: Shot[] = [
  {
    name: 'frostpeak-mountain-west',
    hideUi: true,
    about: 'The Crag Ridge from the ground on its west side, by the ramp up onto its southern spur.',
    region: 'frostpeak',
    at: () => WEST,
    mustSee: ['the mountain stands in tiers with standing rock cliffs, not a field of boulders', 'the ramp up and its label beside the player', 'the player is not hidden by the mountain'],
  },
  {
    name: 'frostpeak-mountain-tunnel',
    hideUi: true,
    about: 'Inside the east-west tunnel through the Crag Ridge: the mountain cut away over it.',
    region: 'frostpeak',
    at: () => ({ x: 70.5, y: 84.5 }),
    mustSee: ['the tiers above are cut away, so the player shows', 'rock walls line both sides of the tunnel', 'the far wall stands tall'],
  },
  {
    name: 'frostpeak-mountain-far-edge',
    hideUi: true,
    about: 'On the first tier of the Crag Ridge, west of the second tier, whose far edge has no cliff facing the camera.',
    region: 'frostpeak',
    at: up(64.5, 81.5, 1),
    mustSee: ['the tops of the second and third tiers are each a step lighter than the rock underfoot, so where they start shows', 'the ground below is darker'],
  },
  {
    name: 'frostpeak-mountain-tier-1',
    hideUi: true,
    about: 'On the first tier of the Crag Ridge, below the cliff of the second tier and its ramp.',
    region: 'frostpeak',
    at: up(74.5, 97.5, 1),
    mustSee: ['the player stands on the rock top of the first tier', 'the second tier rises behind in a rock cliff', 'the ramp up to the second tier'],
  },
  {
    name: 'frostpeak-mountain-peak',
    hideUi: true,
    about: 'On the peak of the Crag Ridge, three floors up, the tiers below dimmed.',
    region: 'frostpeak',
    at: up(74.5, 77.5, 3),
    mustSee: ['the player on the small peak', 'the tiers below step down in cliffs', 'nothing floats'],
  },
  {
    name: 'frostpeak-mountain-east',
    hideUi: true,
    about: 'The east cliff of the Crag Ridge from the ground: the east-west tunnel coming out, and the ramp down.',
    region: 'frostpeak',
    at: () => ({ x: 91.5, y: 86.5 }),
    mustSee: ['an opening in the cliff where the tunnel comes out', 'the cliff stands whole round the opening', 'the ramp down beside it'],
  },
  {
    name: 'frostpeak-mountain-ramp-top',
    hideUi: true,
    about: 'On the first tier of the Crag Ridge, at the top of the ramp down to the ground on its east side.',
    region: 'frostpeak',
    at: up(86.5, 95.5, 1),
    mustSee: ['the ramp down to the ground shows below the edge, its high end meeting it', 'its "Ramp down to the ground floor" label'],
  },
];
