// The Inspector's Ground checks: the free checks a painted ground, water or
// building floor is held to (docs/ground-and-water.md), measured on the
// copy the game shows, with what to change in its words when one fails.
// Paints nothing and costs nothing.
import { BIOMES, BUILDING_STYLES, biomeLook, type BiomeId } from '@co-mmo/shared';
import type { KitAsset } from '../assets/kit.ts';
import type { ArtCatalog } from './catalog.ts';
import { codeLightness, colourCode, DARKNESS_SLACK } from '../assets/ground-darkness.ts';
import {
  REPEAT_MAX_BLOTCH, REPEAT_MAX_EDGE, REPEAT_MAX_SEAM, SURFACE_MAX_GRAIN, SURFACE_MAX_SPREAD, WATER_MIN_HUE_STEP, WATER_MIN_STEP,
  hueStep, repeatStats, shoreReads, surfaceStats,
} from '../assets/surface-check.ts';
import { TILE_MAX_LIGHTNESS } from '../assets/style-check.ts';

/** One check, as the Inspector shows it. */
export interface GroundCheckRow {
  id: 'spread' | 'grain' | 'darkness' | 'pale' | 'water' | 'seam' | 'edge' | 'blotch';
  label: string;
  /** What it measured and the limit, in a few words. */
  value: string;
  pass: boolean;
  /** What to change in its words when it fails. */
  tip?: string;
}

/** A ground's checks for the Studio Inspector. */
export interface GroundCheck {
  kind: 'ground' | 'water' | 'floor';
  /** The version measured: the game's current one, or an earlier one. */
  version: string;
  rows: GroundCheckRow[];
  /** What each check measured, as a number, by check id (the try log and the tuning report read these). */
  measures?: Record<string, number>;
}

/** What a picture is, when it is a ground: its kind, main colour words, span and the biome water or ground it lies beside. */
export interface GroundInfo {
  kind: GroundCheck['kind'];
  main?: string;
  span: number;
  /** The water beside a ground, or the ground beside a water. */
  neighbour?: string;
}

/** Whether a picture is a ground, water or building floor, and what it is checked against; undefined for any other picture. */
export function groundInfo(id: string, kit: KitAsset | undefined): GroundInfo | undefined {
  if (kit?.kind === 'tile') {
    const look = kit.biome && kit.biome in BIOMES ? biomeLook(kit.biome as BiomeId) : undefined;
    if (kit.water) return { kind: 'water', span: kit.span ?? 1, ...(look ? { neighbour: look.ground } : {}) };
    if (kit.framing) return undefined;
    // The shore is where the land's ground meets its water; a path need not reach it.
    const beside = look?.ground === id ? look.water : undefined;
    return { kind: 'ground', main: kit.colors.main, span: kit.span ?? 1, ...(beside ? { neighbour: beside } : {}) };
  }
  const style = /^(.+)-floor$/.exec(id)?.[1];
  const def = style ? BUILDING_STYLES[style] : undefined;
  // Every building floor repeats like a ground; only one written as a ground names the colour code its darkness is held to.
  if (def) return { kind: 'floor', ...(def.groundFloor ? { main: def.floor } : {}), span: 1 };
  return undefined;
}

const n = (v: number) => (Math.round(v * 10) / 10).toString();

/** Measures a ground's game copy (and its neighbour's, for the shore) and says which checks pass. */
export async function groundCheck(info: GroundInfo, png: Buffer, version: string, neighbourPng?: Buffer): Promise<GroundCheck> {
  const stats = await surfaceStats(png, undefined, info.span);
  const repeat = await repeatStats(png, info.span);
  const rows: GroundCheckRow[] = [
    {
      id: 'spread', label: 'Big contrast', value: `${n(stats.spread)} (at most ${SURFACE_MAX_SPREAD})`, pass: stats.spread <= SURFACE_MAX_SPREAD,
      tip: 'Keep its two colour codes a few steps apart and say "very low contrast"; look at its edges first, a darker rim reads as contrast too.',
    },
    {
      id: 'grain', label: 'Fine detail', value: `${n(stats.grain)} (at most ${SURFACE_MAX_GRAIN})`, pass: stats.grain <= SURFACE_MAX_GRAIN,
      tip: 'Too many small shapes: name one natural structure, count its shapes ("three or four faint low bumps") and take out the extra nouns.',
    },
    {
      id: 'pale', label: 'Dark enough', value: `lightness ${Math.round(stats.mean)} (at most ${TILE_MAX_LIGHTNESS})`, pass: stats.mean <= TILE_MAX_LIGHTNESS,
      tip: 'Grounds stay dark so lamps and people stand out: pick darker colour codes.',
    },
  ];
  const code = info.kind === 'water' ? undefined : colourCode(info.main);
  if (code) {
    const target = codeLightness(code);
    rows.push({
      id: 'darkness', label: 'Matches its colour', value: `lightness ${Math.round(stats.mean)}, ${code} is ${Math.round(target)} (within ${DARKNESS_SLACK})`,
      pass: Math.abs(stats.mean - target) <= DARKNESS_SLACK,
      tip: `The model follows a code's hue, not its darkness: say how dark it is in words too, as dark as ${code}.`,
    });
  }
  rows.push(
    {
      id: 'seam', label: 'Edges meet', value: `jump ${n(repeat.seam)} (at most ${REPEAT_MAX_SEAM})`, pass: repeat.seam <= REPEAT_MAX_SEAM,
      tip: 'A line shows where copies join: ask for it to run off all four edges with no border, or check how the picture is cut.',
    },
    {
      id: 'edge', label: 'Even to the edges', value: `${repeat.edge < 0 ? 'edges darker' : 'edges lighter'} by ${n(Math.abs(repeat.edge))} (at most ${REPEAT_MAX_EDGE})`, pass: Math.abs(repeat.edge) <= REPEAT_MAX_EDGE,
      tip: 'Every tile shows as a square: ask for even light from edge to edge, with no vignette or lit middle.',
    },
    {
      id: 'blotch', label: 'No big patches', value: `${n(repeat.blotch)} (at most ${REPEAT_MAX_BLOTCH})`, pass: repeat.blotch <= REPEAT_MAX_BLOTCH,
      tip: 'A big light or dark patch shows again on every tile: ask for one even field, or paint it over four tiles each way.',
    },
  );
  let shore: { shoreLightness: number; shoreColour: number } | undefined;
  if (neighbourPng) {
    const other = await surfaceStats(neighbourPng);
    const step = Math.abs(stats.mean - other.mean);
    shore = { shoreLightness: step, shoreColour: hueStep(stats, other) };
    rows.push({
      id: 'water', label: info.kind === 'water' ? 'Apart from its ground' : 'Apart from its water',
      value: `${Math.round(step)} apart in lightness (at least ${WATER_MIN_STEP}) or ${Math.round(hueStep(stats, other))} in colour (at least ${WATER_MIN_HUE_STEP})`,
      pass: shoreReads(stats, other),
      tip: 'The shore is hard to see, above all at night: make this darker or lighter than the one beside it, or a clearly different colour (cool teal water against warm or grey ground).',
    });
  }
  const measures: Record<string, number> = { spread: stats.spread, grain: stats.grain, lightness: stats.mean, seam: repeat.seam, edge: repeat.edge, blotch: repeat.blotch };
  if (shore) Object.assign(measures, shore);
  return { kind: info.kind, version, rows: rows.map((r) => (r.pass ? { id: r.id, label: r.label, value: r.value, pass: true } : r)), measures };
}

/** Reads a picture's game copy (or an earlier version, and its neighbour's game copy) and checks it; undefined for a picture that is no ground or cannot be read. */
export async function checkGround(asset: string, version: string, catalog: ArtCatalog, readArt: ((file: string) => Promise<Buffer>) | undefined): Promise<GroundCheck | undefined> {
  const info = groundInfo(asset, catalog.kitAsset(asset));
  const read = async (id: string, v = 'current') => {
    const file = v === 'current' ? await catalog.pictureFile(id) : (await catalog.history.versions(id)).find((x) => x.id === v)?.url;
    return file && readArt ? readArt(file).catch(() => undefined) : undefined;
  };
  const png = info && (await read(asset, version));
  return png ? groundCheck(info, png, version, info.neighbour ? await read(info.neighbour) : undefined) : undefined;
}
