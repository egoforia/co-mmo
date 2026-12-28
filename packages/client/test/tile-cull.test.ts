import { describe, expect, it } from 'vitest';
import type Phaser from 'phaser';
import { isoCull, isoTileRange } from '../src/world-scene/tile-cull.ts';

/** A layer as isoCull reads it: `width` by `height` diamond tiles, some empty. */
function fakeLayer(width: number, height: number, at: { x: number; y: number }, tile = { w: 160, h: 80 }, scale = 1) {
  const tilemapLayer = { x: at.x, y: at.y, scaleX: scale, scaleY: scale, scrollFactorX: 1, scrollFactorY: 1, cullPaddingX: 1, cullPaddingY: 1, skipCull: false, tilesDrawn: 0, tilesTotal: 0 };
  const data = Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => ({ x, y, index: (x * 7 + y * 3) % 5 === 0 ? -1 : 1, visible: true, alpha: 1 })));
  return { layer: { tilemapLayer, data, width, height, baseTileWidth: tile.w, baseTileHeight: tile.h, tileWidth: tile.w, tileHeight: tile.h }, tilemapLayer };
}

/** Phaser 4.3's IsometricCullTiles with CheckIsoBounds, for right-down order: every tile tested. */
function phaserCull(layer: ReturnType<typeof fakeLayer>['layer'], view: { x: number; y: number; right: number; bottom: number }) {
  const t = layer.tilemapLayer;
  const kept: { x: number; y: number }[] = [];
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      const tile = layer.data[y]![x]!;
      if (tile.index === -1) continue;
      const px = t.x + (x - y) * (layer.baseTileWidth * t.scaleX) / 2;
      const py = t.y + (x + y) * (layer.baseTileHeight * t.scaleY) / 2;
      const inside = px > view.x + t.scaleX * layer.tileWidth * (-t.cullPaddingX - 0.5) && px < view.right + t.scaleX * layer.tileWidth * (t.cullPaddingX - 0.5)
        && py > view.y + t.scaleY * layer.tileHeight * (-t.cullPaddingY - 1) && py < view.bottom + t.scaleY * layer.tileHeight * (t.cullPaddingY - 0.5);
      if (inside) kept.push({ x, y });
    }
  }
  return kept;
}

const camera = (x: number, y: number, width: number, height: number) => ({ scrollX: 0, scrollY: 0, worldView: { x, y, width, height, right: x + width, bottom: y + height } }) as unknown as Phaser.Cameras.Scene2D.Camera;

describe('culling isometric tile layers', () => {
  it('keeps exactly the tiles Phaser keeps, in the same order, wherever the camera looks', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 300; n++) {
      const width = 1 + Math.floor(rand() * 60);
      const height = 1 + Math.floor(rand() * 60);
      const { layer } = fakeLayer(width, height, { x: (rand() - 0.5) * 4000, y: (rand() - 0.5) * 4000 }, rand() < 0.5 ? { w: 160, h: 80 } : { w: 20, h: 10 }, rand() < 0.3 ? 0.5 : 1);
      const view = camera((rand() - 0.5) * 8000, (rand() - 0.5) * 8000, 200 + rand() * 3000, 200 + rand() * 1500);
      const ours = isoCull(layer as unknown as Phaser.Tilemaps.LayerData, view).map((t) => ({ x: t.x, y: t.y }));
      expect(ours).toEqual(phaserCull(layer, view.worldView));
    }
  });

  it('looks at a few rows and columns of a big layer, not all of them', () => {
    const range = isoTileRange({ left: -400, right: 400, top: 0, bottom: 400 }, 10, 5, 160, 112);
    const looked = (range.toX - range.fromX + 1) * (range.toY - range.fromY + 1);
    expect(looked).toBeLessThan(160 * 112 / 4);
  });

  it('looks at nothing for a view beyond the layer', () => {
    const r = isoTileRange({ left: 100_000, right: 101_000, top: 0, bottom: 500 }, 80, 40, 32, 32);
    expect(r.fromX > r.toX || r.fromY > r.toY).toBe(true);
  });
});
