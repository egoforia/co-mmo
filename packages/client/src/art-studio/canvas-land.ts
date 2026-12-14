// The Studio canvas's pictures (loaded once per page, lit at the hour
// chosen) and "In its land": the land's own painted trees and rocks stood
// around the asset, as the game stands them, so the artist sees it among
// what it will stand beside. Nothing here is drawn by code: every picture is
// one the game shows.

import { biomeLook, type ArtManifest, type BiomeId } from '@co-mmo/shared';
import { litPicture } from '../light-preview.ts';
import { workedOutNormalMap } from '../normal-preview.ts';
import { PROJECTION } from '../projection.ts';
import type { Floor } from '../tile-stand.ts';

type Picture = HTMLImageElement | HTMLCanvasElement;

const loaded = new Map<string, Promise<Picture | undefined>>();

/** A picture as it is, or undefined when it cannot be read. */
export function image(url: string | undefined): Promise<HTMLImageElement | undefined> {
  if (!url) return Promise.resolve(undefined);
  const img = new Image();
  img.src = url;
  return img.decode().then(() => img, () => undefined);
}

/** A picture, lit at `hour` when one is chosen; loaded once per page. */
export function picture(url: string | undefined, hour: number | undefined, figure: boolean): Promise<Picture | undefined> {
  if (!url) return Promise.resolve(undefined);
  const key = `${url}@${hour ?? 'unlit'}`;
  let p = loaded.get(key);
  if (!p) {
    p = hour === undefined ? image(url) : workedOutNormalMap(url).then((n) => litPicture(url, n, hour, figure)).catch(() => image(url));
    loaded.set(key, p);
  }
  return p;
}

/** One neighbour: where its feet stand (tiles), what it is, and whether it stands in front of the asset. */
export interface LandSpot {
  x: number;
  y: number;
  kind: 'tree' | 'rock';
  variant: number;
  front: boolean;
}

/** Where the land's trees and rocks stand around the asset's tiles: behind on both sides, and beside it in front, never on its tiles or the player's. */
export function landSpots(floor: Floor): LandSpot[] {
  return [
    { x: floor.left - 1.5, y: floor.top - 1.5, kind: 'tree', variant: 0, front: false },
    { x: floor.right + 1.5, y: floor.top - 1.5, kind: 'tree', variant: 1, front: false },
    { x: floor.right + 2.5, y: floor.bottom - 0.5, kind: 'tree', variant: 2, front: true },
    { x: floor.right + 0.5, y: floor.bottom + 1.5, kind: 'rock', variant: 0, front: true },
  ];
}

/** The land's neighbours' pictures, by spot. */
export type LandArt = (Picture | undefined)[];

/** Loads each spot's picture from the land's own trees and rocks (the Sanctum's when it has none painted). */
export async function loadLand(land: string | undefined, manifest: ArtManifest, hour: number | undefined, spots: readonly LandSpot[]): Promise<LandArt> {
  const looks = [biomeLook((land ?? 'sanctum') as BiomeId), biomeLook('sanctum' as BiomeId)];
  const pick = (kind: 'tree' | 'rock', variant: number) => {
    for (const look of looks) {
      const ids = (kind === 'rock' ? look.rocks : look.trees).filter((id) => manifest[id]);
      if (ids.length) return `/${manifest[ids[variant % ids.length]!]!.file}`;
    }
    return undefined;
  };
  return Promise.all(spots.map((s) => picture(pick(s.kind, s.variant), hour, false)));
}

/** Draws the neighbours standing behind the asset (`front` false) or in front of it, at game size. */
export function drawLand(g: CanvasRenderingContext2D, spots: readonly LandSpot[], art: LandArt | undefined, o: { x: number; y: number; s: number }, front: boolean): void {
  spots.forEach((spot, i) => {
    const pic = art?.[i];
    if (!pic || spot.front !== front) return;
    // Feet near the picture's bottom, as the game stands its trees and rocks (origin 0.5, 0.97).
    const feet = PROJECTION.toScreen(spot.x, spot.y);
    g.drawImage(pic, o.x + (feet.x - pic.width / 2) * o.s, o.y + (feet.y - pic.height * 0.97) * o.s, pic.width * o.s, pic.height * o.s);
  });
}
