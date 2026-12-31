// Drawing regions, distance-streamed ground chunks, landmarks, stairs, lamps,
// kit houses, and multi-storey cutaway visibility.

import { UI_FONT } from '../fonts.ts';
import Phaser from 'phaser';
import {
  angleShown,
  fitOf,
  piecePicture,
  Tile,
  SPOTS,
  SPOT_STATES,
  biomeLook,
  boundsOf,
  nearBuilding,
  rand2,
  spotStateArt,
  stairsEntry,
  stairsLabel,
  storeyAt,
  tileBuildingAt,
  tunnelMouth,
  type ArtManifest,
  type RegionMap,
} from '@co-mmo/shared';
import { standOnTiles } from '../kit-house-view.ts';
import { fittedAt } from '../tile-stand.ts';
import { moveScenery, movesByItself } from './scenery-motion.ts';
import { stillGroup } from './still-scenery.ts';
import { dropLight } from '../lights.ts';
import { placeLamps } from './lamps.ts';
import { tileBuildingViews, tileViewAt, type TileBuildingView } from './tile-buildings.ts';
import { standEdgeWalls } from './edge-walls.ts';
import { stateOf, standSpot, type SpotView } from './spot-views.ts';
import { PROJECTION } from '../projection.ts';
import {
  propTexture,
  registerKitTileset,
  registerStoreyTileset,
  registerTileset,
  rampTexture,
  stairTexture,
} from '../textures.ts';
import {
  type BuildingView,
  CHUNK,
  type Chunk,
  DRAW_REACH,
  type DrawnRegion,
  FORGET_REACH,
  type FloorView,
  GROUND_DEPTH,
  roomFloorDepth,
  GROUND_SHADOW_DEPTH,
  floorShadowDepth,
  LABEL_DEPTH,
  T,
  floorAt,
  floorDepthOffset,
  floorLift,
  overlaps,
  forgetShade,
  setDepthShade,
  within,
} from './types.ts';
import { groundLayer, ownLooks, rockWalls, wallFaceKey } from './walls.ts';
import { groundCells, layPatch, stripSpan } from '../ground-cells.ts';
import { CONTACT_SHADOW_KEY, addContactShadow } from './atmosphere.ts';
import { type GroundShadow, addGroundShadows } from './ground-shadows.ts';
import { movingWaterLayer } from './moving-water.ts';
import { liftAt } from './floor-height.ts';
import { markScenery } from './park.ts';

export function dropChunk(chunk: Chunk): void {
  for (const o of chunk.objects) o.destroy();
  chunk.tilemap.destroy();
  chunk.water?.destroy();
}

export function undrawRegion(scene: Phaser.Scene, id: string, region: DrawnRegion, drawn: Map<string, DrawnRegion>): void {
  for (const o of region.objects) {
    scene.tweens.killTweensOf(o);
    o.destroy();
  }
  for (const m of region.tilemaps) m.destroy();
  for (const lamp of region.lamps) dropLight(scene, lamp.lit);
  for (const chunk of region.chunks.values()) dropChunk(chunk);
  drawn.delete(id);
}

/** One chunk of a region's ground, with the trees and rocks standing on it. */
export function drawChunk(scene: Phaser.Scene, region: DrawnRegion, x0: number, y0: number, currentFloor: number): Chunk {
  const { map } = region;
  const ox = map.def.at.x * map.width;
  const oy = map.def.at.y * map.height;
  const look = biomeLook(map.def.biome);
  const tileset = registerTileset(scene, map.def);
  // A ground picture covering several tiles: each tile shows its own cell of it (ground-cells.ts).
  const span = stripSpan(tileset);
  const rows = groundCells(region.ground.slice(y0, y0 + CHUNK).map((row) => row.slice(x0, x0 + CHUNK)), span, ox + x0, oy + y0, look.path === look.ground);
  const groundDelta = Math.max(0, currentFloor);
  const layer = groundLayer(scene, rows, ox + x0, oy + y0, GROUND_DEPTH, tileset).setVisible(currentFloor >= 0);
  setDepthShade(layer, groundDelta);
  const tilemap = layer.tilemap;
  const biome = map.def.biome;
  // The water moves, laid over the still ground just above it (moving-water.ts).
  const water = movingWaterLayer(scene, region.ground.slice(y0, y0 + CHUNK).map((row) => row.slice(x0, x0 + CHUNK)), ox + x0, oy + y0, biome, GROUND_DEPTH + 0.1)?.setVisible(currentFloor >= 0);
  if (water) setDepthShade(water, groundDelta);
  const objects: Phaser.GameObjects.GameObject[] = water ? [water] : [];
  const shadows: GroundShadow[] = [];
  const stills = stillGroup(scene);
  for (let y = y0; y < Math.min(y0 + CHUNK, map.height); y++) {
    for (let x = x0; x < Math.min(x0 + CHUNK, map.width); x++) {
      const tile = map.tiles[y * map.width + x];
      const patch = tile === Tile.Ground && region.ground[y]?.[x] === Tile.Ground ? layPatch(scene, look.patches ?? [], ox + x, oy + y) : undefined;
      if (patch) {
        setDepthShade(patch, groundDelta);
        objects.push(patch.setVisible(currentFloor >= 0));
      }
      if (tile !== Tile.Tree && tile !== Tile.Rock) continue;
      const variant = Math.floor(rand2(x, y, 5) * 3);
      const key = propTexture(scene, biome, tile === Tile.Tree ? 'tree' : 'rock', variant);
      if (!key) continue;
      const jitter = (rand2(x, y, 6) - 0.5) * T * 0.2;
      const feet = PROJECTION.stand(ox + x, oy + y, 1, 1);
      const at = PROJECTION.toScreen(feet.x, feet.y);
      // Moved as the Owner fitted it in the Art Studio, the other way across when mirrored.
      const flip = rand2(x, y, 8) > 0.5;
      const fit = fittedAt({ x: at.x + jitter, y: at.y, scale: 0.85 + rand2(x, y, 7) * 0.3 }, fitOf(key), flip);
      const baseDepth = PROJECTION.depth(feet.x, feet.y);
      const shadowW = (tile === Tile.Tree ? T * 1.45 : T * 1.05) * fit.scale;
      // Under the tile's middle, where its foot stands: a leaning palm's picture is moved to put it there.
      shadows.push({ x: at.x + jitter, y: at.y + 2, width: shadowW });
      if (stills && !movesByItself(scene, key)) {
        stills.stand(biome, key, { x: fit.x, y: fit.y, originX: 0.5, originY: 0.97, scale: fit.scale, flip, depth: baseDepth - 1 });
        continue;
      }
      const img = scene.add.image(fit.x, fit.y, key).setOrigin(0.5, 0.97);
      img.setScale(fit.scale).setFlipX(flip);
      img.setDepth(baseDepth - 1);
      setDepthShade(img, groundDelta);
      objects.push(img.setVisible(currentFloor >= 0));
      // A tree that sways (scenery-motion.ts): copies of its painted branches laid over it.
      for (const part of moveScenery(scene, img, key)) {
        setDepthShade(part, groundDelta);
        objects.push(part);
      }
    }
  }
  const shade = addGroundShadows(scene, shadows, GROUND_SHADOW_DEPTH)?.setVisible(currentFloor >= 0);
  if (shade) objects.push(shade);
  if (stills) {
    setDepthShade(stills.setVisible(currentFloor >= 0), groundDelta);
    objects.push(stills);
  }
  markScenery([layer, ...objects]);
  return { tilemap, layer, objects, ...(water ? { water: water.tilemap } : {}) };
}

/** Draws the ground and scenery near us and lets go of what is far, when we have moved a little. */
export function drawNearChunks(
  scene: Phaser.Scene,
  drawn: Map<string, DrawnRegion>,
  x: number,
  y: number,
  currentFloor: number,
): void {
  for (const region of drawn.values()) {
    const { map } = region;
    const ox = map.def.at.x * map.width;
    const oy = map.def.at.y * map.height;
    const across = Math.ceil(map.width / CHUNK);
    for (let cy = 0; cy < Math.ceil(map.height / CHUNK); cy++) {
      for (let cx = 0; cx < across; cx++) {
        const left = ox + cx * CHUNK;
        const top = oy + cy * CHUNK;
        const dx = Math.max(left - x, 0, x - (left + CHUNK));
        const dy = Math.max(top - y, 0, y - (top + CHUNK));
        const far = Math.hypot(dx, dy);
        const index = cy * across + cx;
        const chunk = region.chunks.get(index);
        if (!chunk && far <= DRAW_REACH) region.chunks.set(index, drawChunk(scene, region, cx * CHUNK, cy * CHUNK, currentFloor));
        else if (chunk && far > FORGET_REACH) {
          dropChunk(chunk);
          region.chunks.delete(index);
        }
      }
    }
  }
}

/**
 * Draws a region at its square in the world: its buildings and landmarks
 * now, its ground, trees and rocks in chunks as we come near (drawNearChunks).
 */
export function drawRegion(scene: Phaser.Scene, map: RegionMap, layout: string, art: ArtManifest): DrawnRegion {
  const ox = map.def.at.x * map.width;
  const oy = map.def.at.y * map.height;
  const before = new Set(scene.children.list);
  const tilemaps: Phaser.Tilemaps.Tilemap[] = [];
  const kit = new Set<string>();
  const look = biomeLook(map.def.biome);
  for (const id of [look.ground, look.path, look.water, ...look.trees, ...look.rocks, ...(look.patches ?? []), CONTACT_SHADOW_KEY]) kit.add(id);
  const data: number[][] = [];
  for (let y = 0; y < map.height; y++) {
    data.push(Array.from(map.tiles.subarray(y * map.width, (y + 1) * map.width)));
  }
  // The ground runs on under a building drawn tile by tile, whose floor is pieces of its own.
  for (const b of map.tileBuildings ?? []) for (const [x, y] of b.storeys[0]!.tiles) data[y]![x] = Tile.Ground;
  // Under landmarks, paint whatever ground surrounds them (indoors, the floor).
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      if (data[y]![x] !== Tile.Blocked) continue;
      const around = [data[y - 1]?.[x], data[y + 1]?.[x], data[y]![x - 1], data[y]![x + 1]];
      data[y]![x] = around.includes(Tile.Floor) ? Tile.Floor : around.filter((t) => t === Tile.Path).length >= 2 ? Tile.Path : Tile.Ground;
    }
  }
  // Each building keeps its floor and walls on a layer of its own, just its
  // size, in its own painted tiles, hidden behind its outside art until we
  // come close; the ground runs on underneath.
  const views = map.buildings.map((b) => {
    const inside = data.slice(b.y, b.y + b.height).map((row) => row.slice(b.x, b.x + b.width));
    for (let y = b.y; y < b.y + b.height; y++) for (let x = b.x; x < b.x + b.width; x++) if (data[y]?.[x] !== undefined) data[y]![x] = Tile.Ground;
    const hasWall = Boolean(wallFaceKey(scene, b.style, b.art));
    // With fixed 1/8-tile walls, the inner 7/8 of each wall tile exposes the room's floor seamlessly.
    const floorRows = hasWall ? inside.map((row) => row.map((t) => (t === Tile.Wall ? Tile.Floor : t))) : inside;
    const floor = groundLayer(scene, floorRows, ox + b.x, oy + b.y, roomFloorDepth(ox + b.x, oy + b.y, 0), registerKitTileset(scene, b.style, b.art)).setData('shell', true);
    tilemaps.push(floor.tilemap);

  // Modular buildings stand as a full-height closed shell from afar and cut low on South/East walls when approached.
  const closedUpper = map.storeys.filter((s) => s.floor > 0 && !s.open && overlaps(s, b)).sort((a, s) => a.floor - s.floor);
  const outside: (Phaser.GameObjects.Image | Phaser.Tilemaps.TilemapLayer)[] = hasWall
    ? rockWalls(scene, inside, ox + b.x, oy + b.y, b.style, b.art, tilemaps, true, false, closedUpper.length === 0, 0, false, undefined, undefined, undefined, ownLooks(b, ox, oy))
    : [];
  const view: BuildingView = {
    building: b,
    ox,
    oy,
    outside,
    inside: [floor, ...rockWalls(scene, inside, ox + b.x, oy + b.y, b.style, b.art, tilemaps, true, true, false, 0, false, undefined, undefined, undefined, ownLooks(b, ox, oy))],
    open: !outside.length,
  };
  return view;
});
// Each floor off the ground on a layer of its own over its rectangle, furniture drawn as floor beneath it.
const floors: FloorView[] = map.storeys.map((storey) => {
  // A building drawn tile by tile brings its floors and walls itself (tile-buildings.ts); only what stands on them joins here.
  if (storey.building) return { storey, objects: [], visible: false };
  const rows: number[][] = [];
  for (let y = 0; y < storey.height; y++) {
    rows.push(Array.from(storey.tiles.subarray(y * storey.width, (y + 1) * storey.width), (t) => (t === Tile.Blocked ? Tile.Floor : t)));
  }
  const hasWall = Boolean(wallFaceKey(scene, storey.style, storey.art));
  const floorRows = hasWall ? rows.map((row) => row.map((t) => (t === Tile.Wall ? Tile.Floor : t))) : rows;
  // Option B: Carve out upper-floor tiles over descending stairwells so the lower floor / up-stair peeks through the opening.
  for (const s of map.stairways) {
    if (s.kind === 'ramp' || s.kind === 'ladder' || s.upper !== storey.floor) continue;
    for (let ty = s.y; ty < s.y + s.height; ty++) {
      const ly = ty - storey.y;
      if (ly < 0 || ly >= storey.height) continue;
      for (let tx = s.x; tx < s.x + s.width; tx++) {
        const lx = tx - storey.x;
        if (lx < 0 || lx >= storey.width) continue;
        floorRows[ly]![lx] = -1;
      }
    }
  }
  const lift = floorLift(storey.floor);
  const layer = groundLayer(scene, floorRows, ox + storey.x, oy + storey.y, roomFloorDepth(ox + storey.x, oy + storey.y, storey.floor), registerStoreyTileset(scene, storey));
  layer.y -= lift;
  tilemaps.push(layer.tilemap);
  const neighbourTile = (wx: number, wy: number): Tile | undefined => {
    const s = storeyAt(map, wx, wy, storey.floor);
    if (!s) return undefined;
    return s.tiles[(wy - s.y) * s.width + (wx - s.x)] as Tile;
  };
  const cliffDrops = (wx: number, wy: number): number => {
    const [mx, my] = [wx - ox, wy - oy];
    if (map.tiles[my * map.width + mx] === Tile.Water || map.tiles[(my + 1) * map.width + mx] === Tile.Water) return 1;
    let drops = 1;
    for (let f = storey.floor - 1; f >= 1; f--) {
      if (storeyAt(map, mx, my, f)) break;
      drops++;
    }
    return drops;
  };
  const hasUpperAbove = map.storeys.some((s) => s.floor === storey.floor + 1 && overlaps(s, storey));
  const cutawayWalls = rockWalls(
    scene,
    rows,
    ox + storey.x,
    oy + storey.y,
    storey.style,
    storey.art,
    tilemaps,
    storey.floor > 0 || Boolean(storey.open),
    true,
    false,
    storey.floor,
    Boolean(storey.open),
    (wx, wy) => neighbourTile(wx - ox, wy - oy),
    cliffDrops,
    (wx, wy) => Boolean(storeyAt(map, wx - ox, wy - oy, storey.floor + 1)),
    ownLooks(storey, ox, oy),
    (wx, wy) => tunnelMouth(map, storey, wx - ox, wy - oy),
  );
  const upperShellWalls =
    storey.floor > 0 && !storey.open
      ? rockWalls(
          scene,
          rows,
          ox + storey.x,
          oy + storey.y,
          storey.style,
          storey.art,
          tilemaps,
          true,
          false,
          !hasUpperAbove,
          storey.floor,
          false,
          (wx, wy) => neighbourTile(wx - ox, wy - oy),
          () => 0,
          undefined,
          ownLooks(storey, ox, oy),
        ).map((o) => o.setData('upperShell', true))
      : [];
  // The plain room, until its kit house brings its own (kit-floors.ts).
  for (const o of [layer, ...cutawayWalls]) o.setData('room', true);
  // In a house with taller storeys, all of it stands as high as they do (floor-height.ts).
  const higher = liftAt(map, storey.x, storey.y, storey.floor) - lift;
  for (const o of [layer, ...cutawayWalls, ...upperShellWalls]) o.y -= higher;
  return {
    storey,
    objects: [layer, ...cutawayWalls, ...upperShellWalls],
    visible: false,
  };
});
  // Walls on a tile's side: those off the ground show with their floor.
  const edgeWalls = standEdgeWalls(scene, map, ox, oy);
  for (const { wall, image, cap } of edgeWalls) {
    if (wall.floor) {
      const floorView = floors.find((f) => f.storey.floor === wall.floor && (within(f.storey, wall.x, wall.y) || within(f.storey, wall.x - (wall.along === 'v' ? 1 : 0), wall.y - (wall.along === 'h' ? 1 : 0))));
      if (floorView) {
        floorView.objects.push(image);
        if (cap) floorView.objects.push(cap);
      }
    }
  }
  const tileBuildings = tileBuildingViews(map);
  const rooms: Rooms = { map, views, tileBuildings };
  placeLandmarks(scene, map, ox, oy, rooms, floors, art);
  const spots = placeSpots(scene, map, ox, oy, art, kit);
  const stairs = placeStairs(scene, map, ox, oy, rooms, floors, art);
  const objects = scene.children.list.filter((o) => !before.has(o));
  markScenery(objects);
  const lamps = placeLamps(scene, map, ox, oy, views, tileBuildings, art);
  return { layout, objects, tilemaps, buildings: views, tileBuildings, kit, map, ground: data, chunks: new Map(), lamps, floors, stairs, edgeWalls, spots };
}

/** The ground-floor rooms of a land's buildings, of either kind. */
interface Rooms {
  map: RegionMap;
  views: BuildingView[];
  tileBuildings: TileBuildingView[];
}

/** What is kept inside the building over a tile of the ground, shown and hidden with its room; none out in the open. */
function roomAt({ map, views, tileBuildings }: Rooms, x: number, y: number): Phaser.GameObjects.GameObject[] | undefined {
  const inside: Phaser.GameObjects.GameObject[] | undefined = views.find((v) => within(v.building, x, y))?.inside;
  return inside ?? tileViewAt(tileBuildings, map, x, y)?.room;
}

/**
 * The shadow layer a landmark stands in: the floor of the storey it is on,
 * the room floor of the building it stands in, else the open ground.
 */
function landmarkShadowDepth(map: RegionMap, ox: number, oy: number, floors: FloorView[], l: { x: number; y: number }, floor: number): number {
  const [tx, ty] = [Math.floor(l.x), Math.floor(l.y - 0.01)];
  const storey = floor ? floorAt(floors, tx, ty, floor)?.storey : undefined;
  if (storey) return floorShadowDepth(ox + storey.x, oy + storey.y, storey.floor);
  const drawn = tileBuildingAt(map, tx, ty);
  const b = drawn ? boundsOf(drawn.storeys[0]!.tiles) : map.buildings.find((b) => within(b, tx, ty));
  return b ? floorShadowDepth(ox + b.x, oy + b.y, 0) : GROUND_SHADOW_DEPTH;
}

/** Landmarks: set pieces out in the land, furniture inside buildings, and furniture on the floors above and below. */
export function placeLandmarks(scene: Phaser.Scene, map: RegionMap, ox: number, oy: number, rooms: Rooms, floors: FloorView[], art: ArtManifest): void {
  for (const l of map.landmarks) {
    if (!scene.textures.exists(l.asset)) continue;
    // Its picture stands centred on the tiles it blocks (piecePicture).
    const pic = piecePicture(l);
    const tiles = { left: ox + pic.left, top: oy + pic.top, right: ox + pic.left + pic.width, bottom: oy + pic.top + pic.height };
    const floor = l.floor ?? 0;
    const lift = liftAt(map, l.x, l.y - 0.01, floor);
    const depthOff = floorDepthOffset(floor);
    // Standing the way it was turned: its own picture for that way, or its partner's mirrored (piece-angles.ts).
    const shown = angleShown(l.asset, l.angle, (id) => scene.textures.exists(id));
    const parts = standOnTiles(scene, shown.art, tiles, art[shown.art]?.view === 'isometric' || art[l.asset]?.view === 'isometric', shown.flip);
    for (const part of parts) {
      part.y -= lift;
      part.setDepth(part.depth + depthOff);
    }
    // Its moving parts (scenery-motion.ts), laid over it once it stands where it stays.
    // (Not over a big mirrored piece's strips, each a frame of its own: their boxes are fractions of the whole picture.)
    parts.push(...parts.filter((p): p is Phaser.GameObjects.Image => p instanceof Phaser.GameObjects.Image && p.texture.key === shown.art && p.frame.name === '__BASE').flatMap((p) => moveScenery(scene, p, l.asset)));
    if (parts.length > 0) {
      const centre = PROJECTION.toScreen((tiles.left + tiles.right) * 0.5, (tiles.top + tiles.bottom) * 0.5);
      const shadowSpan = Math.min(Math.max(pic.width, pic.height), 4) * T * 1.15;
      const shadow = addContactShadow(scene, centre.x, centre.y - lift + 2, shadowSpan, landmarkShadowDepth(map, ox, oy, floors, l, floor));
      if (shadow) parts.unshift(shadow.setData('caster', parts[0]));
    }
    const [tx, ty] = [Math.floor(l.x), Math.floor(l.y - 0.01)];
    if (l.floor) floorAt(floors, tx, ty, l.floor)?.objects.push(...parts);
    else roomAt(rooms, tx, ty)?.push(...parts);
  }
}

/** Gathering spots (gathering.ts), each standing on its tile in the state you see it in (spot-views.ts); a spot painted later draws the land again (`kit`). */
export function placeSpots(scene: Phaser.Scene, map: RegionMap, ox: number, oy: number, art: ArtManifest, kit: Set<string>): SpotView[] {
  const views: SpotView[] = [];
  for (const s of map.spots) {
    const def = SPOTS[s.kind];
    if (!def) continue;
    for (const state of SPOT_STATES) kit.add(spotStateArt(s.kind, state.id)!);
    kit.add(def.art);
    const view: SpotView = { region: map.def.id, spot: s, tiles: { left: ox + s.x, top: oy + s.y, right: ox + s.x + 1, bottom: oy + s.y + 1 }, state: stateOf(map.def.id, s), images: [] };
    standSpot(scene, view, art);
    views.push(view);
  }
  return views;
}

/**
 * Each flight of stairs and ladder, on both floors it joins: its painted
 * picture going up or down once there is one, and always a label saying
 * where it goes, since nothing about it is drawn in code.
 */
export function placeStairs(scene: Phaser.Scene, map: RegionMap, ox: number, oy: number, rooms: Rooms, floors: FloorView[], manifest: ArtManifest = {}): Phaser.GameObjects.GameObject[] {
  const open: Phaser.GameObjects.GameObject[] = [];
  for (const s of map.stairways) {
    // A ramp's picture stands on its tiles on the floor below, like a set piece.
    const ramp = rampTexture(scene, map.def.biome, s);
    if (ramp) {
      const tiles = { left: ox + s.x, top: oy + s.y, right: ox + s.x + s.width, bottom: oy + s.y + s.height };
      const parts = standOnTiles(scene, ramp.key, tiles, manifest[ramp.key]?.view === 'isometric', ramp.mirrored);
      for (const part of parts) {
        part.y -= liftAt(map, s.x, s.y, s.lower);
        part.setDepth(part.depth + floorDepthOffset(s.lower));
      }
      if (s.lower) floorAt(floors, s.x, s.y, s.lower)?.objects.push(...parts);
      // Out in the open it is scenery, seen from the floors above too; only its labels go with the floor you are on.
      else roomAt(rooms, s.x, s.y)?.push(...parts);
    }
    for (const floor of [s.lower, s.upper]) {
      const parts: Phaser.GameObjects.GameObject[] = [];
      const isUp = floor === s.lower;
      const art = stairTexture(scene, map.def.biome, s, isUp);
      // A ramp is taken at its foot below and its head above: its label stands there.
      const entry = s.ramp ? stairsEntry(s, floor) : undefined;
      const feet = entry ? { x: ox + entry.x, y: oy + entry.y } : PROJECTION.stand(ox + s.x, oy + s.y, s.width, s.height);
      const at = PROJECTION.toScreen(feet.x, feet.y);
      const lift = liftAt(map, s.x, s.y, floor);
      const depthOff = floorDepthOffset(floor);
      if (art && scene.textures.exists(art)) {
        const fit = fittedAt({ x: at.x, y: at.y - lift, scale: 1 }, fitOf(art));
        // Ascending flights stand from their front corner (0.5, 0.92); descending stairwell rims center on the floor hole (0.5, 0.65).
        const img = scene.add.image(fit.x, fit.y, art).setOrigin(0.5, isUp ? 0.92 : 0.65).setScale(fit.scale);
        img.setDepth(depthOff + PROJECTION.depth(feet.x, feet.y) - 1);
        img.setInteractive({ useHandCursor: true });
        img.on('pointerover', () => img.setTint(0xfff8d0));
        img.on('pointerout', () => {
          img.clearTint();
          forgetShade(img);
        });
        parts.push(img);
      }
      const arrow = isUp ? '▲' : '▼';
      const label = scene.add.text(at.x, at.y - lift - T * 0.75, `${arrow} ${stairsLabel(s, floor)}`, {
        fontFamily: UI_FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: isUp ? '#ffd359' : '#8ee8f5',
        stroke: isUp ? '#2e1e04' : '#062533',
        strokeThickness: 4,
        backgroundColor: isUp ? '#1e1505ee' : '#041620ee',
        padding: { x: 8, y: 4 },
      });
      parts.push(label.setOrigin(0.5, 1).setDepth(LABEL_DEPTH - 2));
      // A ramp's head has no floor under it: it shows with the floor of its top landing.
      const [tx, ty] = s.ramp && floor === s.upper ? [Math.floor(s.top.x), Math.floor(s.top.y)] : [s.x, s.y];
      if (floor) floorAt(floors, tx, ty, floor)?.objects.push(...parts);
      else (roomAt(rooms, tx, ty) ?? open).push(...parts);
    }
  }
  return open;
}

/** Near a building, fade its exterior away to show the inside; farther off, fade it back. */
export function revealBuildings(
  scene: Phaser.Scene,
  buildings: BuildingView[],
  worldX: number,
  worldY: number,
  instant: boolean,
  floor = 0,
): boolean {
  let changed = false;
  for (const v of buildings) {
    if (!v.outside.length) continue;
    const rx = worldX - v.ox;
    const ry = worldY - v.oy;
    if (v.loadFloors && nearBuilding(v.building, rx, ry)) v.loadFloors();
    const open = floor === 0 && nearBuilding(v.building, rx, ry, v.kit ? undefined : 1.2);
    if (open === v.open && !instant) continue;
    if (open !== v.open) changed = true;
    v.open = open;
    const fades = [...v.outside.map((target) => ({ target, alpha: open ? 0 : 1 })), ...v.inside.map((target) => ({ target, alpha: open ? 1 : 0 }))];
    for (const { target, alpha } of fades) {
      scene.tweens.killTweensOf(target);
      if (instant) target.setAlpha(alpha);
      else scene.tweens.add({ targets: target, alpha, duration: 350, ease: 'Sine.easeInOut' });
    }
  }
  return changed;
}

export { isAvatarVisible } from './avatar-visibility.ts';
