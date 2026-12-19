import { buildingKit, buildingPieces } from '@co-mmo/shared';
import { pictureChecks } from '../building-kit/picture-checks.ts';
import { render, type Texture } from '../building-kit/raster.ts';
import { cutView, PieceCanvas, type CutPiece } from './cut.ts';

type KitHouse = buildingKit.KitHouse;
type HouseLayout = buildingPieces.HouseLayout;

// The piece baker: every kit house of one look drawn in 3D (only here, while
// art is made), each view cut into its cells, and each different piece kept
// once. What it gives back is all 2D: the pieces' maps, and for each house
// which piece stands where in each view.

/** A look's pieces as baked, with their maps, before they are packed into sheets. */
export interface BakedLook {
  pieces: (CutPiece & { uses: number })[];
  houses: Record<string, HouseLayout>;
  /** Houses left out, with why, in words. */
  failed: Record<string, string[]>;
}

/** What baking needs: the look's textures and tile sizes, the pixels per bay, and how much finer the drawing is before it is averaged down. */
export interface BakeOptions {
  textures: Record<string, Texture>;
  tiles: buildingKit.TileSizes;
  u?: number;
  ss?: number;
}

/** Bakes the given houses (all of one look) into shared pieces. A house whose shape or picture checks fail is left out. */
export function bakeLook(houses: KitHouse[], opts: BakeOptions): BakedLook {
  const u = opts.u ?? buildingPieces.PIECE_U;
  const ss = opts.ss ?? 2;
  const out: BakedLook = { pieces: [], houses: {}, failed: {} };
  const bySig = new Map<string, number>();
  for (const house of houses) {
    if (out.houses[house.key] || out.failed[house.key]) continue;
    const baked = bakeHouse(house, opts, u, ss);
    if ('failed' in baked) {
      out.failed[house.key] = baked.failed;
      continue;
    }
    const views: HouseLayout['views'] = {};
    for (const [view, cut] of Object.entries(baked.views)) {
      views[view] = cut.map((p) => {
        let index = bySig.get(p.sig);
        if (index === undefined) {
          index = out.pieces.length;
          bySig.set(p.sig, index);
          out.pieces.push({ ...p, uses: 0 });
        }
        out.pieces[index]!.uses++;
        return [index, p.x, p.y] as const;
      });
    }
    out.houses[house.key] = { frame: baked.frame, views };
  }
  return out;
}

/** Draws every view of one house on one frame and cuts each into pieces, after the kit's checks. */
function bakeHouse(house: KitHouse, opts: BakeOptions, u: number, ss: number): { frame: HouseLayout['frame']; views: Record<string, CutPiece[]> } | { failed: string[] } {
  const cuts = [null, ...house.spec.storeys.map((_, i) => i)];
  const buildings = cuts.map((cut) => new buildingKit.KitBuilding(house.spec, { cut, tiles: opts.tiles }));
  const cv = new PieceCanvas(buildings[0]!.faces, u, ss);
  const views: Record<string, CutPiece[]> = {};
  const failed: string[] = [];
  for (const b of buildings) {
    const view = b.cut === null ? 'outside' : `storey-${b.cut + 1}`;
    const r = render(b.faces, opts.textures, cv);
    for (const c of [...buildingKit.shapeChecks(b), ...pictureChecks(b, r)]) if (!c.ok) failed.push(`${view}: ${c.check}`);
    views[view] = cutView(r, b.k.H);
  }
  if (failed.length) return { failed };
  return { frame: { width: cv.w / ss, height: cv.h / ss, origin: [cv.origin[0] / ss, cv.origin[1] / ss], u }, views };
}
