import type Phaser from 'phaser';
import type { RegionMap } from '@co-mmo/shared';
import { spotArt, stateOf } from './spot-views.ts';
import type { Avatar, MapFigure } from './types.ts';

/** Who the mini map shows: us first, the gathering spots our sense finds, then everyone near us on our floor. */
export function mapFigures(scene: Phaser.Scene, me: { x: number; y: number; art: string }, groups: Partial<Record<MapFigure['kind'], Map<string, Avatar>>>, sensed: RegionMap | undefined): MapFigure[] {
  const figures: MapFigure[] = [{ x: me.x, y: me.y, art: me.art, kind: 'me' }];
  // The Cervid's Mycelial Sense: gathering spots show on the map, beneath everyone.
  for (const s of sensed?.spots ?? []) {
    // Only those ready for us: a sense for what can be gathered now.
    if (stateOf(sensed!.def.id, s) !== 'ready') continue;
    const art = spotArt(scene, s.kind);
    if (art) figures.push({ x: s.x + 0.5, y: s.y + 1, art, kind: 'spot' });
  }
  for (const [kind, group] of Object.entries(groups) as [MapFigure['kind'], Map<string, Avatar>][]) {
    for (const a of group.values()) if (a.at) figures.push({ x: a.at.x, y: a.at.y, art: a.art, kind });
  }
  return figures;
}
