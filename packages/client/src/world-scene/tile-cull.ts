// Culls an isometric tile layer by looking only at the tiles that can be on
// screen. Phaser's own isometric cull tests every tile of the layer against
// the camera each frame it draws it: a building's eighth-tile cap layer of
// 160 x 112 tiles was walked whole to draw ten. This works out from the
// camera's view which rows and columns can show, and tests only those, with
// the same test Phaser uses, so the same tiles are drawn in the same order.

import type Phaser from 'phaser';

/** The rows and columns of tiles a test may keep, both ends included; empty when `from` passes `to`. */
export interface TileRange {
  fromX: number;
  toX: number;
  fromY: number;
  toY: number;
}

/**
 * The columns and rows whose tiles can stand inside the given limits on a
 * tile's place, for diamond tiles placed at `(x - y) * halfWidth` across and
 * `(x + y) * halfHeight` down from (0, 0), in a layer `width` by `height` tiles.
 */
export function isoTileRange(
  limits: { left: number; right: number; top: number; bottom: number },
  halfWidth: number,
  halfHeight: number,
  width: number,
  height: number,
): TileRange {
  // x - y and x + y of the places at the limits.
  const aMin = limits.left / halfWidth;
  const aMax = limits.right / halfWidth;
  const bMin = limits.top / halfHeight;
  const bMax = limits.bottom / halfHeight;
  return {
    fromX: Math.max(0, Math.floor((aMin + bMin) / 2)),
    toX: Math.min(width - 1, Math.ceil((aMax + bMax) / 2)),
    fromY: Math.max(0, Math.floor((bMin - aMax) / 2)),
    toY: Math.min(height - 1, Math.ceil((bMax - aMin) / 2)),
  };
}

type Layer = Phaser.Tilemaps.LayerData;
type Tile = Phaser.Tilemaps.Tile;

/**
 * A tile layer's cull for isometric layers (TilemapLayer.cullCallback): the
 * tiles Phaser's IsometricCullTiles keeps, in its order, from the rows and
 * columns that can show.
 */
export function isoCull(layer: Layer, camera: Phaser.Cameras.Scene2D.Camera, out: Tile[] = [], renderOrder = 0): Tile[] {
  out.length = 0;
  const tilemapLayer = layer.tilemapLayer;
  const data = layer.data;
  const view = camera.worldView;
  const sx = tilemapLayer.scaleX;
  const sy = tilemapLayer.scaleY;
  const halfWidth = (layer.baseTileWidth * sx) / 2;
  const halfHeight = (layer.baseTileHeight * sy) / 2;
  const originX = tilemapLayer.x + camera.scrollX * (1 - tilemapLayer.scrollFactorX);
  const originY = tilemapLayer.y + camera.scrollY * (1 - tilemapLayer.scrollFactorY);
  const padX = tilemapLayer.cullPaddingX;
  const padY = tilemapLayer.cullPaddingY;
  // Phaser's CheckIsoBounds, as limits on where a tile is placed.
  const left = view.x + sx * layer.tileWidth * (-padX - 0.5);
  const right = view.right + sx * layer.tileWidth * (padX - 0.5);
  const top = view.y + sy * layer.tileHeight * (-padY - 1);
  const bottom = view.bottom + sy * layer.tileHeight * (padY - 0.5);
  const skip = tilemapLayer.skipCull;
  const range: TileRange = skip
    ? { fromX: 0, toX: layer.width - 1, fromY: 0, toY: layer.height - 1 }
    : isoTileRange({ left: left - originX, right: right - originX, top: top - originY, bottom: bottom - originY }, halfWidth, halfHeight, layer.width, layer.height);
  const take = (x: number, y: number) => {
    const tile = data[y]?.[x];
    if (!tile || tile.index === -1 || !tile.visible || tile.alpha === 0) return;
    if (!skip) {
      const px = originX + (x - y) * halfWidth;
      const py = originY + (x + y) * halfHeight;
      if (!(px > left && px < right && py > top && py < bottom)) return;
    }
    out.push(tile);
  };
  const { fromX, toX, fromY, toY } = range;
  // Phaser's four orders: 0 right-down, 1 left-down, 2 right-up, 3 left-up.
  const rightward = renderOrder === 0 || renderOrder === 2;
  const downward = renderOrder === 0 || renderOrder === 1;
  for (let i = 0; i <= toY - fromY; i++) {
    const y = downward ? fromY + i : toY - i;
    for (let j = 0; j <= toX - fromX; j++) take(rightward ? fromX + j : toX - j, y);
  }
  // Phaser's counts, read by its debug tools; typed read-only for users of the layer.
  Object.assign(tilemapLayer, { tilesDrawn: out.length, tilesTotal: layer.width * layer.height });
  return out;
}
