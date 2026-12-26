import { describe, expect, it } from 'vitest';
import { spacedWindows, type PlanTile, type SheetPiece, type TileBuilding } from '@co-mmo/shared';
import { floorDepthOffset, floorLift } from '../src/world-scene/depth.ts';
import { cutawayPieces, nearTileBuilding, outsidePieces, rowsCut, tileShowing, underPieces } from '../src/world-scene/tile-layers.ts';

const rect = (x: number, y: number, w: number, h: number): PlanTile[] => Array.from({ length: w * h }, (_, i): PlanTile => [x + (i % w), y + Math.floor(i / w)]);

/** A U with a wing down each side, and a second storey over its back. */
const u = [...rect(0, 0, 3, 8), ...rect(3, 0, 8, 3), ...rect(11, 0, 3, 8)];
const building: TileBuilding = {
  id: 'u',
  style: 'sanctum-inn',
  storeys: [
    { tiles: u, doors: [[5, 2, 'south']], windows: spacedWindows(u, [[5, 2, 'south']]) },
    { tiles: rect(0, 0, 14, 3) },
  ],
};

describe('what a building drawn tile by tile shows', () => {
  it('opens its ground floor from close by its own tiles, not from inside its box', () => {
    expect(tileShowing(building, { x: 7, y: 4 }, 0)).toBe(0);
    expect(tileShowing(building, { x: 7, y: 20 }, 0)).toBe('outside');
    // In the middle of the open side, six tiles from any wall.
    const wide: TileBuilding = { ...building, storeys: [{ tiles: [...rect(0, 0, 2, 12), ...rect(2, 0, 12, 2), ...rect(14, 0, 2, 12)] }] };
    expect(nearTileBuilding(wide, 8, 9)).toBe(false);
    expect(nearTileBuilding(wide, 3, 9)).toBe(true);
  });

  it('opens the storey we are on, and hides underground', () => {
    expect(tileShowing(building, { x: 5, y: 1 }, 1, { building: 'u' })).toBe(1);
    expect(tileShowing(building, { x: 5, y: 1 }, 1, { building: 'next door' })).toBe('outside');
    expect(tileShowing(building, { x: 5, y: 1 }, -1)).toBe('hidden');
  });
});

describe('where its pieces stand', () => {
  it('sorts the outside among everything on the ground, nearer pieces in front', () => {
    const pieces = outsidePieces(building, 100, -300);
    expect(new Set(pieces.map((p) => p.storey))).toEqual(new Set([0, 1]));
    // Between the depths of its north-west and south-east corners.
    const [far, near] = [(100 - 300) * 40, (100 - 300 + 14 + 8 + 2) * 40];
    for (const p of pieces) expect(p.depth >= far && p.depth <= near).toBe(true);
  });

  it('puts an opened storey on the floor we walk, its floor under everyone on it', () => {
    const pieces = cutawayPieces(building, 1, 0, 0);
    const floors = pieces.filter((p) => p.piece.startsWith('floor/'));
    expect(floors).toHaveLength(14 * 3);
    for (const p of floors) expect(p.depth).toBeLessThan(floorDepthOffset(1));
    for (const p of pieces.filter((p) => !p.piece.startsWith('floor/'))) expect(p.depth).toBeGreaterThanOrEqual(floorDepthOffset(1));
  });

  it('cuts the storeys under us at our floor and brings their roofs down to it', () => {
    const outside = outsidePieces(building, 0, 0).filter((p) => p.storey === 0);
    const under = underPieces(building, 1, 0, 0);
    expect(under).toHaveLength(outside.length);
    for (const p of under.filter((p) => p.piece.startsWith('wall/'))) expect(p.rise).toBe(floorLift(1));
    const [roof, high] = [under, outside].map((ps) => ps.find((p) => p.piece.startsWith('roof/'))!);
    // Its picture lies a whole storey above its pin; from upstairs that is where our floor is.
    expect(roof!.y - high!.y).toBeCloseTo(196 * 1.6 - floorLift(1));
  });

  it('keeps only as much of a picture as rises to our floor', () => {
    const wall: SheetPiece = [0, 0, 50, 230, 3, 200];
    expect(rowsCut(wall, 160)).toBe(100);
    expect(rowsCut(wall, undefined)).toBe(0);
    expect(rowsCut([0, 0, 50, 40, 3, 20], 160)).toBe(0);
  });
});
