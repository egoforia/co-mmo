import sharp from 'sharp';
import { removeKeyBackground, removeKeySpill } from './postprocess.ts';
import { maskChecks, maskToAlpha } from './postprocess/mask.ts';
import { buildPrompt, type AssetDescription } from './style.ts';
import { freeChecks } from './style-check.ts';

// The world's atmosphere pictures (docs/art-pipeline.md, Atmosphere): the
// contact-shadow pad under things that stand, drifting motes, rain, snow,
// dust, puddle ripples and ground mist. They used to be drawn in code with
// canvas gradients. Five are crisp and are painted as ordinary effect sprites
// on magenta, in the game's faceted style. The two that must be soft (the
// shadow pad and the mist) are painted as white-on-black masks, whose
// brightness becomes opacity. All are painted pale and neutral: the game tints
// each one per biome and weather, so one picture serves every land.

/** How an atmosphere picture is painted and cut. */
export type AtmosphereRoute = 'effect' | 'mask';

/** One atmosphere picture: what it is, how it is painted, and its size in the game. */
export interface AtmosphereAnchor {
  id: string;
  route: AtmosphereRoute;
  /** What the picture shows, for the painter. */
  description: AssetDescription;
  /** The game copy's size in pixels: about twice its largest size on screen, so it stays crisp when zoomed. */
  width: number;
  height: number;
}

const NEUTRAL = { main: 'pale neutral silver-grey (#d6d8dc)', secondary: 'soft bone-white (#e8e6e0)' };

const effect = (id: string, name: string, hook: string, body: string, width: number, height: number, details: string[] = []): AtmosphereAnchor => ({
  id,
  route: 'effect',
  width,
  height,
  description: {
    name,
    kind: 'effect',
    biome: 'any',
    silhouetteHook: hook,
    body,
    colors: NEUTRAL,
    details: ['all one pale neutral colour, so the game can tint it any colour', ...details],
    mood: 'quiet, delicate, atmospheric',
  },
});

const mask = (id: string, name: string, hook: string, width: number, height: number): AtmosphereAnchor => ({
  id,
  route: 'mask',
  width,
  height,
  description: { name, kind: 'effect', biome: 'any', silhouetteHook: hook, body: hook, colors: { main: 'white on black' }, mood: 'soft' },
});

/** The seven atmosphere pictures, by the id the game loads them under. */
export const ATMOSPHERE_ANCHORS: AtmosphereAnchor[] = [
  effect('atmo-mote', 'Drifting mote', 'one single crisp faceted four-pointed spark of light, alone', 'one four-pointed faceted spark filling the middle of the picture, seen face-on, crisp edges', 32, 32, ['nothing else at all around it: no shards, fragments, swirls, trails or smaller sparks']),
  effect('atmo-snowflake', 'Snowflake', 'one small crisp faceted six-pointed snowflake', 'a single small six-pointed flake of carved ice facets, seen face-on', 32, 32),
  effect('atmo-rain-streak', 'Raindrop streak', 'one thin straight falling raindrop streak, tapering to a point at the top', 'a single long thin vertical streak of water, faceted, much taller than wide', 8, 64, ['upright, perfectly vertical']),
  effect('atmo-dust-wisp', 'Dust wisp', 'one short curl of wind-blown grit and sand', 'a single small horizontal curl of sand grains blowing to the right, flat facets', 48, 24),
  effect('atmo-ripple', 'Puddle ripple', 'one thin flat ring of a raindrop ripple on a puddle', 'a single thin oval ring lying flat on the ground, seen from the isometric camera so it is twice as wide as tall, empty inside', 64, 32, ['the inside of the ring is empty background', 'nothing else at all around the ring: no shards, splashes, droplets or fragments']),
  mask('atmo-contact-shadow', 'Contact shadow pad', 'one flat soft oval twice as wide as it is tall, solid and brightest in its middle and fading smoothly to black at its rim, like a soft shadow on the ground under a standing thing seen from above at a 2:1 angle', 128, 64),
  mask('atmo-mist', 'Ground mist bank', 'one long low bank of drifting mist, about twice as wide as tall, made of two or three overlapping soft rounded layers of slightly different brightness, with soft wisps at its edges, fading smoothly to black before every edge', 256, 128),
];

/** The words a mask is painted from: plain soft greyscale, none of the sprite style's facets or colours. */
export function maskPrompt(a: AtmosphereAnchor): string {
  return [
    'A soft greyscale mask for a game effect.',
    'One single soft white shape on a plain pure black (#000000) background that fills the whole square frame.',
    'Pure greyscale: no colour at all, no texture, no noise, no detail, no outline, no other objects, no text.',
    'The shape sits in the middle with wide black margins, and fades to pure black well before every edge.',
    `Shape: ${a.description.silhouetteHook}.`,
  ].join('\n');
}

/** The words an atmosphere picture is painted from. */
export function atmospherePrompt(a: AtmosphereAnchor): string {
  return a.route === 'mask' ? maskPrompt(a) : buildPrompt(a.description);
}

/** The game copy of a painted atmosphere picture, or why it cannot be used. */
export async function processAtmosphere(a: AtmosphereAnchor, raw: Buffer): Promise<{ png: Buffer } | { why: string }> {
  if (a.route === 'mask') {
    const verdict = await maskChecks(raw);
    if (!verdict.pass) return { why: verdict.why! };
    return { png: await maskToAlpha(raw, a.width, a.height) };
  }
  const cut = await removeKeyBackground(raw, undefined, { holes: true });
  const verdict = await freeChecks(cut.png, cut.clean);
  if (!verdict.pass) return { why: verdict.why! };
  const clean = await removeKeySpill(cut.png, undefined, cut.key);
  const trimmed = await sharp(clean).trim({ threshold: 1 }).png().toBuffer();
  // Centred in its box: these float in the air or lie flat, they have no feet.
  const png = await sharp(trimmed).resize(a.width, a.height, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' }).png().toBuffer();
  return { png };
}
