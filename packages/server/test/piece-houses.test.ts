import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { afterAll, describe, expect, it } from 'vitest';
import { buildingKit } from '@co-mmo/shared';
import { PieceCanvas } from '../src/assets/building-pieces/cut.ts';
import { PieceLibrary } from '../src/assets/building-pieces/library.ts';
import { PieceHouses } from '../src/assets/building-pieces/piece-houses.ts';
import { worldHouses } from '../src/assets/building-pieces/world-houses.ts';
import { lightNeutralMaps } from '../src/assets/building-kit/maps.ts';
import { render, type Texture } from '../src/assets/building-kit/raster.ts';

const SHIPPED = resolve(import.meta.dirname, '../../../assets/building-pieces');
const library = new PieceLibrary({ shippedDir: SHIPPED, url: '/building-pieces' });
const views = (h: buildingKit.KitHouse) => ['outside', ...h.spec.storeys.map((_, i) => `storey-${i + 1}`)];

describe('shipped building pieces', () => {
  const byLook = worldHouses();

  it('has every kit house in the world baked, on the frame its shape gives today', async () => {
    const missing: string[] = [];
    for (const [look, houses] of byLook) {
      const pieces = await library.look(look);
      for (const h of houses) {
        const layout = pieces?.houses[h.key];
        if (!layout) {
          missing.push(`${look}/${h.key}: not baked`);
          continue;
        }
        expect(Object.keys(layout.views), h.key).toEqual(views(h));
        // A shape changed since the bake lands on a different frame: run `npm run bake-pieces`.
        const cv = new PieceCanvas(new buildingKit.KitBuilding(h.spec).faces, layout.frame.u, 2);
        expect(layout.frame, h.key).toEqual({ width: cv.w / 2, height: cv.h / 2, origin: [cv.origin[0] / 2, cv.origin[1] / 2], u: layout.frame.u });
        for (const placed of Object.values(layout.views).flat()) expect(pieces!.pieces[placed[0]], h.key).toBeDefined();
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('piece houses', () => {
  let dir = '';
  afterAll(() => rm(dir, { recursive: true, force: true }));
  const houses = [...worldHouses().get('timber-cottage')!].sort((a, b) => a.spec.W * a.spec.D - b.spec.W * b.spec.D);
  const house = houses[0]!;

  it('composes a baked house into the same files and frame the kit gives the game, once', async () => {
    dir = await mkdtemp(join(tmpdir(), 'piece-houses-'));
    const ph = new PieceHouses({ dir, url: '/piece-houses', pieces: library });
    expect(await ph.baked(house)).toBe(true);
    const info = await ph.info(house, 3);
    expect(info?.status).toBe('ready');
    expect(info?.building).toBe(3);
    expect(Object.keys(info!.views!)).toEqual(views(house));
    expect(info!.views!.outside!.picture).toMatch(new RegExp(`^/piece-houses/${house.key}/outside\\.png\\?v=\\d+$`));
    for (const v of views(house)) {
      for (const suffix of ['', '-normal', '-glow']) {
        const meta = await sharp(join(dir, house.key, `${v}${suffix}.png`)).metadata();
        expect([meta.width, meta.height], `${v}${suffix}`).toEqual([info!.frame!.width, info!.frame!.height]);
      }
    }
    // Asked again (even by a fresh server), it is not composed again.
    const again = await new PieceHouses({ dir, url: '/piece-houses', pieces: library }).info(house, 3);
    expect(again!.views!.outside!.picture).toBe(info!.views!.outside!.picture);
  });

  it('covers exactly what the kit drawing covers', async () => {
    const grey: Texture = { w: 4, h: 4, rgb: new Float32Array(48).fill(0.7) };
    const textures = new Proxy({}, { get: () => grey }) as Record<string, Texture>;
    const frame = (await library.look('timber-cottage'))!.houses[house.key]!.frame;
    const cv = new PieceCanvas(new buildingKit.KitBuilding(house.spec).faces, frame.u, 2);
    const want = lightNeutralMaps(render(new buildingKit.KitBuilding(house.spec, { cut: 0 }).faces, textures, cv)).colour;
    const { data: all, info } = await sharp(await readFile(join(dir, house.key, 'storey-1.png'))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    // A look with rooftop extras stands its houses with room above the roof; the house is below it.
    expect(info.width).toBe(frame.width);
    const data = all.subarray((info.height - frame.height) * frame.width * 4);
    expect(data.length).toBe(want.length);
    let off = 0;
    for (let i = 3; i < want.length; i += 4) if (Math.abs(want[i]! - data[i]!) > 2) off++;
    expect(off).toBe(0);
  });

  it('gives nothing for a shape that has no pieces', async () => {
    const ph = new PieceHouses({ dir: join(dir, 'none'), url: '/piece-houses', pieces: library });
    const odd = { ...house, key: 'no-such-shape' };
    expect(await ph.baked(odd)).toBe(false);
    expect(await ph.info(odd, 0)).toBeUndefined();
  });
});
