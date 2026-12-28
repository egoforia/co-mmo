import type Phaser from 'phaser';
import { generateRegion, type RegionDef, type RegionMap } from '@co-mmo/shared';
import { PROJECTION } from '../projection.ts';
import { registerDiamondTileset, registerKitTileset, registerStoreyTileset, registerTileset } from '../textures.ts';

// Laying out a land beside ours and drawing it in one go stopped the game for
// a good part of a second. What can be made ahead of the drawing is made here
// a piece at a time, a frame or so apart: the layout, then each strip of
// tiles. All of it is kept by name where it is made, so the drawing that
// follows (regions.ts drawRegion) finds it ready.

/** Between two steps, in milliseconds: a frame or two, so the game goes on between them. */
const AHEAD_MS = 50;

/** Of the lands around, those that touch `ours`, corners too. */
export function touching(ours: RegionDef, around: readonly RegionDef[]): RegionDef[] {
  return around.filter((n) => Math.max(Math.abs(n.at.x - ours.at.x), Math.abs(n.at.y - ours.at.y)) === 1);
}

/**
 * The strips of tiles a land's ground, buildings and floors are drawn from.
 * Each is two steps, as each takes a good part of a frame or more: the square
 * tiles, copied from paintings that are unpacked for it, then the same tiles
 * turned to diamonds, as groundLayer will ask for them.
 */
function tileSteps(scene: Phaser.Scene, map: RegionMap): (() => void)[] {
  const { width, height } = PROJECTION.ground;
  // By look, so buildings and floors that share one are made ready once.
  const strips = new Map<string, () => string>([['land', () => registerTileset(scene, map.def)]]);
  const look = (style: string, art: unknown) => `${style} ${JSON.stringify(art)}`;
  for (const b of map.buildings) strips.set(look(b.style, b.art), () => registerKitTileset(scene, b.style, b.art));
  // A building drawn tile by tile brings its floors itself (tile-buildings.ts).
  for (const s of map.storeys) if (!s.building) strips.set(look(s.style, s.art), () => registerStoreyTileset(scene, s));
  return [...strips.values()].flatMap((square) => [() => void square(), () => void registerDiamondTileset(scene, square(), width, height)]);
}

/** Gets a land ready to be drawn, one step for each `next`; done once nothing is left to make ahead. */
function* landSteps(scene: Phaser.Scene, def: RegionDef): Generator<void> {
  const map = generateRegion(def);
  yield;
  for (const step of tileSteps(scene, map)) {
    step();
    yield;
  }
}

/**
 * Brings in the lands beside ours one at a time, so the world does not stop
 * while they are drawn: `waves.neighbours` counts how many may be drawn, and
 * turns Infinity when all are in. `undrawn(n)` is the nth land beside ours
 * while it still has to be drawn; `show` draws those counted.
 */
export function bringIn(scene: Phaser.Scene, waves: { neighbours: number }, undrawn: (n: number) => RegionDef | undefined, show: () => void): void {
  let ahead: { land: string; steps: Generator<void> } | undefined;
  const next = () => {
    const land = undrawn(waves.neighbours);
    if (land) {
      // We may have walked into another land meanwhile, with others beside it.
      if (ahead?.land !== land.id) ahead = { land: land.id, steps: landSteps(scene, land) };
      if (!ahead.steps.next().done) return void scene.time.delayedCall(AHEAD_MS, next);
    }
    waves.neighbours = waves.neighbours >= 8 ? Infinity : waves.neighbours + 1;
    show();
    if (waves.neighbours !== Infinity) scene.time.delayedCall(AHEAD_MS, next);
  };
  next();
}
