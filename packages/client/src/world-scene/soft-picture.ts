import Phaser from 'phaser';
import { HEAVY_FIGHT, pictureShare, PicturePace, setPictureShare } from '../picture-pace.ts';

export { pictureShare };

// In a heavy fight that runs late the world is drawn with fewer pixels and
// stretched to the same size on screen: the graphics card lights every pixel,
// so that is most of its work. The windows and the chat are not part of the
// picture and stay sharp. picture-pace.ts decides when.

/** A strike shown this recently means a fight is on, ms. */
const STRIKE_MS = 3000;

let struckAt = -Infinity;

/** A strike was shown near us. */
export function noteStrike(): void {
  struckAt = performance.now();
}

/** Draws the world at a share of the screen's pixels, looking at the same spot from as near as before. */
export function drawAt(scene: Phaser.Scene, next: number): void {
  const share = pictureShare();
  if (next === share) return;
  const { scale, cameras: { main: cam } } = scene;
  const before = { width: cam.width, height: cam.height };
  if (next === 1) {
    scale.scaleMode = Phaser.Scale.RESIZE;
    scale.getParentBounds();
    scale.refresh();
  } else {
    // The page stretches the canvas over the window (style.css); Phaser only has to leave its size alone.
    scale.scaleMode = Phaser.Scale.NONE;
    scale.resize(Math.round((scale.width / share) * next), Math.round((scale.height / share) * next));
  }
  cam.setZoom((cam.zoom / share) * next);
  // Scrolling is counted from the screen's corner, which moved: keep the middle where it was.
  cam.setScroll(cam.scrollX + (before.width - cam.width) / 2, cam.scrollY + (before.height - cam.height) / 2);
  setPictureShare(next);
}

/** Softens the picture while a heavy fight runs late. `others` are the players and creatures around us; it stays sharp while `always` says so. */
export function softenHeavyFights(scene: Phaser.Scene, others: () => Iterable<{ body: Phaser.GameObjects.Sprite }>, always: () => boolean): void {
  if (scene.game.renderer.type !== Phaser.WEBGL) return;
  const pace = new PicturePace();
  let counted = -Infinity;
  let crowd = 0;
  const frame = () => {
    const now = performance.now();
    if (always()) {
      pace.sharpen(now);
      return drawAt(scene, 1);
    }
    const fighting = now - struckAt < STRIKE_MS;
    if (fighting && now - counted > 500) {
      counted = now;
      crowd = 1;
      const view = scene.cameras.main.worldView;
      for (const { body } of others()) if (body.visible && view.contains(body.x, body.y)) crowd++;
    }
    drawAt(scene, pace.frame(now, fighting && crowd >= HEAVY_FIGHT));
  };
  const resized = () => {
    pace.sharpen(performance.now());
    drawAt(scene, 1);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, frame);
  window.addEventListener('resize', resized);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, frame);
    window.removeEventListener('resize', resized);
    drawAt(scene, 1);
  });
}
