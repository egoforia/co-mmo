import Phaser from 'phaser';
import { motionAnchor, motionCopies, motionPose, type ArtManifest, type SceneryMotion } from '@co-mmo/shared';
import { lightLike } from '../lights.ts';

// Scenery that moves, two ways. Filmed (server scenery-clips.ts): a strip of
// frames the size of the picture, `<asset>-clip`, plays in its place.
// Otherwise (shared scenery-motion.ts): for each moving part of a
// standing picture, copies of that part of the SAME painted picture (cropped
// to its box) lie over it and are turned, stretched, slid and faded a few
// times a second. Nothing new is drawn. One timer per scene moves them all;
// it holds still for players who ask for less motion, in automated browsers
// (screenshots and robot playtests must hold still to compare) and while the
// page is hidden (Phaser stops its clock).

/** How often moving parts are posed again, a second. */
const STEPS_A_SECOND = 20;

let kept: Record<string, SceneryMotion[]> = {};

/** The pictures that move and how, read once from the server (/api/art-motion). */
export function setSceneryMotions(motions: Record<string, SceneryMotion[]>): void {
  kept = motions;
}

let clipSeconds: Record<string, number> = {};

/** The filmed pictures' strips and how long each loop takes, from the art manifest. */
export function knowClips(art: ArtManifest): void {
  clipSeconds = Object.fromEntries(Object.entries(art).filter(([, e]) => e.kind === 'clip').map(([id, e]) => [id, e.cycleSeconds ?? 5]));
}

/** A picture's moving parts, none for a still one. */
export function motionsOf(asset: string): SceneryMotion[] {
  return kept[asset] ?? [];
}

/** A filmed picture playing its strip in place of the still picture. */
interface Film {
  image: Phaser.GameObjects.Image;
  key: string;
  frames: number;
  seconds: number;
  seed: number;
}

interface Part {
  image: Phaser.GameObjects.Image;
  motion: SceneryMotion;
  copy: number;
  seed: number;
  /** The picture's own place, its turn point's place and the box's size, all in world pixels. */
  at: { x: number; y: number };
  anchor: { x: number; y: number };
  box: { w: number; h: number };
  scale: number;
}

const motionOfScene = new WeakMap<Phaser.Scene, Part[]>();
const filmsOfScene = new WeakMap<Phaser.Scene, Film[]>();
const still = (): boolean => (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) || navigator.webdriver;

/** The scene's moving parts, and its one timer, made the first time a part is added. */
function partsOf(scene: Phaser.Scene): Part[] {
  let parts = motionOfScene.get(scene);
  if (parts) return parts;
  const made: Part[] = [];
  motionOfScene.set(scene, made);
  const films: Film[] = [];
  filmsOfScene.set(scene, films);
  const timer = scene.time.addEvent({ delay: 1000 / STEPS_A_SECOND, loop: true, callback: () => (pose(made, scene.time.now / 1000), play(films, scene.time.now / 1000)) });
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => timer.remove());
  parts = made;
  return parts;
}

/** Poses every part for this moment; parts whose chunk went away are let go. */
function pose(parts: Part[], seconds: number): void {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]!;
    if (!p.image.active) {
      parts.splice(i, 1);
      continue;
    }
    if (!p.image.visible) continue;
    const q = motionPose(p.motion, seconds, p.copy, p.seed);
    // Turned and stretched about the anchor, which itself slides by the pose's move.
    const rad = Phaser.Math.DegToRad(q.angle);
    const [ox, oy] = [(p.at.x - p.anchor.x) * q.scaleX, (p.at.y - p.anchor.y) * q.scaleY];
    const ax = p.anchor.x + q.dx * p.box.w;
    const ay = p.anchor.y + q.dy * p.box.h;
    p.image.setPosition(ax + ox * Math.cos(rad) - oy * Math.sin(rad), ay + ox * Math.sin(rad) + oy * Math.cos(rad));
    p.image.setScale(p.scale * q.scaleX, p.scale * q.scaleY).setRotation(rad).setAlpha(q.alpha);
  }
}

/** Shows each filmed picture's frame for this moment; pictures whose chunk went away are let go. */
function play(films: Film[], seconds: number): void {
  for (let i = films.length - 1; i >= 0; i--) {
    const f = films[i]!;
    if (!f.image.active) films.splice(i, 1);
    else if (f.image.visible) f.image.setFrame(Math.floor(((seconds / f.seconds + f.seed) % 1) * f.frames));
  }
}

/** True when a picture's painted parts move, or it was filmed: then it stands as an image, for `moveScenery` to set going. */
export function movesByItself(scene: Phaser.Scene, asset: string): boolean {
  return !still() && (motionsOf(asset).length > 0 || (Boolean(clipSeconds[`${asset}-clip`]) && scene.textures.exists(`${asset}-clip`)));
}

/**
 * Sets a standing picture's moving parts going, if it has any; returns the
 * copies laid over it, to be kept and hidden with it. Nothing moves, and
 * nothing is added, while motion is held still.
 */
export function moveScenery(scene: Phaser.Scene, img: Phaser.GameObjects.Image, asset: string): Phaser.GameObjects.Image[] {
  const motions = motionsOf(asset);
  const film = `${asset}-clip`;
  if (still()) return [];
  // Filmed: the strip plays in the still picture's place, its frames the picture's size.
  if (clipSeconds[film] && scene.textures.exists(film)) {
    partsOf(scene);
    const frames = scene.textures.get(film).frameTotal - 1;
    img.setTexture(film, 0);
    filmsOfScene.get(scene)!.push({ image: img, key: film, frames, seconds: clipSeconds[film]!, seed: (Math.abs(Math.round(img.x * 7 + img.y * 13)) % 97) / 97 });
    return [];
  }
  if (!motions.length) return [];
  const frame = img.frame;
  const [w, h] = [frame.realWidth, frame.realHeight];
  const seed = (Math.abs(Math.round(img.x * 7 + img.y * 13)) % 97) / 97;
  const parts = partsOf(scene);
  const made: Phaser.GameObjects.Image[] = [];
  for (const motion of motions) {
    const [l, t, r, b] = motion.box;
    const [fx, fy] = motionAnchor(motion.kind);
    // The anchor in the picture's own pixels, then in the world (a mirrored picture shows its pixels the other way across).
    const px = (l + (r - l) * fx) * w;
    const py = (t + (b - t) * fy) * h;
    const local = { x: (img.flipX ? w - px : px) - img.originX * w, y: py - img.originY * h };
    const anchor = { x: img.x + local.x * img.scaleX, y: img.y + local.y * img.scaleY };
    for (let copy = 0; copy < motionCopies(motion.kind); copy++) {
      const part = scene.add.image(img.x, img.y, img.texture.key, frame.name)
        .setOrigin(img.originX, img.originY)
        .setFlipX(img.flipX)
        .setScale(img.scaleX, img.scaleY)
        .setDepth(img.depth + 0.001)
        .setVisible(img.visible)
        .setCrop(l * w, t * h, (r - l) * w, (b - t) * h);
      lightLike(img, part);
      parts.push({ image: part, motion, copy, seed, at: { x: img.x, y: img.y }, anchor, box: { w: (r - l) * w * img.scaleX, h: (b - t) * h * img.scaleY }, scale: img.scaleX });
      made.push(part);
    }
  }
  return made;
}
