import type Phaser from 'phaser';
import { generateRegion, type RegionDef, type RegionMap } from '@co-mmo/shared';
import { PROJECTION } from '../projection.ts';
import { registerDiamondTileset, registerKitTileset, registerStoreyTileset, registerTileset } from '../textures.ts';

// Laying out a land beside ours and drawing it in one go stopped the game for
// a good part of a second. What can be made ahead of the drawing is made here
// a piece at a time, a frame or so apart: the layout, then each strip of
// tiles. All of it is kept by name where it is made, so the drawing that
// follows (regions.ts drawRegion) finds it ready.

/** Makes a strip of diamond tiles from a square one, as groundLayer will ask for it. */
function diamonds(scene: Phaser.Scene, square: string): void {
  registerDiamondTileset(scene, square, PROJECTION.ground.width, PROJECTION.ground.height);
}

/** The strips of tiles a land's ground, buildings and floors are drawn from, each a step of its own, none twice. */
function tileSteps(scene: Phaser.Scene, map: RegionMap): (() => void)[] {
  const steps = new Map<string, () => void>();
  steps.set('land', () => diamonds(scene, registerTileset(scene, map.def)));
  const look = (style: string, art: unknown) => `${style} ${JSON.stringify(art)}`;
  for (const b of map.buildings) steps.set(look(b.style, b.art), () => diamonds(scene, registerKitTileset(scene, b.style, b.art)));
  // A building drawn tile by tile brings its floors itself (tile-buildings.ts).
  for (const s of map.storeys) if (!s.building) steps.set(look(s.style, s.art), () => diamonds(scene, registerStoreyTileset(scene, s)));
  return [...steps.values()];
}

/** Gets a land ready to be drawn, one step for each `next`; done once nothing is left to make ahead. */
export function* landSteps(scene: Phaser.Scene, def: RegionDef, size: number): Generator<void> {
  const map = generateRegion(def, size);
  yield;
  for (const step of tileSteps(scene, map)) {
    step();
    yield;
  }
}
