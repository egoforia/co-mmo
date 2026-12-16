// A person's (NPC's) name tag and height, kept up to date from each snapshot.
// A person stands as tall as their picture was painted until a size is chosen
// for them in the Art Studio (creature-size.ts npcSize); then they are
// fitted to that size's height, as monsters are, and back again when undone.

import type Phaser from 'phaser';
import { CREATURE_HEIGHTS, type NpcState } from '@co-mmo/shared';
import { fitFigure, makeAvatar, type FigureMetricsCache } from './avatars.ts';
import type { Avatar } from './types.ts';

/** A person's avatar: their picture (a pilgrim's until it loads), with a pale blue name tag. */
export function makeNpc(scene: Phaser.Scene, metrics: FigureMetricsCache, n: NpcState): Avatar {
  const a = makeAvatar(scene, metrics, n.asset, n.name, false, 'sanctum-pilgrim');
  a.label.setColor('#bfe0f2');
  return a;
}

/**
 * Names a person in view (asleep or not), with a diamond before the name when
 * they have something the player has not heard yet, and stands them at their
 * chosen size, if any.
 */
export function npcLook(scene: Phaser.Scene, metrics: FigureMetricsCache, a: Avatar | undefined, n: NpcState, news = false): void {
  if (!a) return;
  a.label.setText(`${news && !n.asleep ? '◆ ' : ''}${n.asleep ? `${n.name} (asleep)` : n.name}`);
  const height = n.size ? CREATURE_HEIGHTS[n.size] : undefined;
  if (a.height === height) return;
  a.height = height;
  fitFigure(scene, metrics, a, a.body.texture.key, !!a.fit);
}
