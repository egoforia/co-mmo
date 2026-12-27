import { WALL_SIDES, standWall, wallOn, type WallSide } from '../edge-walls.ts';
import { Tile, isBlocking, set, tileAt, type RegionMap, type TileArt } from '../world/map.ts';
import { setOn, type Storey, type TileRect } from '../floors.ts';
import { addRamp, type RampPlan } from './ramps.ts';

// Mountains: a mass of rock that stands as stepped tiers instead of a field of
// boulders. Each tier is an open storey (floor 1, 2...) made of rectangles,
// and drops to the tier below in standing rock cliffs (the client's cliff
// skirts). The ground under the mountain is solid but drawn as ground, so
// when the mountain is cut away (the player walks into a tunnel or behind it)
// what shows is the tunnels' rock walls. Tunnels cross it at ground level and
// open in the cliffs where they come out; ramps climb from the ground to the
// first tier, from tier to tier, and back down. Shared, so the server and
// every browser lay the same mountain.

/** How a mountain is laid: its look, its tiers' rectangles, its tunnels and its ramps. */
export interface MountainPlan {
  /** Its name on this land; every storey of it carries it (Storey.mountain). */
  id: string;
  /** The building look its rock is drawn in (a key of BUILDING_STYLES). */
  style: string;
  /** Pictures drawn instead of the look's own: `face` is its cliffs. */
  art?: TileArt;
  /** The tiers, lowest first: floor 1 is its whole footprint, each next one stands on the one below. */
  tiers: { floor: number; rects: TileRect[] }[];
  /** Ground-floor ways through it, walled in rock where they pass through the mountain. */
  tunnels: TileRect[];
  /** Ramps from the ground to the first tier, between tiers, and back down. */
  ramps: RampPlan[];
}

/** How far round a mountain's foot the boulders are cleared, in tiles. */
const BOULDER_CLEARING = 3;

const STEP: Record<WallSide, [number, number]> = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] };

function inside(r: TileRect, x: number, y: number): boolean {
  return x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height;
}

/**
 * Raises a mountain on a land: its footprint (the first tier) turns solid,
 * the ground round it is cleared of boulders and trees for a tile, the
 * tunnels are cut and walled, every tier stands as an open storey with no
 * parapets, solid where the next one stands on it, and the ramps are laid. Throws in plain words when a ramp does
 * not fit. Returns the storeys it made.
 */
export function raiseMountain(map: RegionMap, plan: MountainPlan): Storey[] {
  const foot = plan.tiers.find((t) => t.floor === 1)?.rects ?? [];
  const under = (x: number, y: number) => foot.some((r) => inside(r, x, y));
  const tunnel = (x: number, y: number) => plan.tunnels.some((r) => inside(r, x, y));
  // Clear the ground round the footprint, so the cliffs meet open ground and ramps have their landings:
  // trees for a tile, the boulders the mountain was made of for a few.
  for (const r of foot) {
    for (let y = r.y - BOULDER_CLEARING; y < r.y + r.height + BOULDER_CLEARING; y++) {
      for (let x = r.x - BOULDER_CLEARING; x < r.x + r.width + BOULDER_CLEARING; x++) {
        if (x < 0 || y < 0 || x >= map.width || y >= map.height) continue;
        const near = x >= r.x - 1 && y >= r.y - 1 && x <= r.x + r.width && y <= r.y + r.height;
        const t = tileAt(map, x, y);
        if (under(x, y)) set(map, x, y, tunnel(x, y) ? Tile.Ground : Tile.Blocked);
        else if (t === Tile.Rock || (near && t === Tile.Tree)) set(map, x, y, Tile.Ground);
      }
    }
  }
  // Tunnels: open ground, walled wherever the rock of the mountain is beside them.
  for (const r of plan.tunnels) {
    for (let y = r.y; y < r.y + r.height; y++) {
      for (let x = r.x; x < r.x + r.width; x++) {
        if (!under(x, y)) {
          if (isBlocking(tileAt(map, x, y))) set(map, x, y, Tile.Ground);
          continue;
        }
        for (const side of WALL_SIDES) {
          const [dx, dy] = STEP[side];
          if (under(x + dx, y + dy) && !tunnel(x + dx, y + dy)) {
            standWall(map, { id: `${plan.id}:tunnel:${x},${y}:${side}`, floor: 0, style: plan.style, height: 'full' }, x, y, side);
          }
        }
      }
    }
  }
  const storeys: Storey[] = [];
  for (const tier of plan.tiers) {
    tier.rects.forEach((r, i) => {
      const storey: Storey = {
        ...r,
        id: `${plan.id}:${tier.floor}:${i}`,
        floor: tier.floor,
        tiles: new Uint8Array(r.width * r.height).fill(Tile.Floor),
        style: plan.style,
        ...(plan.art ? { art: plan.art } : {}),
        open: true,
        mountain: plan.id,
      };
      map.storeys.push(storey);
      storeys.push(storey);
    });
  }
  // The rock under each higher tier is solid: nobody walks into the cliff. A low rock lip on its far
  // sides shows where it starts when the tiers above are cut away.
  for (const tier of plan.tiers) {
    const below = tier.floor - 1;
    const rock = (x: number, y: number) => tier.rects.some((r) => inside(r, x, y)) && !(below === 0 && tunnel(x, y));
    for (const r of tier.rects) {
      for (let y = r.y; y < r.y + r.height; y++) {
        for (let x = r.x; x < r.x + r.width; x++) {
          if (!rock(x, y)) continue;
          if (below > 0) setOn(map, below, x, y, Tile.Blocked);
          for (const side of ['north', 'west'] as const) {
            const [dx, dy] = STEP[side];
            if (rock(x + dx, y + dy) || wallOn(map, x, y, side, below)) continue;
            standWall(map, { id: `${plan.id}:foot:${below}:${x},${y}:${side}`, floor: below, style: plan.style, height: 'low' }, x, y, side);
          }
        }
      }
    }
  }
  for (const ramp of plan.ramps) {
    // A ramp on the ground stands on cleared ground, its landing too.
    if (ramp.from === 0) {
      const along = ramp.climbs === 'east' || ramp.climbs === 'west';
      // One a single tile long is stepped onto from its sides too.
      const beside = ramp.length === 1 ? 1 : 0;
      for (let i = -1; i <= ramp.length; i++) {
        for (let j = -beside; j <= beside; j++) {
          const [x, y] = along ? [ramp.x + i, ramp.y + j] : [ramp.x + j, ramp.y + i];
          if (!under(x, y) && isBlocking(tileAt(map, x, y))) set(map, x, y, Tile.Ground);
        }
      }
    }
    addRamp(map, ramp);
  }
  return storeys;
}

/** True when a mountain's tier has a tunnel coming out of its cliff at this edge tile: open ground under it, so no cliff hangs there. */
export function tunnelMouth(map: RegionMap, storey: Storey, x: number, y: number): boolean {
  return Boolean(storey.mountain) && storey.floor === 1 && !isBlocking(tileAt(map, x, y));
}
