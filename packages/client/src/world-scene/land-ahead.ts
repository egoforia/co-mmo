import { generateRegion, type RegionDef, type RegionMap } from '@co-mmo/shared';

/**
 * Lays out our own land while its pictures are on their way, rather than when
 * the last one is in and everyone waits. `take` gives the map of `def`, laid
 * out ahead if there was time and the land is still the same.
 */
export function layOutAhead(def: RegionDef): { take(def: RegionDef): RegionMap } {
  const layout = JSON.stringify(def);
  let map: RegionMap | undefined;
  // After the pictures have been asked for, so they are not held up.
  const timer = setTimeout(() => (map = generateRegion(def)), 0);
  return {
    take(wanted) {
      clearTimeout(timer);
      // Given away once: whoever draws it may change it.
      const ready = map && JSON.stringify(wanted) === layout ? map : generateRegion(wanted);
      map = undefined;
      return ready;
    },
  };
}
