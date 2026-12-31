// Buildings drawn tile by tile, standing in a drawn land. Each is put together
// from its look's shared pieces (tile-piece-art.ts): its outside while we are
// away, the storey we are on once we come close, and from upstairs the
// storeys under us. Each of those is stood the first time it is looked at.

import type Phaser from 'phaser';
import { BUILDING_STYLES, tileBuildingAt, type RegionMap, type TileBuilding } from '@co-mmo/shared';
import type { LoadedPieces, TilePieceArt } from '../tile-piece-art.ts';
import { markScenery } from './park.ts';
import { TILE_PIECE_SCALE, cutawayPieces, outsidePieces, rowsCut, tileShowing, underPieces, type PlacedPiece, type TileShowing } from './tile-layers.ts';
import { setDepthShade, setShown } from './types.ts';

/** How long a building takes to open or close as we come and go, in ms. */
const FADE_MS = 350;

/** A tile building as drawn. */
export interface TileBuildingView {
  building: TileBuilding;
  /** The region's top-left corner in the world, in tiles. */
  ox: number;
  oy: number;
  /** Furniture, stairs and their labels on its ground floor, seen only while that is open. */
  room: Phaser.GameObjects.GameObject[];
  /** Its look's pieces, once loaded; until then only its room shows. */
  art?: LoadedPieces;
  /** What it shows now, once it has been shown at all. */
  showing?: TileShowing;
  /** What it was last told to show, to skip telling it again. */
  told?: string;
  /** The tall walls of the storey opened up now, see-through while they stand in front of us (edge-walls.ts). */
  walls: Phaser.GameObjects.Image[];
  /** The pictures stood so far, by what they show ('outside', 'cut 1', 'under 2'), with the storey each belongs to. */
  stood: Map<string, { storey: number; image: Phaser.GameObjects.Image }[]>;
}

/** The part of a drawn region tile buildings live in. */
interface Land {
  map: RegionMap;
  objects: Phaser.GameObjects.GameObject[];
  tileBuildings?: TileBuildingView[];
}

/** The views of a land's tile buildings, before anything of them is drawn. */
export function tileBuildingViews(map: RegionMap): TileBuildingView[] {
  const [ox, oy] = [map.def.at.x * map.width, map.def.at.y * map.height];
  return (map.tileBuildings ?? []).map((building) => ({ building, ox, oy, room: [], walls: [], stood: new Map() }));
}

/** The view of the tile building whose ground floor covers a tile, if any. */
export function tileViewAt(views: TileBuildingView[], map: RegionMap, x: number, y: number): TileBuildingView | undefined {
  const b = views.length ? tileBuildingAt(map, x, y) : undefined;
  return b && views.find((v) => v.building === b);
}

/** Gives a building its look's pieces, dropping what was stood in older ones. */
function dress(region: Land, v: TileBuildingView, art: LoadedPieces): void {
  if (v.art === art) return;
  const old = new Set<Phaser.GameObjects.GameObject>([...v.stood.values()].flat().map((s) => s.image));
  for (const o of old) o.destroy();
  if (old.size) region.objects = region.objects.filter((o) => !old.has(o));
  v.stood.clear();
  v.walls = [];
  v.art = art;
  v.told = undefined;
}

const lookOf = (v: TileBuildingView) => BUILDING_STYLES[v.building.style]?.kit;

/** Dresses at once every tile building of a land just drawn whose look has loaded before. */
export function dressKnownTileBuildings(region: Land, art: TilePieceArt): void {
  for (const v of region.tileBuildings ?? []) {
    const known = art.recall(lookOf(v) ?? '');
    if (known) dress(region, v, known);
  }
}

/** Loads the looks a land's tile buildings wear and dresses each, telling `onDressed` when any changed. */
export async function dressTileBuildings(region: Land, art: TilePieceArt, still: () => boolean, onDressed: () => void): Promise<void> {
  const looks = new Set((region.tileBuildings ?? []).filter((v) => !v.art).map(lookOf));
  await Promise.all([...looks].map(async (look) => {
    const pieces = look ? await art.load(look) : undefined;
    if (!pieces || !still()) return;
    for (const v of region.tileBuildings ?? []) if (lookOf(v) === look) dress(region, v, pieces);
    onDressed();
  }));
}

/** Stands one set of pieces, hidden, the first time it is asked for. */
function stand(scene: Phaser.Scene, region: Land, v: TileBuildingView, name: string, lay: () => PlacedPiece[]): void {
  if (!v.art || v.stood.has(name)) return;
  const { texture, pieces } = v.art;
  const stood = lay().flatMap((p) => {
    const at = pieces[p.piece];
    if (!at) return [];
    const [, , w, h, pinX, pinY] = at;
    const cut = rowsCut(at, p.rise);
    if (cut >= h) return [];
    const image = scene.add.image(p.x, p.y, texture, p.piece).setOrigin(pinX / w, pinY / h).setScale(TILE_PIECE_SCALE).setDepth(p.depth).setVisible(false);
    if (cut) image.setCrop(0, cut, w, h - cut);
    return [{ storey: p.storey, image }];
  });
  v.stood.set(name, stood);
  const images = stood.map((s) => s.image);
  region.objects.push(...images);
  markScenery(images);
}

/** Everything a land's tile buildings are drawn with, which only showTileBuildings shows and hides. */
export function tileBuildingObjects(region: Land): Phaser.GameObjects.GameObject[] {
  return (region.tileBuildings ?? []).flatMap((v) => [...v.room, ...[...v.stood.values()].flat().map((s) => s.image)]);
}

/** A building's inside walls taller than this, in pixels, can hide someone standing behind them. */
const TALL = 200;

/** The tall walls among the pictures of an opened storey. */
const tallWalls = (images: Phaser.GameObjects.Image[]) => images.filter((o) => /^(wall|corner-cut|tower)\//.test(o.frame.name) && o.displayHeight > TALL);

/** How solid a thing is drawn when nothing fades it (a foot shadow is see-through to begin with). */
function fullAlpha(o: Phaser.GameObjects.GameObject): number {
  const kept = o.getData('fullAlpha') as number | undefined;
  if (kept !== undefined) return kept;
  const alpha = (o as Partial<Phaser.GameObjects.Components.AlphaSingle>).alpha ?? 1;
  o.setData('fullAlpha', alpha);
  return alpha;
}

/** Shows or hides things, fading when a building opens or closes in front of us. */
function turn(scene: Phaser.Scene, objects: Phaser.GameObjects.GameObject[], on: boolean, fade: boolean): void {
  const from = new Map<number, Phaser.GameObjects.GameObject[]>();
  for (const o of objects) {
    const full = fullAlpha(o);
    scene.tweens.killTweensOf(o);
    const pic = o as unknown as Phaser.GameObjects.Components.AlphaSingle & Phaser.GameObjects.Components.Visible;
    if (!fade) {
      pic.setAlpha(full);
      setShown(o, on);
      continue;
    }
    if (on && !pic.visible) pic.setAlpha(0);
    if (!on && !pic.visible) continue;
    setShown(o, true);
    from.set(full, [...(from.get(full) ?? []), o]);
  }
  // What comes in rises fast and what goes out falls late (sin and cos of the same quarter turn), so halfway
  // both are still 0.7 solid and the ground hardly shows through; two even fades left it a quarter seen.
  // Unlike a kit house, the outside cannot simply fade over a solid inside: their pieces sort tile by tile among each other.
  for (const [full, targets] of from) {
    scene.tweens.add({ targets, alpha: on ? full : 0, duration: FADE_MS, ease: on ? 'Sine.easeOut' : 'Sine.easeIn', ...(on ? {} : { onComplete: () => targets.forEach((o) => o.scene && setShown(o, false)) }) });
  }
}

/** Shows each tile building of a land as it is seen from `at` (tiles of that land) on floor `mine`, `here` the storey underfoot. */
export function showTileBuildings(scene: Phaser.Scene, region: Land, at: { x: number; y: number }, mine: number, here?: { building?: string }): void {
  for (const v of region.tileBuildings ?? []) {
    const showing = tileShowing(v.building, at, mine, here);
    const told = `${showing}@${mine}`;
    if (told === v.told) continue;
    const { building: b, ox, oy } = v;
    const names = showing === 'hidden' ? [] : showing === 'outside' ? ['outside'] : [`cut ${showing}`, ...(showing ? [`under ${showing}`] : [])];
    if (showing === 'outside') stand(scene, region, v, 'outside', () => outsidePieces(b, ox, oy));
    else if (showing !== 'hidden') {
      stand(scene, region, v, `cut ${showing}`, () => cutawayPieces(b, showing, ox, oy));
      if (showing) stand(scene, region, v, `under ${showing}`, () => underPieces(b, showing, ox, oy));
    }
    // Only walking up to a building or away from it fades; stairs and falls cut straight over.
    const fade = v.told !== undefined && mine === 0 && [v.showing, showing].every((s) => s === 'outside' || s === 0);
    for (const [name, stood] of v.stood) {
      const on = names.includes(name);
      if (on) for (const s of stood) setDepthShade(s.image, Math.max(0, mine - s.storey), true);
      turn(scene, stood.map((s) => s.image), on, fade);
    }
    turn(scene, v.room, showing === 0, fade);
    v.walls = typeof showing === 'number' ? tallWalls((v.stood.get(`cut ${showing}`) ?? []).map((s) => s.image)) : [];
    v.showing = showing;
    v.told = told;
  }
}
