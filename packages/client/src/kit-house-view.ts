import Phaser from 'phaser';
import { buildingKit, fitOf, hashString } from '@co-mmo/shared';
import { PROJECTION } from './projection.ts';
import { floorDepthOffset, floorLift } from './world-scene/depth.ts';
import { TilePieceArt } from './tile-piece-art.ts';
import { STRIP, depthAt, fittedAt, standing, type Floor } from './tile-stand.ts';

// Kit houses in the world, for the isometric camera: the server draws each
// view of a house (its outside, and a cutaway per storey) on one frame, with
// a normal map so the game's light falls on it. Here those pictures are
// loaded and stood on the house's floor, cut into upright strips so a walker
// can pass behind the house and in front of it. Set pieces and furniture
// wider than a tile stand the same way on their footprints.

type KitHouseInfo = buildingKit.KitHouseInfo;
type Frame = NonNullable<KitHouseInfo['frame']>;

/** A region's kit houses, as the server offers them. */
export type HouseSource = (region: string) => Promise<KitHouseInfo[]>;

/** A house's pictures, loaded, and how they stand on its floor. */
export interface KnownHouse {
  frame: Frame;
  /** Texture keys of its outside and its ground storey's cutaway. */
  outside: string;
  inside: string;
  /** The views the server offers of it, to load an upper storey's cutaway once someone goes near. */
  info: KitHouseInfo;
  /** Texture keys of its upper storeys' cutaways loaded so far, by floor. */
  upper: Map<number, string>;
}

/** How far up a house's picture a storey's floor lies, in bays along the ground: floor 1 is the first storey up. (The kit's sizes are named in full: taking the namespace apart would bundle all of the 3D kit.) */
const floorRise = (floor: number): number => (floor * buildingKit.K.H + buildingKit.K.floorUp) * buildingKit.C30 * buildingKit.R2;

/**
 * An upper storey's cutaway without the storeys it was drawn standing on:
 * everything below the foot of its near walls is cut off. The floors under
 * us are stood on their own (world-scene/below.ts), where the game puts them.
 */
function storeyOnly(img: HTMLImageElement, frame: Frame, floor: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
  const g = canvas.getContext('2d')!;
  const [ox, oy] = frame.origin;
  // The near walls' outer faces stand a little out from the floor's edge.
  const corner = oy + (buildingKit.K.t - floorRise(floor)) * frame.u;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(canvas.width, 0);
  g.lineTo(canvas.width, corner - (canvas.width - ox) / 2);
  g.lineTo(ox, corner);
  g.lineTo(0, corner - ox / 2);
  g.closePath();
  g.clip();
  g.drawImage(img, 0, 0);
  return canvas;
}

/**
 * Loads the pictures and normal maps of kit house views, each once, by the URL it came from.
 * Regions drawn side by side can share a house look (the same key), and each
 * asks for it at once: they share one load, because a second load of the same
 * picture would swap the texture out from under the strips the first already
 * stood, and drawing those stops the game.
 */
export class HouseArt {
  private readonly loaded = new Map<string, { url: string; done: Promise<boolean> }>();
  /** Houses whose pictures have loaded, by house key (buildingKit.kitHouse). */
  private readonly known = new Map<string, KnownHouse>();
  /** The pieces buildings drawn tile by tile are made of. */
  readonly tiles: TilePieceArt;

  constructor(private readonly scene: Phaser.Scene) {
    this.tiles = new TilePieceArt(scene);
  }

  /** Notes a house's loaded pictures, so a land drawn again stands it at once (the world editor draws a land again on every change). */
  remember(house: string, known: KnownHouse): void {
    this.known.set(house, known);
  }

  /** A house's pictures from before, while they are still loaded. */
  recall(house: string): KnownHouse | undefined {
    const known = this.known.get(house);
    return known && this.scene.textures.exists(known.outside) && this.scene.textures.exists(known.inside) ? known : undefined;
  }

  /** The texture key of a house view's picture once it and its normal map have loaded, or undefined if one would not load. `floor`: an upper storey's, cut off from the storeys under it. */
  async view(info: KitHouseInfo, view: string, floor = 0): Promise<string | undefined> {
    const maps = info.views?.[view];
    if (!maps) return undefined;
    // Named by its picture too: a new picture is a texture of its own, never one swapped in under strips standing now.
    const key = `kit-house-${info.key}-${view}-${hashString(maps.picture).toString(36)}`;
    // The normal map goes first, so the light never works one out for the picture itself.
    const { frame } = info;
    const cut = floor > 0 && frame ? (img: HTMLImageElement) => storeyOnly(img, frame, floor) : undefined;
    const ok = (await this.load(`${key}-normal`, maps.normal, cut)) && (await this.load(key, maps.picture, cut));
    return ok ? key : undefined;
  }

  private load(key: string, url: string, cut?: (img: HTMLImageElement) => HTMLCanvasElement): Promise<boolean> {
    const known = this.loaded.get(key);
    if (known?.url === url) return known.done;
    const done = this.fetch(key, url, cut);
    this.loaded.set(key, { url, done });
    // A picture that would not load may be asked for again later.
    void done.then((ok) => {
      if (!ok && this.loaded.get(key)?.done === done) this.loaded.delete(key);
    });
    return done;
  }

  private async fetch(key: string, url: string, cut?: (img: HTMLImageElement) => HTMLCanvasElement): Promise<boolean> {
    const { textures } = this.scene;
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
    } catch {
      return false;
    }
    // A newer picture for this key was asked for while this one loaded.
    if (this.loaded.get(key)?.url !== url) return false;
    if (textures.exists(key)) textures.remove(key);
    // A canvas is as good a source as a picture to Phaser; only its types want the picture.
    textures.addImage(key, cut ? (cut(img) as unknown as HTMLImageElement) : img);
    return true;
  }
}

/**
 * Stands a house view on its floor as upright strips. Each strip sorts by
 * the house's edge at its place on screen: an outside by its near walls
 * (south and east), so whoever is behind the house is hidden by it all, roof
 * included; a cutaway by its far walls (north and west), so whoever is in
 * the room stands in front of them. An upper `storey`'s cutaway stands with
 * its floor where the game walks that storey (the kit's storeys are taller).
 */
export function standHouse(scene: Phaser.Scene, texture: string, frame: Frame, floor: Floor, outside: boolean, storey = 0): Phaser.GameObjects.Image[] {
  const { left: L, top: T, right: R, bottom: B } = floor;
  // The picture is pinned by the kit's corner, the floor's south-east corner, and scaled so a bay spans its tiles.
  const corner = PROJECTION.toScreen(R, B);
  const scale = (PROJECTION.toScreen(R, B - buildingKit.BAY_TILES).x - corner.x) / frame.u;
  const run: [number, number][] = outside ? [[L, B], [R, B], [R, T]] : [[L, B], [L, T], [R, T]];
  const y = storey ? corner.y + floorRise(storey) * frame.u * scale - floorLift(storey) : corner.y;
  const strips: Phaser.GameObjects.Image[] = [];
  for (let x0 = 0; x0 < frame.width; x0 += STRIP) {
    const w = Math.min(STRIP, frame.width - x0);
    const middle = corner.x + (x0 + w / 2 - frame.origin[0]) * scale;
    const strip = scene.add.image(corner.x, y, texture).setOrigin(frame.origin[0] / frame.width, frame.origin[1] / frame.height);
    strip.setScale(scale).setCrop(x0, 0, w, frame.height).setDepth(floorDepthOffset(storey) + depthAt(middle, run));
    strips.push(strip);
  }
  return strips;
}

/**
 * Stands only the bottom of a house's outside: in each strip, its near walls
 * from the ground up `rise` screen pixels, everything above (upper storeys,
 * roof) cut away. Seen from upstairs, this is the ground floor under us, in
 * the walls the house shows from outside; the storey above covers the cut.
 * Each strip is cut level at the highest point its near edge reaches, so the
 * cut never falls below the top of the walls.
 */
export function standHouseBottom(scene: Phaser.Scene, texture: string, frame: Frame, floor: Floor, rise: number): Phaser.GameObjects.Image[] {
  const { left: L, top: T, right: R, bottom: B } = floor;
  const corner = PROJECTION.toScreen(R, B);
  const scale = (PROJECTION.toScreen(R, B - buildingKit.BAY_TILES).x - corner.x) / frame.u;
  const run: [number, number][] = [[L, B], [R, B], [R, T]];
  const edge = run.map(([x, y]) => PROJECTION.toScreen(x, y));
  // The ground line of the near walls at screen x, between the run's ends.
  const groundAt = (x: number): number => {
    if (x <= edge[0]!.x) return edge[0]!.y;
    for (let i = 1; i < edge.length; i++) {
      const [a, b] = [edge[i - 1]!, edge[i]!];
      if (x <= b.x) return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
    }
    return edge[edge.length - 1]!.y;
  };
  const strips: Phaser.GameObjects.Image[] = [];
  for (let x0 = 0; x0 < frame.width; x0 += STRIP) {
    const w = Math.min(STRIP, frame.width - x0);
    const [sx0, sx1] = [corner.x + (x0 - frame.origin[0]) * scale, corner.x + (x0 + w - frame.origin[0]) * scale];
    const inside = edge.filter((p) => p.x > sx0 && p.x < sx1).map((p) => p.y);
    const highest = Math.min(groundAt(sx0), groundAt(sx1), ...inside);
    // From screen y to the picture's own rows.
    const cut = Math.max(0, Math.floor(frame.origin[1] + (highest - rise - corner.y) / scale));
    if (cut >= frame.height) continue;
    const middle = (sx0 + sx1) / 2;
    const strip = scene.add.image(corner.x, corner.y, texture).setOrigin(frame.origin[0] / frame.width, frame.origin[1] / frame.height);
    strip.setScale(scale).setCrop(x0, cut, w, frame.height - cut).setDepth(depthAt(middle, run));
    strips.push(strip);
  }
  return strips;
}

/**
 * Stands a picture of a thing on the tiles it covers, as `standing` plans
 * it: one picture, or upright strips sorted by the near edges of its tiles.
 * `mirrored` shows it flipped left to right (a ramp painted rising north,
 * climbing west): its tiles lie across the other grid line, and the diamond
 * they make is the painted one mirrored.
 */
export function standOnTiles(scene: Phaser.Scene, texture: string, floor: Floor, fitted: boolean, mirrored = false): Phaser.GameObjects.Image[] {
  const frame = scene.textures.getFrame(texture);
  const plan = standing(floor, { width: frame.width, height: frame.height }, fitted);
  // Moved and trimmed as the Owner fitted it in the Art Studio; it still sorts by its tiles.
  const at = fittedAt(plan, fitOf(texture), mirrored);
  return plan.strips.map((s) => {
    // Mirrored in strips: Phaser flips a cropped picture's strip in place (its
    // own columns, mirrored where they stand), so each strip is a frame of
    // its own, cut from the columns that show there once the whole picture
    // is mirrored, and flipped by itself.
    if (mirrored && plan.strips.length > 1) {
      const from = frame.width - s.x0 - s.width;
      const key = `mirror-strip:${from}:${s.width}`;
      const source = scene.textures.get(texture);
      if (!source.has(key)) {
        // Adding a frame makes it the texture's default in Phaser; the whole picture stays the default.
        const first = source.firstFrame;
        source.add(key, 0, frame.cutX + from, frame.cutY, s.width, frame.height);
        source.firstFrame = first;
      }
      return scene.add.image(at.x + (s.x0 - frame.width / 2) * at.scale, at.y, texture, key).setOrigin(0, plan.originY).setScale(at.scale).setFlipX(true).setDepth(s.depth);
    }
    const img = scene.add.image(at.x, at.y, texture).setOrigin(0.5, plan.originY).setScale(at.scale).setFlipX(mirrored);
    if (plan.strips.length > 1) img.setCrop(s.x0, 0, s.width, frame.height);
    return img.setDepth(s.depth);
  });
}
