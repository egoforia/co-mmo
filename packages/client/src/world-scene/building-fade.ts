// Opening and closing a building as we come and go. Its outside fades over its
// inside, which stays solid underneath the whole time: going in, the inside is
// there at once behind the fading outside; coming out, it stays until the
// outside has covered it again. Fading both against each other (one in, one
// out) let the ground show through halfway, and hiding the inside the moment
// we stepped out left nothing at all while the outside faded back in: the
// house blinked.

import type Phaser from 'phaser';
import type { BuildingView } from './types.ts';

/** How long a building takes to open or close, in ms. */
export const OPEN_FADE_MS = 350;

/** The part of a building's view a fade changes. */
type Faded = Pick<BuildingView, 'outside' | 'inside' | 'open' | 'closing'>;

/** The part of a Scene a fade uses. */
type Fader = Pick<Phaser.Scene, 'tweens'>;

/** Opens (`open`) or closes a building: at once (`instant`), or with its outside fading over its solid inside. */
export function fadeBuilding(scene: Fader, v: Faded, open: boolean, instant: boolean): void {
  v.open = open;
  for (const o of [...v.outside, ...v.inside]) scene.tweens.killTweensOf(o);
  if (instant) {
    v.closing = false;
    for (const o of v.outside) o.setAlpha(open ? 0 : 1);
    for (const o of v.inside) o.setAlpha(open ? 1 : 0);
    return;
  }
  // The inside is solid while it shows: the floor view (floor-view.ts) shows it while open or closing.
  for (const o of v.inside) o.setAlpha(1);
  v.closing = !open;
  if (!v.outside.length) return;
  scene.tweens.add({
    targets: v.outside,
    alpha: open ? 0 : 1,
    duration: OPEN_FADE_MS,
    ease: 'Sine.easeInOut',
    onComplete: () => {
      if (open || !v.closing) return;
      // Covered again: now the inside can go.
      v.closing = false;
      for (const o of v.inside) o.setAlpha(0).setVisible(false);
    },
  });
}
