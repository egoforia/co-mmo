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
  WINDOW_LIGHT,
  biomeLook,
  buildingKit,
  GLOW_LIFT,
  glowFor,
  nearBuilding,
  rand2,
  spotStateArt,
  stairsEntry,
  stairsLabel,
  storeyAt,
  type ArtManifest,
  type Light,
  type RegionMap,
} from '@co-mmo/shared';
import { type HouseArt, type HouseSource, standHouse, standOnTiles } from '../kit-house-view.ts';
import { fittedAt, followFit, standing } from '../tile-stand.ts';
import { moveScenery } from './scenery-motion.ts';
import { dropLight, makeLight, placeLight } from '../lights.ts';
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
  HOUSE_RETRY_MS,
  HOUSE_TRIES,
  LABEL_DEPTH,
  type Lamp,
  T,
  floorAt,
  floorDepthOffset,
  floorLift,
  landmarkFeet,
  overlaps,
  forgetShade,
  setDepthShade,
  within,
} from './types.ts';
import { groundLayer, ownLooks, rockWalls, wallFaceKey } from './walls.ts';
import { groundCells, layPatch, stripSpan } from '../ground-cells.ts';
import { addContactShadow } from './atmosphere.ts';
import { movingWaterLayer } from './moving-water.ts';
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
      const shadow = addContactShadow(scene, fit.x, at.y + 2, shadowW, GROUND_SHADOW_DEPTH)?.setVisible(currentFloor >= 0);
      const img = scene.add.image(fit.x, fit.y, key).setOrigin(0.5, 0.97);
      img.setScale(fit.scale).setFlipX(flip);
      img.setDepth(baseDepth - 1);
      setDepthShade(img, groundDelta);
      if (shadow) objects.push(shadow);
      objects.push(img.setVisible(currentFloor >= 0));
      // A tree that sways (scenery-motion.ts): copies of its painted branches laid over it.
      for (const part of moveScenery(scene, img, key)) {
        setDepthShade(part, groundDelta);
        objects.push(part);
      }
    }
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
  for (const id of [look.ground, look.path, look.water, ...look.trees, ...look.rocks, ...(look.patches ?? [])]) kit.add(id);
  const data: number[][] = [];
  for (let y = 0; y < map.height; y++) {
    data.push(Array.from(map.tiles.subarray(y * map.width, (y + 1) * map.width)));
  }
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
  const rows: number[][] = [];
  for (let y = 0; y < storey.height; y++) {
    rows.push(Array.from(storey.tiles.subarray(y * storey.width, (y + 1) * storey.width), (t) => (t === Tile.Blocked ? Tile.Floor : t)));
  }
  const hasWall = Boolean(wallFaceKey(scene, storey.style, storey.art));
  const floorRows = hasWall ? rows.map((row) => row.map((t) => (t === Tile.Wall ? Tile.Floor : t))) : rows;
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
  placeLandmarks(scene, map, ox, oy, views, floors, art);
  const spots = placeSpots(scene, map, ox, oy, art, kit);
  const stairs = placeStairs(scene, map, ox, oy, views, floors, art);
  const objects = scene.children.list.filter((o) => !before.has(o));
  markScenery(objects);
  const lamps = placeLamps(scene, map, ox, oy, views, art);
  return { layout, objects, tilemaps, buildings: views, kit, map, ground: data, chunks: new Map(), lamps, floors, stairs, edgeWalls, spots };
}

/**
 * The shadow layer a landmark stands in: the floor of the storey it is on,
 * the room floor of the building it stands in, else the open ground.
 */
function landmarkShadowDepth(map: RegionMap, ox: number, oy: number, floors: FloorView[], l: { x: number; y: number }, floor: number): number {
  const [tx, ty] = [Math.floor(l.x), Math.floor(l.y - 0.01)];
  const storey = floor ? floorAt(floors, tx, ty, floor)?.storey : undefined;
  if (storey) return floorShadowDepth(ox + storey.x, oy + storey.y, storey.floor);
  const b = map.buildings.find((b) => within(b, tx, ty));
  return b ? floorShadowDepth(ox + b.x, oy + b.y, 0) : GROUND_SHADOW_DEPTH;
}

/** Landmarks: set pieces out in the land, furniture inside buildings, and furniture on the floors above and below. */
export function placeLandmarks(scene: Phaser.Scene, map: RegionMap, ox: number, oy: number, views: BuildingView[], floors: FloorView[], art: ArtManifest): void {
  for (const l of map.landmarks) {
    if (!scene.textures.exists(l.asset)) continue;
    // Its picture stands centred on the tiles it blocks (piecePicture).
    const pic = piecePicture(l);
    const tiles = { left: ox + pic.left, top: oy + pic.top, right: ox + pic.left + pic.width, bottom: oy + pic.top + pic.height };
    const floor = l.floor ?? 0;
    const lift = floorLift(floor);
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
      if (shadow) parts.unshift(shadow);
    }
    const [tx, ty] = [Math.floor(l.x), Math.floor(l.y - 0.01)];
    if (l.floor) floorAt(floors, tx, ty, l.floor)?.objects.push(...parts);
    else views.find((v) => within(v.building, tx, ty))?.inside.push(...parts);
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
export function placeStairs(scene: Phaser.Scene, map: RegionMap, ox: number, oy: number, views: BuildingView[], floors: FloorView[], manifest: ArtManifest = {}): Phaser.GameObjects.GameObject[] {
  const open: Phaser.GameObjects.GameObject[] = [];
  for (const s of map.stairways) {
    // A ramp's picture stands on its tiles on the floor below, like a set piece.
    const ramp = rampTexture(scene, map.def.biome, s);
    if (ramp) {
      const tiles = { left: ox + s.x, top: oy + s.y, right: ox + s.x + s.width, bottom: oy + s.y + s.height };
      const parts = standOnTiles(scene, ramp.key, tiles, manifest[ramp.key]?.view === 'isometric', ramp.mirrored);
      for (const part of parts) {
        part.y -= floorLift(s.lower);
        part.setDepth(part.depth + floorDepthOffset(s.lower));
      }
      if (s.lower) floorAt(floors, s.x, s.y, s.lower)?.objects.push(...parts);
      else {
        const inside = views.find((v) => within(v.building, s.x, s.y));
        if (inside) inside.inside.push(...parts);
        else open.push(...parts);
      }
    }
    for (const floor of [s.lower, s.upper]) {
      const parts: Phaser.GameObjects.GameObject[] = [];
      const isUp = floor === s.lower;
      const art = stairTexture(scene, map.def.biome, s, isUp);
      // A ramp is taken at its foot below and its head above: its label stands there.
      const entry = s.ramp ? stairsEntry(s, floor) : undefined;
      const feet = entry ? { x: ox + entry.x, y: oy + entry.y } : PROJECTION.stand(ox + s.x, oy + s.y, s.width, s.height);
      const at = PROJECTION.toScreen(feet.x, feet.y);
      const lift = floorLift(floor);
      const depthOff = floorDepthOffset(floor);
      if (art && scene.textures.exists(art)) {
        const fit = fittedAt({ x: at.x, y: at.y - lift, scale: 1 }, fitOf(art));
        const img = scene.add.image(fit.x, fit.y, art).setOrigin(0.5, 0.92).setScale(fit.scale);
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
      else {
        const inside = views.find((v) => within(v.building, tx, ty));
        if (inside) inside.inside.push(...(parts as Phaser.GameObjects.Image[]));
        else open.push(...parts);
      }
    }
  }
  return open;
}

/** A point on a landmark's picture, moved as its fit moves the picture (standOnTiles). */
function followPicture(scene: Phaser.Scene, l: RegionMap['landmarks'][number], ox: number, oy: number, point: { x: number; y: number }, art: ArtManifest): { x: number; y: number } {
  const fit = fitOf(l.asset);
  if (!fit) return point;
  const pic = piecePicture(l);
  const frame = scene.textures.getFrame(l.asset);
  const tiles = { left: ox + pic.left, top: oy + pic.top, right: ox + pic.left + pic.width, bottom: oy + pic.top + pic.height };
  return followFit(point, standing(tiles, { width: frame.width, height: frame.height }, art[l.asset]?.view === 'isometric'), fit);
}

/** Lights for a region's fires, lanterns and shrines, the lights the editor stood on their own, and its buildings' windows. */
export function placeLamps(scene: Phaser.Scene, map: RegionMap, ox: number, oy: number, views: BuildingView[], art: ArtManifest = {}): Lamp[] {
  const lamps: Lamp[] = [];
  const add = (light: Light, x: number, y: number, window: boolean, floor: number, tile: { x: number; y: number }) => {
    const lit = makeLight(scene, light);
    if (lit) lamps.push({ lit, x, y, window, floor, tile });
  };
  for (const l of map.landmarks) {
    const glow = glowFor(l.asset);
    if (!glow) continue;
    // The flame sits a little above where the piece stands, or where the Art
    // Studio set it; it moves with the picture when the picture is fitted.
    const feet = landmarkFeet(l, ox, oy);
    const at = PROJECTION.toScreen(feet.x, feet.y);
    const floor = l.floor ?? 0;
    const home = { x: at.x + glow.at[0], y: at.y - GLOW_LIFT + glow.at[1] };
    const placed = scene.textures.exists(l.asset) ? followPicture(scene, l, ox, oy, home, art) : home;
    add(glow.light, placed.x, placed.y - floorLift(floor), false, floor, { x: Math.floor(l.x), y: Math.floor(l.y - 0.01) });
  }
  // Lights the world editor stood on their own.
  for (const l of map.lights ?? []) {
    const at = PROJECTION.toScreen(ox + l.x, oy + l.y);
    add(l.light, at.x, at.y - floorLift(l.floor) - T * 0.6, false, l.floor, { x: Math.floor(l.x), y: Math.floor(l.y) });
  }
  for (const v of views) {
    if (!v.outside.length) continue;
    const b = v.building;
    const at = PROJECTION.toScreen(ox + b.x + b.width / 2, oy + b.y + b.height);
    add(WINDOW_LIGHT, at.x, at.y - T * 0.8, true, 0, { x: b.door.x, y: b.door.y });
  }
  return lamps;
}

/** Burns the world's lamps for this frame: brighter after dark, windows only then. */
export function lightLamps(scene: Phaser.Scene, drawn: Map<string, DrawnRegion>, dark: number): void {
  for (const region of drawn.values()) {
    for (const lamp of region.lamps) {
      placeLight(lamp.lit, lamp.x, lamp.y, scene.time.now, !lamp.hidden && (!lamp.window || dark > 0), dark);
      if (lamp.window) lamp.lit.point.intensity *= dark;
    }
  }
}

/** Stands a kit house on a building's floor: its outside from afar, its cutaway close by, with the furniture inside. */
export function standKitHouse(
  scene: Phaser.Scene,
  region: DrawnRegion,
  v: BuildingView,
  frame: NonNullable<buildingKit.KitHouseInfo['frame']>,
  outside: string,
  inside: string,
  onPlaced: () => void,
): void {
  const house = buildingKit.kitHouse(v.building);
  if (!house) return;
  const floor = { left: v.ox + house.floor.left, top: v.oy + house.floor.top, right: v.ox + house.floor.right, bottom: v.oy + house.floor.bottom };
  const dropped = new Set<Phaser.GameObjects.GameObject>(v.outside);
  for (const o of v.outside) {
    scene.tweens.killTweensOf(o);
    o.destroy();
  }
  // The house brings its own floor and cutaway walls; hide and drop the fallback shell.
  const furniture = v.inside.filter((o) => {
    const isShell = o instanceof Phaser.Tilemaps.TilemapLayer || Boolean(o.getData('shell'));
    if (isShell) {
      dropped.add(o);
      scene.tweens.killTweensOf(o);
      o.destroy();
    }
    return !isShell;
  });
  region.objects = region.objects.filter((o) => !dropped.has(o));
  const cutaway = standHouse(scene, inside, frame, floor, false);
  v.outside = standHouse(scene, outside, frame, floor, true);
  v.inside = [...cutaway, ...furniture];
  v.kit = true;
  v.kitOutside = { texture: outside, frame, floor, storeys: house.spec.storeys.length };
  region.objects.push(...v.outside, ...cutaway);
  markScenery([...v.outside, ...cutaway]);
  onPlaced();
}

/**
 * The isometric camera shows a kit house in place of a building's painted
 * picture once the server has drawn it, which it does the first time it is
 * asked; meanwhile the painted picture stays and the server is asked again
 * now and then.
 */
export async function raiseHouses(
  scene: Phaser.Scene,
  id: string,
  drawn: Map<string, DrawnRegion>,
  source: HouseSource | undefined,
  houseArt: HouseArt,
  onPlaced: () => void,
  tries = 0,
): Promise<void> {
  const region = drawn.get(id);
  if (!source || !region || PROJECTION.ground.kind !== 'diamond') return;
  if (!region.map.buildings.some((b) => buildingKit.kitHouse(b))) return;
  const houses = await source(id).catch(() => []);
  for (const info of houses) {
    const view = region.buildings[info.building];
    if (info.status !== 'ready' || !info.frame || !view || view.kit) continue;
    const [outside, inside] = await Promise.all([houseArt.view(info, 'outside'), houseArt.view(info, 'storey-1')]);
    // Drawn again, let go, or already stood by another try while the pictures loaded.
    if (!outside || !inside || drawn.get(id) !== region || view.kit) continue;
    standKitHouse(scene, region, view, info.frame, outside, inside, onPlaced);
  }
  // By the wall clock: the server's drawing does not wait for our frames.
  if (houses.some((h) => h.status === 'building') && tries < HOUSE_TRIES) {
    setTimeout(() => void (scene.sys.isActive() && raiseHouses(scene, id, drawn, source, houseArt, onPlaced, tries + 1)), HOUSE_RETRY_MS);
  }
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
