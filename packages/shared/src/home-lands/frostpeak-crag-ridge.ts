import type { MountainPlan } from '../floors/mountains.ts';

// The Crag Ridge east of the Eyrie: once a field of boulders, now a stepped
// mountain of three tiers with standing rock cliffs, tunnels through it at
// ground level (east-west and north-south), ramps up from the west, from tier
// to tier, and back down on the east. Drawn in the Sunken Drafts' painted rock
// until a rock of its own is painted.

/** The Crag Ridge: the mountain of rock east of the Eyrie (floors/mountains.ts). */
export const CRAG_RIDGE: MountainPlan = {
  id: 'crag-ridge',
  style: 'frostpeak-sunken-drafts',
  art: { face: 'frostpeak-sunken-drafts-wall' },
  tiers: [
    { floor: 1, rects: [{ x: 62, y: 58, width: 26, height: 43 }, { x: 76, y: 101, width: 12, height: 11 }] },
    { floor: 2, rects: [{ x: 67, y: 66, width: 16, height: 26 }] },
    { floor: 3, rects: [{ x: 71, y: 72, width: 8, height: 10 }] },
  ],
  tunnels: [
    { x: 62, y: 84, width: 26, height: 2 },
    { x: 79, y: 58, width: 2, height: 54 },
  ],
  // One tile long, stepped onto from any side.
  ramps: [
    // Up from the ground on the west side, in the corner beside the southern spur.
    { x: 72, y: 101, length: 1, from: 0, climbs: 'north', look: 'stone' },
    // From the first tier to the second, and the second to the peak.
    { x: 74, y: 92, length: 1, from: 1, climbs: 'north', look: 'stone' },
    { x: 75, y: 82, length: 1, from: 2, climbs: 'north', look: 'stone' },
    // Back down to the ground on the east side.
    { x: 88, y: 95, length: 1, from: 0, climbs: 'west', look: 'stone' },
  ],
};
