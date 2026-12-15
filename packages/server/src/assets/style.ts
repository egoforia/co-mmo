import { darknessWords } from './ground-darkness.ts';
import { BIOMES, artFootprint, type BiomeId, type Footprint } from '@co-mmo/shared';

import { STYLE } from './style-profile.ts';

// The active art style's words under the names the prompt builders and tools
// use (style-profile.ts holds the words themselves).
export const STYLE_VERSION = STYLE.version;
export const BASE_PROMPT = STYLE.base;
/** The flat colour sprites are painted on; the pipeline turns it transparent. */
export const KEY_COLOR = STYLE.keyColor;
export const SPRITE_FRAMING = STYLE.sprite.framing;
export const TILE_FRAMING = STYLE.tile.framing;
export const WATER_FRAMING = STYLE.water.framing;
/** The water framing for what is framed as water but is not, such as lava or a cloud sea. */
export const OTHER_LIQUID_FRAMING = STYLE.water.otherFraming;
export const NEGATIVE_PROMPT = STYLE.negatives;
const SPRITE_NEGATIVE = STYLE.sprite.negatives;
const TILE_NEGATIVE = STYLE.tile.negatives;
const WATER_NEGATIVE = STYLE.water.negatives;
const OTHER_LIQUID_NEGATIVE = STYLE.water.otherNegatives;

/** A prop is scenery the biome is built from: trees, palms, cacti, rocks. An effect is a flash of action, such as a sword slash. */
export type AssetKind = 'player' | 'npc' | 'monster' | 'item' | 'set-piece' | 'prop' | 'tile' | 'effect' | 'decal';

/** Pixel size of each kind at full resolution (Style Bible, Global rules). */
export const ASSET_SIZES: Record<AssetKind, { width: number; height: number }> = {
  player: { width: 128, height: 192 },
  npc: { width: 128, height: 192 },
  monster: { width: 128, height: 128 },
  item: { width: 128, height: 128 },
  'set-piece': { width: 512, height: 512 },
  prop: { width: 192, height: 256 },
  tile: { width: 128, height: 128 },
  effect: { width: 128, height: 128 },
  // A flat ground patch, about one tile (docs/ground-and-water.md).
  decal: { width: 128, height: 128 },
};

/** The structured description the wish compiler fills in (Style Bible, Describing assets). */
export interface AssetDescription {
  name: string;
  kind: AssetKind;
  biome: BiomeId | 'any';
  silhouetteHook: string;
  body: string;
  materials?: string[];
  colors: { main: string; secondary?: string; accent?: string };
  details?: string[];
  mood: string;
  /** Kind-specific extras, e.g. role for NPCs or threat for monsters. */
  extra?: Record<string, string>;
  /** Words on how it is seen and framed, in place of its kind's (a wall face seen from the front, not ground from above). */
  framing?: string;
  /** A tile that is water (a lake, sea or lava), framed by the water rules instead of the ground's. */
  water?: boolean;
  /** A water tile that is not water (lava, a cloud sea): framed as water, without water's own dark cool look. */
  notWater?: boolean;
  /** A ground tile painted as one picture covering this many game tiles each way (docs/ground-and-water.md). */
  span?: number;
  /** A sheet of flat ground patches (kind 'decal'): its grid, cut apart after painting. */
  patches?: { cols: number; rows: number };
}

/**
 * The tiles a picture is painted standing on: in the isometric style, the
 * footprint of a set piece, prop or piece of furniture that has one.
 */
export function paintedFootprint(id: string, kind = 'set-piece'): Footprint | undefined {
  if (kind === 'tile' || kind === 'effect' || kind === 'decal') return undefined;
  return artFootprint(id);
}

/** How a thing is painted standing on its footprint, so the game can stand it on those tiles. */
export function footprintWords(fp: Footprint): string {
  const tiles = (n: number) => (n === 1 ? 'one tile' : `${n} tiles`);
  const sides = fp.width === fp.height ? `${tiles(fp.width)} along each side` : `${tiles(fp.width)} from the left corner down to the front corner, and ${tiles(fp.height)} from the front corner up to the right corner`;
  // Said twice over on purpose: told only where it stands, the models paint the patch too (a deck, a floor tile, a rug) under it.
  return `Footprint: it stands on a diamond-shaped patch of ground ${sides}. Its base fills that patch exactly, from the patch's left corner to its right corner, and nothing on the ground reaches past it. The patch itself is NOT drawn: no floor, tile, deck, planks, paving, rug, mat, plinth or base plate under it; the game paints the ground. Only the thing itself, its own feet, wheels or base touching the magenta.\n${FOOTPRINT_GUIDE_WORDS}`;
}

/**
 * Words for the footprint guide (footprint-guide.ts), sent as the last image
 * with every painting that has a footprint: told only in words, the models
 * guessed the angle and the depth of the patch.
 */
export const FOOTPRINT_GUIDE_WORDS = "The last image is a footprint guide: on magenta, thin white lines outline that patch at the game's exact camera angle, dashed lines split it into its tiles, and a dot marks each of its four corners. Seen from that same angle, stand the thing on the patch: its base's front edges run along the two lower white lines, sloping one step down for every two across, and its feet or base corners sit on the left, front and right dots. The guide only shows where it stands: do not paint the lines, the dots or the patch.";

/** Builds the full text prompt: base style, biome signatures, subject, the tiles it stands on, things to avoid. */
export function buildPrompt(d: AssetDescription, footprint?: Footprint): string {
  const tile = d.kind === 'tile';
  const water = tile && d.water === true;
  const realWater = water && !d.notWater;
  // Flat surfaces seen straight from above get no camera angle in their words (docs/ground-and-water.md).
  const surface = tile || Boolean(d.patches);
  // A tile with its own framing (a wall face) keeps the shared style; plain ground and open water each get their own base words.
  const ground = tile && !water && !d.framing;
  const base = ground ? STYLE.groundBase : realWater ? STYLE.waterBase : surface && !d.framing ? STYLE.surfaceBase : BASE_PROMPT;
  const lines = [base, d.framing ?? (d.patches ? patchesFraming(d.patches) : water ? (d.notWater ? OTHER_LIQUID_FRAMING : WATER_FRAMING) : tile ? TILE_FRAMING : SPRITE_FRAMING)];
  if (tile && !water && d.span && d.span > 1) lines.push(wideGroundWords(d.span));
  if (d.biome !== 'any') {
    const b = BIOMES[d.biome];
    // A biome's light tint made grounds paint lighter than their colour codes, so a ground keeps its own darkness.
    // Water too: Frostpeak's water painted 18 lighter than its colour code under its biome's light tint.
    lines.push(ground || water
      ? `Biome: ${b.name}. Palette leans on its key colours and the mood of ${b.name}; keep this ${water ? 'surface' : 'ground'}'s own darkness.`
      : `Biome: ${b.name}. Palette leans on its key colours; light tint and mood of ${b.name}.`);
  }
  const subject = [
    `${d.name} (${d.kind}).`,
    `Most recognisable feature: ${d.silhouetteHook}.`,
    `Body and shape: ${d.body}.`,
    d.materials?.length ? `Materials: ${d.materials.join(', ')}.` : '',
    `Colours: main ${d.colors.main}${d.colors.secondary ? `, secondary ${d.colors.secondary}` : ''}${d.colors.accent ? `, small accent of ${d.colors.accent}` : ''}.`,
    // Details are often whole sentences; their own full stops would double the one that ends the list.
    d.details?.length ? `Details: ${d.details.slice(0, 3).map((x) => x.trim().replace(/[.!?]+$/, '')).join('; ')}.` : '',
    d.extra ? Object.entries(d.extra).map(([k, v]) => `${k}: ${v}.`).join(' ') : '',
    `Mood: ${d.mood}.`,
  ].filter(Boolean);
  lines.push(`Subject: ${subject.join(' ')}`);
  const darkness = ground ? darknessWords(d.colors.main) : water ? darknessWords(d.colors.main, 'surface') : undefined;
  if (darkness) lines.push(darkness);
  if (footprint) lines.push(footprintWords(footprint));
  if (ground) lines.push(`Avoid: ${STYLE.groundNegatives.join(', ')}.`);
  else if (realWater) lines.push(`Avoid: ${WATER_NEGATIVE.join(', ')}.`);
  else lines.push(`Avoid: ${[...NEGATIVE_PROMPT.filter((w) => !surface || w !== 'top-down view'), ...(d.patches ? STYLE.patches.negatives : water ? OTHER_LIQUID_NEGATIVE : tile ? TILE_NEGATIVE : SPRITE_NEGATIVE)].join(', ')}.`);
  return lines.join('\n');
}

/** Fills a style template's {name} slots. */
const fill = (template: string, values: Record<string, number>) => template.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? `{${k}}`));

/** The words added to a ground tile painted as one picture covering `span` by `span` game tiles. */
export function wideGroundWords(span: number): string {
  return fill(STYLE.wideGround, { span, cells: span * span, patchesLow: span * span * 3, patchesHigh: span * span * 4 });
}

/** How a sheet of flat ground patches is framed, `cols` by `rows`. */
export function patchesFraming(grid: { cols: number; rows: number }): string {
  return fill(STYLE.patches.framing, { count: grid.cols * grid.rows, cols: grid.cols, rows: grid.rows });
}
