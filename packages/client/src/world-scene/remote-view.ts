// Where everyone else is drawn each frame: placed, walked, and seen only on floors that are drawn (world-scene.ts update).
import { setDepthShade, type DrawnRegion, type Remote } from './types.ts';
import { drawnSpot, type DrawTimes } from './near-present.ts';
import { isAvatarVisible } from './regions.ts';

/** What placing the others needs from the scene this frame. */
export interface RemoteFrame {
  /** The creatures' group, drawn on the server's present beside us (near-present.ts). */
  creatures: Map<string, Remote>;
  /** The NPCs' group, seen only on our own floor. */
  npcs: Map<string, Remote>;
  times: DrawTimes;
  deltaMs: number;
  /** Where we are drawn, in the current region's tiles. */
  shown: { x: number; y: number };
  /** The current region's corner on the world map, in tiles. */
  origin: { x: number; y: number };
  drawn: Map<string, DrawnRegion>;
  /** The current region as drawn, for anyone standing in no drawn region. */
  home: DrawnRegion | undefined;
  shownFloor: number;
  floor: number;
  place(remote: Remote, x: number, y: number): void;
  walk(remote: Remote, step: { dx: number; dy: number }, screen: { dx: number; dy: number }): void;
}

/** Places, walks, shows or hides and shades every other player, creature, body and NPC for this frame. */
export function placeRemotes(groups: Map<string, Remote>[], v: RemoteFrame): void {
  for (const group of groups) {
    for (const remote of group.values()) {
      // Creatures beside us on the server's present, so what strikes us stands where it strikes from (near-present.ts).
      const pos = group === v.creatures ? drawnSpot(remote, v.shown, v.times, v.deltaMs) : remote.interp.sample(v.times.past);
      if (!pos) continue;
      // Measured without the lunge nudge, so a strike is not a step.
      const before = { x: remote.body.x - remote.nudge.x, y: remote.body.y - remote.nudge.y };
      const was = remote.at;
      v.place(remote, pos.x, pos.y);
      const dx = remote.body.x - remote.nudge.x - before.x;
      const dy = remote.body.y - remote.nudge.y - before.y;
      // Under half a pixel is standing still, not a step.
      const screen = { dx: Math.abs(dx) > 0.5 ? dx : 0, dy: Math.abs(dy) > 0.5 ? dy : 0 };
      const step = was && (screen.dx || screen.dy) ? { dx: pos.x - was.x, dy: pos.y - was.y } : { dx: 0, dy: 0 };
      v.walk(remote, step, screen);
      // People and creatures indoors or on hidden storeys stay out of sight.
      // Upstairs on an open terrace over no building they remain visible while the storey is drawn;
      // when an upper storey is hidden (or occluding), whoever stands on it is hidden together with the storey.
      // NPCs show only on our own floor, and no entity stands on a floor that is not drawn.
      const floor = remote.floor ?? 0;
      const [wx, wy] = [v.origin.x + pos.x, v.origin.y + pos.y];
      const region =
        [...v.drawn.values()].find((r) => {
          const ox = r.map.def.at.x * r.map.width;
          const oy = r.map.def.at.y * r.map.height;
          return wx >= ox && wx < ox + r.map.width && wy >= oy && wy < oy + r.map.height;
        }) ?? v.home;
      const seen = isAvatarVisible(
        region,
        v.shownFloor,
        v.shown,
        wx,
        wy,
        floor,
        group === v.npcs,
      );
      for (const part of [remote.body, remote.shadow, remote.label]) part?.setVisible(seen);
      if (remote.bar) {
        remote.bar.bg.setVisible(seen);
        remote.bar.fill.setVisible(seen);
      }
      if (remote.held?.image) remote.held.image.setVisible(seen);
      if (remote.offHeld?.image) remote.offHeld.image.setVisible(seen);
      const delta = Math.max(0, v.floor - (remote.floor ?? 0));
      setDepthShade(remote.body, delta);
      if (remote.held?.image) setDepthShade(remote.held.image, delta);
      if (remote.offHeld?.image) setDepthShade(remote.offHeld.image, delta);
    }
  }

}
