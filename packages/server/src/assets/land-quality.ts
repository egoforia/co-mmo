// The free checks over every land at once (docs/ground-and-water.md, The
// quality loop): each biome's ground and water measured at game size, and
// whether its shore reads. `npm run surfaces` prints it; a test holds every
// land to it, with the lands that broke a rule before the gate listed so that
// list can only shrink.
import { BIOMES, biomeLook, type BiomeId } from '@co-mmo/shared';
import { busyReason, hueStep, shorelineReason, surfaceStats, type SurfaceStats } from './surface-check.ts';

/** One land's ground and water, measured, with every rule they break. */
export interface LandQuality {
  biome: BiomeId;
  ground: { id: string; stats: SurfaceStats };
  water: { id: string; stats: SurfaceStats };
  /** Lightness and colour steps between them. */
  shore: { lightness: number; colour: number };
  /** Each broken rule, as `<part>: <why>` with part ground, water or shore. */
  breaks: string[];
}

/** The rules a land breaks, as short keys (`ground-busy`, `water-busy`, `shore`) for a list of known breaks. */
export function breakKeys(land: LandQuality): string[] {
  return land.breaks.map((b) => `${land.biome}:${b.startsWith('shore') ? 'shore' : `${b.split(':')[0]}-busy`}`);
}

/**
 * Measures every land whose ground and water pictures `read` finds (by
 * picture id); lands not painted yet are left out.
 */
export async function measureLands(read: (id: string) => Promise<Buffer | undefined>): Promise<LandQuality[]> {
  const lands: LandQuality[] = [];
  for (const biome of Object.keys(BIOMES) as BiomeId[]) {
    const look = biomeLook(biome);
    const [groundPng, waterPng] = await Promise.all([read(look.ground), read(look.water)]);
    if (!groundPng || !waterPng) continue;
    const [ground, water] = await Promise.all([surfaceStats(groundPng), surfaceStats(waterPng)]);
    const breaks = [
      busyReason(ground) && `ground: ${busyReason(ground)}`,
      busyReason(water) && `water: ${busyReason(water)}`,
      shorelineReason(ground, water) && `shore: ${shorelineReason(ground, water)}`,
    ].filter((b): b is string => Boolean(b));
    lands.push({
      biome, ground: { id: look.ground, stats: ground }, water: { id: look.water, stats: water },
      shore: { lightness: Math.abs(ground.mean - water.mean), colour: hueStep(ground, water) }, breaks,
    });
  }
  return lands;
}
