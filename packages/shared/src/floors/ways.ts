import { storeyAt, type RegionMap } from '../world/map.ts';
import { stairwayAt, type Placed, type Stairway, type Storey } from '../floors.ts';

// Which stairs lead a walker toward another floor. Two storeys on the same
// floor need not be one place: the Eyrie and the Crag Ridge both have a floor
// 3, with no way between them but the ground. So ways are counted from part
// to part of a floor (storeys that touch), never by floor number alone.

/** How far off, in tiles, a walker looks for stairs toward another floor, unless told to look farther. */
const STAIRS_REACH = 32;

/** The ground is one part. */
const GROUND = -1;

/** True when two storeys of one floor share an edge or overlap, so there may be a way between them. */
function touch(a: Storey, b: Storey): boolean {
  const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return a.floor === b.floor && across >= 0 && down >= 0 && across + down > 0;
}

/** Each storey's part of its floor: storeys that touch, one after another, are in the same one. */
function partsOf(map: RegionMap): Map<Storey, number> {
  const parts = new Map<Storey, number>();
  map.storeys.forEach((first, part) => {
    if (parts.has(first)) return;
    parts.set(first, part);
    for (const queue = [first]; queue.length;) {
      const s = queue.pop()!;
      for (const o of map.storeys) {
        if (parts.has(o) || !touch(s, o)) continue;
        parts.set(o, part);
        queue.push(o);
      }
    }
  });
  return parts;
}

/**
 * The stairs or ladder to take from where a walker is to get toward a place
 * on another floor (or, given only a floor, any part of it): the nearest that
 * starts a shortest way there. Undefined when there is none within `reach`
 * tiles (or none it can climb).
 */
export function stairsToward(map: RegionMap, from: Placed, to: number | Placed, climbs = true, reach = STAIRS_REACH): Stairway | undefined {
  const floor = typeof to === 'number' ? to : to.floor;
  if (from.floor === floor) return undefined;
  const parts = partsOf(map);
  const partAt = (at: { x: number; y: number }, on: number) => {
    if (on === 0) return GROUND;
    const here = storeyAt(map, Math.floor(at.x), Math.floor(at.y), on);
    if (here) return parts.get(here);
    // Over a ramp's head there is no floor: whoever steps there is still of its top landing's.
    const ramp = stairwayAt(map, at.x, at.y, on);
    const landing = ramp?.upper === on ? storeyAt(map, Math.floor(ramp.top.x), Math.floor(ramp.top.y), on) : undefined;
    return landing && parts.get(landing);
  };
  const ways = map.stairways.filter((s) => climbs || s.kind !== 'ladder').map((way) => ({ way, low: partAt(way.bottom, way.lower), high: partAt(way.top, way.upper) }));
  const goal = typeof to === 'number' ? undefined : partAt(to, floor);
  const goals = goal !== undefined ? [goal] : floor === 0 ? [GROUND] : [...parts].filter(([s]) => s.floor === floor).map(([, part]) => part);
  // Steps from each part to the one wanted, counted back from it.
  const steps = new Map<number, number>(goals.map((g) => [g, 0]));
  for (let frontier = goals; frontier.length;) {
    const next: number[] = [];
    for (const part of frontier) {
      for (const { low, high } of ways) {
        const other = low === part ? high : high === part ? low : undefined;
        if (other === undefined || steps.has(other)) continue;
        steps.set(other, steps.get(part)! + 1);
        next.push(other);
      }
    }
    frontier = next;
  }
  const mine = partAt(from, from.floor);
  const here = mine === undefined ? undefined : steps.get(mine);
  if (here === undefined) return undefined;
  let best: Stairway | undefined;
  let bestD = reach;
  for (const { way, low, high } of ways) {
    const other = low === mine ? high : high === mine ? low : undefined;
    if (other === undefined || steps.get(other) !== here - 1) continue;
    const d = Math.hypot(way.x + way.width / 2 - from.x, way.y + way.height / 2 - from.y);
    if (d <= bestD) {
      bestD = d;
      best = way;
    }
  }
  return best;
}
