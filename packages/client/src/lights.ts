import Phaser from 'phaser';
import { LIGHT_MOD, TILE_PIXELS, lightGlow, lightStrength, modOn, type Light, type Sun } from '@co-mmo/shared';
import { LIT, LIT_FIGURE, LIT_SUBMITTER, LIT_TILES, setSun } from './lit-pipeline.ts';
import { LIT_LAVA, LIT_WATER } from './water-node.ts';

// Lighting for the world. Its pictures are drawn with the Lit render nodes
// (lit-pipeline.ts, Phaser's lighting plus a sun): each pixel is its painted
// colour times the light that reaches it, the sky's colour, the sun or moon
// on the side facing it and any lamp nearby. So a lantern shows its holder
// and the ground around them in their own colours instead of painting a glow
// over them, and nothing gets brighter than lit paint. Characters get a rim
// light too. This is a WebGL effect; without WebGL the sky shades the scene
// with an overlay instead and lights simply do not show.

/** A light in the world, with the seed that keeps its flicker out of step with others. */
export interface LitPoint {
  light: Light;
  point: Phaser.GameObjects.Light;
  seed: number;
}

/** Game objects that show painted pictures and so can be lit. */
const PICTURES = new Set(['Image', 'Sprite', 'TilemapLayer', 'TileSprite']);
/** Of those, the ones Phaser draws as tiles, with its tile batcher. */
const TILED = new Set(['TilemapLayer', 'TileSprite']);

/** Batchers a picture is given as it is made, which the scene's own lighting leaves alone. */
const CHOSEN = new Set<string | undefined>([LIT_FIGURE, LIT_WATER, LIT_LAVA]);

/** A picture with Phaser 4's lighting switch and render node roles. */
type Lightable = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Lighting & Phaser.GameObjects.Components.RenderNodes;

/** The batcher a lit picture draws with, or undefined when it is not lit by us. */
function batcherOf(pic: Lightable): string | undefined {
  return (pic.customRenderNodes as { BatchHandler?: { name: string } }).BatchHandler?.name;
}

/** Lights a picture with one of our batchers; quads also get the submitter that mirrors normal maps. */
function light(pic: Lightable, batcher: string): void {
  pic.setLighting(true);
  if (TILED.has(pic.type)) {
    pic.setRenderNodeRole('BatchHandler', CHOSEN.has(batcher) ? batcher : LIT_TILES);
    return;
  }
  pic.setRenderNodeRole('BatchHandler', batcher);
  pic.setRenderNodeRole('Submitter', LIT_SUBMITTER);
}

/** Lights `copy` the way `pic` is lit, if it is. */
export function lightLike(pic: Phaser.GameObjects.GameObject, copy: Phaser.GameObjects.GameObject): void {
  const batcher = batcherOf(pic as Lightable);
  if (batcher) light(copy as Lightable, batcher);
}

/**
 * Turns on lighting for `scene` and lights every picture added to it that
 * sits below `labelDepth` (names and bars stay readable). Returns false when
 * there is no WebGL, so the caller shades the scene another way.
 */
export function lightScene(scene: Phaser.Scene, labelDepth: number): boolean {
  if (scene.game.renderer.type !== Phaser.WEBGL) return false;
  scene.lights.enable().setAmbientColor(0xffffff);
  let added: Phaser.GameObjects.GameObject[] = [];
  const onAdded = (o: Phaser.GameObjects.GameObject) => { added.push(o); };
  // Depth is set just after an object is added, so its lighting is chosen
  // once the frame is built, before it is drawn.
  const onPreRender = () => {
    for (const o of added) {
      const pic = o as Lightable & Phaser.GameObjects.Image;
      // Characters were already given the figure batcher, with its rim light, and water its own;
      // contact shadows and luminous atmosphere sprites opt out via `unlit`.
      if (pic.active && PICTURES.has(o.type) && pic.depth < labelDepth && !CHOSEN.has(batcherOf(pic)) && !pic.getData('unlit')) light(pic, LIT);
    }
    added = [];
  };
  scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdded);
  scene.events.on(Phaser.Scenes.Events.PRE_RENDER, onPreRender);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    scene.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, onAdded);
    scene.events.off(Phaser.Scenes.Events.PRE_RENDER, onPreRender);
  });
  return true;
}

/** Lights a character, creature or what they hold with the rim light that keeps them readable. */
export function litFigure<T extends Phaser.GameObjects.Image>(scene: Phaser.Scene, pic: T): T {
  if (scene.lights.active) light(pic, LIT_FIGURE);
  return pic;
}

/** Lights a layer of water or lava tiles, whose painted picture sways as they are drawn (water-node.ts). */
export function litWater(layer: Phaser.Tilemaps.TilemapLayer, lava: boolean): void {
  light(layer, lava ? LIT_LAVA : LIT_WATER);
}

/** Sets the light everything gets with no lamp near: the sky's colour, with the sun or moon and the sky's all-round share. */
export function setSkyLight(scene: Phaser.Scene, color: number, sun: Sun, fill: number): void {
  scene.lights.setAmbientColor(color);
  setSun(sun, fill);
}

/** Makes a light, or nothing when the scene is not lit. */
export function makeLight(scene: Phaser.Scene, light: Light): LitPoint | undefined {
  if (!scene.lights.active) return undefined;
  const color = Phaser.Display.Color.HexStringToColor(light.color).color;
  const point = scene.lights.addLight(0, 0, light.radius * TILE_PIXELS, color, lightGlow(0));
  return { light, point, seed: Math.random() * 100 };
}

/** Puts a light out for good. */
export function dropLight(scene: Phaser.Scene, lit: LitPoint | undefined): void {
  if (lit) scene.lights.removeLight(lit.point);
}

/** Moves a light to (x, y) and sets how bright it burns at `ms`, brighter the darker it is (0 day to 1 night). */
export function placeLight(lit: LitPoint, x: number, y: number, ms: number, visible: boolean, dark = 0): void {
  lit.point.setPosition(x, y);
  // A Steward can switch the lighting wish off; its lights go dark until it is on again.
  lit.point.setVisible(visible && modOn(LIGHT_MOD));
  lit.point.intensity = lightGlow(dark) * lightStrength(lit.light, ms, lit.seed);
}
