import type { RegionMap } from '@co-mmo/shared';
import { stateOf } from './spot-views.ts';
import type { Avatar, MapFigure } from './types.ts';

/** Who the mini map shows: us first, the gathering spots our sense finds, then everyone near us on our floor. */
export function mapFigures(me: { x: number; y: number }, groups: Partial<Record<MapFigure['kind'], Map<string, Avatar>>>, sensed: RegionMap | undefined, floor: number): MapFigure[] {
  const figures: MapFigure[] = [{ x: me.x, y: me.y, kind: 'me' }];
  // The Cervid's Mycelial Sense: gathering spots show on the map, beneath everyone.
  for (const s of sensed?.spots ?? []) {
    // Only those ready for us: a sense for what can be gathered now.
    if (stateOf(sensed!.def.id, s) !== 'ready') continue;
    figures.push({ x: s.x + 0.5, y: s.y + 0.5, kind: 'spot' });
  }
  for (const [kind, group] of Object.entries(groups) as [MapFigure['kind'], Map<string, Avatar>][]) {
    for (const a of group.values()) if (a.at && (a.floor ?? 0) === floor) figures.push({ x: a.at.x, y: a.at.y, kind });
  }
  return figures;
}
