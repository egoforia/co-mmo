import Phaser from 'phaser';
import {
  BIOMES,
  FALLBACK_BUILDING_STYLE,
  TILE_PIXELS,
  Tile,
  buildingArt,
  biomeLook as sharedLook,
  type BiomeId,
  type BiomeLook,
  type BuildingPart,
  type RegionDef,
  type Storey,
  type TileArt,
} from '@co-mmo/shared';
import { reliefFrom } from './normal-maps.ts';
import { CELL_BASE, drawCellNeighbourhood, groundSpan, noteBigGround } from './ground-cells.ts';

// Every picture in the world is art painted by the image model: the approved
// anchors, the biome kit and building art. Nothing here is drawn in code; a
// biome or building whose art is missing borrows the Sanctum's or another
// building's until its own is painted.

const T = TILE_PIXELS;
/** Each tile is extruded by this much so filtered tiles never show seams. */
export const TILE_MARGIN = 2;
/**
 * How the canvases here are kept. Phaser reads back every canvas it is handed
 * as a texture; one kept on the graphics card would stop the game until the
 * card has caught up and sent it.
 */
const KEPT_IN_MEMORY: CanvasRenderingContext2DSettings = { willReadFrequently: true };
const TILE_ORDER: Tile[] = [Tile.Ground, Tile.Path, Tile.Water, Tile.Tree, Tile.Rock, Tile.Blocked, Tile.Floor, Tile.Wall, Tile.Door, Tile.Bridge];

/** How a biome is drawn; a wished biome's kit is painted when its first region is wished. */
export function biomeLook(biome: string): BiomeLook {
  return sharedLook((BIOMES[biome as BiomeId] ? biome : 'sanctum') as BiomeId);
}

const SANCTUM = sharedLook('sanctum');
/** The painted planks where a road crosses water. */
const BRIDGE_ART = 'bridge-planks';

export function lightTint(biome: string): number {
  return BIOMES[biome as BiomeId]?.lightTint ?? 0xffffff;
}

/** The first of these art ids that has loaded. */
function loaded(scene: Phaser.Scene, ...ids: string[]): string | undefined {
  return ids.find((id) => scene.textures.exists(id));
}

/**
 * Draws the region's tiles into one strip, indexed by Tile value. Trees and
 * rocks sit on plain ground here; their sprites are placed separately so
 * they can overlap and depth-sort with players.
 */
export function registerTileset(scene: Phaser.Scene, def: RegionDef): string {
  const look = biomeLook(def.biome);
  const sanctum = SANCTUM;
  // Named by the art it uses, so a biome painted later gets a fresh strip.
  const key = `tileset-${def.id}-${[look.ground, look.path, look.water].map((id) => (scene.textures.exists(id) ? 1 : 0)).join('')}`;
  if (scene.textures.exists(key)) return key;
  const ground = loaded(scene, look.ground, sanctum.ground);
  // A ground picture covering several tiles each way puts each of its cells in a slot of its own.
  const span = groundSpan(scene, ground);
  if (span > 1 && ground) noteBigGround(key, ground, span);
  return tileStrip(scene, key, {
    [Tile.Ground]: ground,
    [Tile.Path]: loaded(scene, look.path, sanctum.path),
    [Tile.Water]: loaded(scene, look.water, sanctum.water),
    [Tile.Tree]: ground,
    [Tile.Rock]: ground,
    [Tile.Blocked]: ground,
    // One painted plank bridge serves every land; a road's own tile until it is painted.
    [Tile.Bridge]: loaded(scene, BRIDGE_ART, look.path, sanctum.path),
    ...buildingTiles(scene, FALLBACK_BUILDING_STYLE),
  }, span > 1 && ground ? { art: ground, span } : undefined);
}

/** A strip with a building style's floor, wall and door tiles in their Tile slots. */
export function registerBuildingTileset(scene: Phaser.Scene, style: string): string {
  const key = `tileset-building-${style}`;
  if (scene.textures.exists(key)) return key;
  return tileStrip(scene, key, buildingTiles(scene, style));
}

/**
 * A strip for a floor above or below the ground: its style's tiles, with the
 * kit pieces it names (a sea cave's rock and floor) in their place once painted.
 */
export function registerStoreyTileset(scene: Phaser.Scene, storey: Storey): string {
  return registerKitTileset(scene, storey.style, storey.art);
}

/**
 * A strip for a building or storey drawn in a kit's pieces: each tile the kit
 * names once it is painted, else the style's own. Planks and paths across it
 * are the kit's walkway, or its floor until that is painted.
 */
export function registerKitTileset(scene: Phaser.Scene, style: string, art: TileArt | undefined): string {
  const floor = art?.floor && loaded(scene, art.floor);
  const wall = art?.wall && loaded(scene, art.wall);
  const path = art?.path && loaded(scene, art.path);
  if (!floor && !wall && !path && !art?.path) return registerBuildingTileset(scene, style);
  const key = `tileset-kit-${style}-${floor ?? ''}-${wall ?? ''}-${path ?? ''}`;
  if (scene.textures.exists(key)) return key;
  const tiles = buildingTiles(scene, style);
  if (floor) Object.assign(tiles, { [Tile.Floor]: floor, [Tile.Door]: path ?? floor });
  if (wall) tiles[Tile.Wall] = wall;
  tiles[Tile.Path] = path ?? tiles[Tile.Floor];
  return tileStrip(scene, key, tiles);
}

/**
 * A painted wall face fitted to one edge of a ground diamond `width` by
 * `height`, rising `rise` pixels: the south edge runs down to the right, the
 * east edge (the same picture mirrored, as buildings may be) down to the
 * left. Its top-left corner is the top of the edge's left end. Undefined
 * until the face is painted.
 */
export function registerWallFace(scene: Phaser.Scene, face: string, side: 'south' | 'east', width: number, height: number, rise: number): string | undefined {
  if (!scene.textures.exists(face)) return undefined;
  const key = `${face}-face-${side}-${width}x${height}-${rise}`;
  if (scene.textures.exists(key)) return key;
  const source = scene.textures.get(face).getSourceImage() as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [width / 2, height / 2 + rise];
  const ctx = canvas.getContext('2d', KEPT_IN_MEMORY)!;
  ctx.imageSmoothingEnabled = false;
  // Across the picture runs along the edge; down it runs straight down the screen.
  const [w, h] = [source.width, source.height];
  const storeys = Math.max(1, Math.round(rise / (height * 2)));
  const stepRise = rise / storeys;
  for (let s = 0; s < storeys; s++) {
    if (side === 'south') ctx.setTransform(width / 2 / w, height / 2 / w, 0, stepRise / h, 0, s * stepRise);
    else ctx.setTransform(-width / 2 / w, height / 2 / w, 0, stepRise / h, width / 2, s * stepRise);
    ctx.drawImage(source, 0, 0);
  }
  // Bake a subtle upward-fading ambient occlusion band along the bottom foot of
  // the wall so masonry and cliff faces feel grounded onto stone and moss.
  const aoPx = Math.min(12, Math.max(4, rise * 0.18));
  const aoH = Math.min(h, aoPx * (h / stepRise));
  if (side === 'south') ctx.setTransform(width / 2 / w, height / 2 / w, 0, stepRise / h, 0, (storeys - 1) * stepRise);
  else ctx.setTransform(-width / 2 / w, height / 2 / w, 0, stepRise / h, width / 2, (storeys - 1) * stepRise);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const grad = ctx.createLinearGradient(0, h - aoH, 0, h);
  grad.addColorStop(0, 'rgba(10, 12, 22, 0)');
  grad.addColorStop(1, 'rgba(10, 12, 22, 0.42)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h - aoH, w, aoH);
  ctx.restore();
  scene.textures.addCanvas(key, canvas);
  return key;
}

/**
 * A painted wall coping cap fitted to the top edge of a wall: runs along the
 * edge of a diamond `width` by `height`, with a fixed thickness `thickness`
 * (share of a tile, default 1/8).
 */
export function registerWallCopingCap(
  scene: Phaser.Scene,
  face: string,
  side: 'south' | 'east',
  width: number,
  height: number,
  thickness = 1 / 8,
): string | undefined {
  if (!scene.textures.exists(face)) return undefined;
  const key = `${face}-cap-${side}-${width}x${height}-${thickness}`;
  if (scene.textures.exists(key)) return key;
  const source = scene.textures.get(face).getSourceImage() as CanvasImageSource & { width: number; height: number };
  const canvas = document.createElement('canvas');
  const tw = Math.round((width / 2) * thickness);
  const th = Math.round((height / 2) * thickness);
  canvas.width = Math.ceil(width / 2 + tw);
  canvas.height = Math.ceil(height / 2 + th);
  const ctx = canvas.getContext('2d', KEPT_IN_MEMORY)!;
  ctx.imageSmoothingEnabled = false;
  ctx.save();
  ctx.beginPath();
  if (side === 'south') {
    ctx.moveTo(tw, 0);
    ctx.lineTo(tw + width / 2, height / 2);
    ctx.lineTo(width / 2, height / 2 + th);
    ctx.lineTo(0, th);
  } else {
    ctx.moveTo(width / 2, 0);
    ctx.lineTo(0, height / 2);
    ctx.lineTo(tw, height / 2 + th);
    ctx.lineTo(width / 2 + tw, th);
  }
  ctx.closePath();
  ctx.clip();
  if (side === 'south') {
    ctx.setTransform(width / 2 / source.width, height / 2 / source.width, -tw / source.height, th / source.height, tw, 0);
  } else {
    ctx.setTransform(-width / 2 / source.width, height / 2 / source.width, tw / source.height, th / source.height, width / 2, 0);
  }
  ctx.drawImage(source, 0, 0);
  ctx.restore();
  scene.textures.addCanvas(key, canvas);
  return key;
}

/** A building style's inside tiles, each falling back to the fallback style's. */
function buildingTiles(scene: Phaser.Scene, style: string): Partial<Record<Tile, string>> {
  const part = (p: BuildingPart) => loaded(scene, buildingArt(style, p), buildingArt(FALLBACK_BUILDING_STYLE, p));
  return { [Tile.Floor]: part('floor'), [Tile.Wall]: part('wall'), [Tile.Door]: part('door') };
}

/**
 * Copies art tiles into one strip texture, each extruded so filtered tiles
 * never show seams. A big ground picture's cells follow the Tile slots, from
 * CELL_BASE on, row by row.
 */
function tileStrip(scene: Phaser.Scene, key: string, sources: Partial<Record<Tile, string>>, big?: { art: string; span: number }): string {
  const step = T + TILE_MARGIN * 2;
  const canvas = document.createElement('canvas');
  canvas.width = step * (big ? CELL_BASE + big.span * big.span : Math.max(...TILE_ORDER) + 1);
  canvas.height = step;
  const ctx = canvas.getContext('2d', KEPT_IN_MEMORY)!;
  // Pixel art stays crisp when the art is scaled to the tile.
  ctx.imageSmoothingEnabled = false;
  const slots: [number, string, number, number][] = [];
  for (const tile of TILE_ORDER) {
    const art = sources[tile];
    if (art) slots.push([tile, art, 0, 0]);
  }
  for (let c = 0; big && c < big.span * big.span; c++) slots.push([CELL_BASE + c, big.art, (c % big.span) * T, Math.floor(c / big.span) * T]);
  for (const [slot, art, sx, sy] of slots) {
    const source = scene.textures.get(art).getSourceImage() as CanvasImageSource;
    const x = slot * step;
    // A tile picture is drawn whole at the tile's size; a big ground picture gives one cell (the first, in the Tile slots).
    if (art === big?.art) ctx.drawImage(source, sx, sy, T, T, x + TILE_MARGIN, TILE_MARGIN, T, T);
    else ctx.drawImage(source, x + TILE_MARGIN, TILE_MARGIN, T, T);
    // Extrude the edges so linear filtering samples matching colours.
    ctx.drawImage(canvas, x + TILE_MARGIN, TILE_MARGIN, T, 1, x + TILE_MARGIN, 0, T, TILE_MARGIN);
    ctx.drawImage(canvas, x + TILE_MARGIN, TILE_MARGIN + T - 1, T, 1, x + TILE_MARGIN, T + TILE_MARGIN, T, TILE_MARGIN);
    ctx.drawImage(canvas, x + TILE_MARGIN, 0, 1, step, x, 0, TILE_MARGIN, step);
    ctx.drawImage(canvas, x + TILE_MARGIN + T - 1, 0, 1, step, x + T + TILE_MARGIN, 0, TILE_MARGIN, step);
  }
  scene.textures.addCanvas(key, canvas);
  return key;
}

/** How far each diamond runs past its edges, in the square tile's pixels, so neighbours overlap and no seam shows between them. */
export const DIAMOND_BLEED = 3;
/** Room round each diamond in its strip, so filtering at its tips reads its own paint. */
export const DIAMOND_PAD = 8;

/**
 * The tiles of a square tile strip turned 45 degrees and squashed to half
 * height, for the isometric camera: each painted tile becomes a diamond
 * `width` by `height`, in the same slot. The square's top-left corner is the
 * diamond's top, its east edge runs down to the right and its south edge
 * down to the left. Nothing new is painted: these are the same tiles, turned.
 */
export function registerDiamondTileset(scene: Phaser.Scene, square: string, width: number, height: number): string {
  const key = width === 160 && height === 80 ? `${square}-diamond` : `${square}-diamond-${width}x${height}`;
  if (scene.textures.exists(key)) return key;
  const source = scene.textures.get(square).getSourceImage() as HTMLCanvasElement;
  const step = T + TILE_MARGIN * 2;
  const slots = Math.round(source.width / step);
  const [slotW, slotH] = [width + DIAMOND_PAD * 2, height + DIAMOND_PAD * 2];
  const strip = () => {
    const canvas = document.createElement('canvas');
    canvas.width = slotW * slots;
    canvas.height = slotH;
    return canvas;
  };
  const art = strip();
  // The same diamonds running on to fill their slots: the light's map is
  // worked out from these, so a diamond's edge does not read as an outline.
  const shape = strip();
  // One tile three by three, so a diamond can run past its edges into the paint that repeats there.
  const tiled = document.createElement('canvas');
  tiled.width = tiled.height = T * 3;
  const slot = document.createElement('canvas');
  [slot.width, slot.height] = [slotW, slotH];
  const tctx = tiled.getContext('2d', KEPT_IN_MEMORY)!;
  const sctx = slot.getContext('2d', KEPT_IN_MEMORY)!;
  // Room enough to fill a slot's corners, which lie this far past the square's edges.
  const fill = Math.ceil(T / 2 + DIAMOND_PAD * T * (1 / width + 1 / height)) + 2;
  for (let k = 0; k < slots; k++) {
    tctx.clearRect(0, 0, tiled.width, tiled.height);
    // A big ground picture's cell runs on into its own neighbours; any other tile into copies of itself.
    if (!drawCellNeighbourhood(scene, tctx, square, k)) {
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 3; i++) tctx.drawImage(source, k * step + TILE_MARGIN, TILE_MARGIN, T, T, i * T, j * T, T, T);
      }
    }
    for (const [out, grow] of [[art, DIAMOND_BLEED], [shape, fill]] as const) {
      // Drawn in a slot of its own first, whose edges keep it out of its neighbours' slots.
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, slotW, slotH);
      sctx.setTransform(width / 2 / T, height / 2 / T, -width / 2 / T, height / 2 / T, DIAMOND_PAD + width / 2, DIAMOND_PAD);
      sctx.drawImage(tiled, T - grow, T - grow, T + grow * 2, T + grow * 2, -grow, -grow, T + grow * 2, T + grow * 2);
      out.getContext('2d', KEPT_IN_MEMORY)!.drawImage(slot, k * slotW, 0);
    }
  }
  reliefFrom(art, shape);
  scene.textures.addCanvas(key, art);
  return key;
}

/**
 * A tree, palm, cactus or rock for a biome, from its biome kit; a biome
 * without one borrows the Sanctum's.
 */
export function propTexture(scene: Phaser.Scene, biome: string, kind: 'tree' | 'rock', variant: number): string | undefined {
  for (const look of [biomeLook(biome), SANCTUM]) {
    const art = (kind === 'rock' ? look.rocks : look.trees).filter((id) => scene.textures.exists(id));
    if (art.length) return art[variant % art.length]!;
  }
  return undefined;
}

export { rampTexture, stairTexture, type TextureRegistry } from './stair-art.ts';


