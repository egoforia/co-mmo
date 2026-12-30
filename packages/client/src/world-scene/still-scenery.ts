// Trees and rocks, which never move, drawn from corners kept on the graphics
// card (still-pipeline.ts) instead of as a picture each. They are sorted by
// depth once, when a chunk of land is drawn or let go. Each frame the list of
// what else is on screen is walked, and between one walker or wall and the
// next goes the run of scenery that stands between them (still-runs.ts), so
// walkers still pass behind and in front of every tree.

import Phaser from 'phaser';
import { LIT_STILL, STILL_PAGE, type LitStill, type StillQuad } from '../still-pipeline.ts';
import { boxOnScreen } from './cull.ts';
import { type Run, type Still, sortStills, stillRuns, weave } from './still-runs.ts';

/** A picture as it stands: its middle and foot on the screen plane, as an image with this origin would. */
export interface Standing {
  x: number;
  y: number;
  originX: number;
  originY: number;
  scale: number;
  flip: boolean;
  depth: number;
}

type Placed = Still & StillQuad & { key: string };

/** The still scenery of one chunk, shown, shaded and let go together. */
export class StillGroup extends Phaser.GameObjects.GameObject {
  readonly stills: Placed[] = [];
  private shown = true;
  private tint = 0xffffff;

  constructor(private readonly scenery: StillScenery) {
    super(scenery.scene, 'StillGroup');
  }

  /** Stands a picture on its land. `kind` names the pictures drawn together, such as a land's trees and rocks. */
  stand(kind: string, key: string, at: Standing): void {
    const { realWidth, realHeight } = this.scene.textures.getFrame(key)!;
    const [width, height] = [realWidth * at.scale, realHeight * at.scale];
    const left = at.x - width * at.originX;
    const top = at.y - height * at.originY;
    this.stills.push({ key, left, top, right: left + width, bottom: top + height, flip: at.flip, depth: at.depth, tint: this.tint, ...this.scenery.place(kind, key) });
    this.scenery.changed();
  }

  get visible(): boolean {
    return this.shown;
  }

  /** Phaser hides whatever it lets go this way, so it must be allowed: when it was not, letting go of land stopped the game. */
  set visible(shown: boolean) {
    this.setVisible(shown);
  }

  setVisible(shown: boolean): this {
    if (shown !== this.shown) this.scenery.changed();
    this.shown = shown;
    return this;
  }

  setTint(tint: number): this {
    this.tint = tint;
    for (const s of this.stills) s.tint = tint;
    this.scenery.changed();
    return this;
  }

  override destroy(fromScene?: boolean): void {
    if (!this.scene) return;
    this.scenery.drop(this);
    super.destroy(fromScene);
  }
}

/** What a camera draws in its list: here, one run of the stills. */
interface RunView {
  blendMode: number;
  run: Run;
  first: boolean;
  renderWebGLStep: (renderer: unknown, me: RunView, context: Phaser.Renderer.WebGL.DrawingContext) => void;
}

/** All the still scenery of a scene. */
class StillScenery {
  private readonly groups = new Set<StillGroup>();
  private readonly pages: { kind: string; keys: string[] }[] = [];
  private sorted: Placed[] = [];
  private stale = false;
  private readonly views: RunView[] = [];

  constructor(readonly scene: Phaser.Scene, private readonly node: LitStill) {
    const cameras = scene.cameras;
    const others = cameras.getVisibleChildren;
    cameras.getVisibleChildren = (children, camera) => {
      const seen = others.call(cameras, children, camera);
      return camera === cameras.main ? this.among(seen as Listed[], camera) : seen;
    };
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      cameras.getVisibleChildren = others;
      scenes.delete(scene);
    });
  }

  group(): StillGroup {
    const group = new StillGroup(this);
    this.groups.add(group);
    return group;
  }

  drop(group: StillGroup): void {
    if (this.groups.delete(group)) this.changed();
  }

  /** The corners must be sent again before the next frame. */
  changed(): void {
    this.stale = true;
  }

  /** The page and slot of a picture: pictures of one kind share pages, so that they are drawn together. */
  place(kind: string, key: string): { page: number; slot: number } {
    let page = this.pages.findIndex((p) => p.kind === kind && (p.keys.includes(key) || p.keys.length < STILL_PAGE));
    if (page < 0) page = this.pages.push({ kind, keys: [] }) - 1;
    const { keys } = this.pages[page]!;
    const slot = keys.indexOf(key);
    return { page, slot: slot < 0 ? keys.push(key) - 1 : slot };
  }

  /** What the camera draws, with the runs of still scenery in their places. */
  private among(seen: Listed[], camera: Phaser.Cameras.Scene2D.Camera): Listed[] {
    if (this.stale) this.send();
    if (!this.sorted.length) return seen;
    const { left, right, top, bottom } = camera.worldView;
    // Names and the like lie over all of it: no still is ever compared with them.
    const nearest = this.sorted.at(-1)!.depth;
    const runs = stillRuns(this.sorted, seen.map((o) => ({ depth: o.depth, box: o.depth < nearest ? boxOnScreen(o) : undefined })), { left, right, top, bottom });
    return weave(seen, runs, (run, i) => {
      const view = (this.views[i] ??= { blendMode: Phaser.BlendModes.NORMAL, run, first: i === 0, renderWebGLStep: (_, me, context) => this.draw(me, context) });
      view.run = run;
      return view as unknown as Listed;
    });
  }

  private send(): void {
    this.stale = false;
    const shown = [...this.groups].filter((g) => g.visible).flatMap((g) => g.stills);
    this.sorted = sortStills(shown).slice(0, this.node.room);
    this.node.send(this.sorted);
  }

  private draw({ run, first }: RunView, context: Phaser.Renderer.WebGL.DrawingContext): void {
    const { textures, game } = this.scene;
    const flat = (game.renderer as Phaser.Renderer.WebGL.WebGLRenderer).normalTexture;
    // Looked up each time: a picture's normal map arrives after it, and may be painted anew.
    const units = this.pages[run.page]!.keys.flatMap((key) => {
      const texture = textures.get(key);
      return [texture.source[0]!.glTexture!, texture.dataSource[0]?.glTexture ?? flat];
    });
    this.node.drawRun(context, units, run.from, run.to, first);
  }
}

type Listed = Phaser.GameObjects.GameObject & { depth: number };

const scenes = new WeakMap<Phaser.Scene, StillScenery>();

/** A new group of still scenery in a scene; none without WebGL or lighting, where scenery stands as ordinary images. */
export function stillGroup(scene: Phaser.Scene): StillGroup | undefined {
  const { renderer } = scene.game;
  if (renderer.type !== Phaser.WEBGL || !scene.lights.active) return undefined;
  let scenery = scenes.get(scene);
  if (!scenery) {
    const node = (renderer as Phaser.Renderer.WebGL.WebGLRenderer).renderNodes.getNode(LIT_STILL) as LitStill;
    scenes.set(scene, (scenery = new StillScenery(scene, node)));
  }
  return scenery.group();
}
