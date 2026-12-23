import { TILE_PIXELS } from './constants.ts';
import { gameHour, type Weather } from './sky.ts';
import { fitOf, type FitLight } from './asset-fit.ts';
import { FLAME_LIGHT, type Light } from './light.ts';

// How the world is lit, as numbers both the game's lighting and God's View's
// previews use. Pictures are painted light-neutral; the light comes from
// here: the sky's colour all round, a sun that rises low and warm on the
// left, stands overhead at midday and sets low and orange on the right, a
// dim cool moon overhead at night, and lamps (light.ts). Characters get a
// faint rim light so they stay readable under any of it. No shadows yet.
//
// Directions are as a picture's normal map has them: x to the right, y up
// the screen, z out of the screen towards the viewer.

/** A light from far away: which way it shines from, and its colour times its strength. */
export interface Sun {
  /** Unit vector from a surface towards the sun or moon. */
  dir: [number, number, number];
  /** Colour times strength, 0 to about 1 a channel. */
  color: [number, number, number];
}

/** The light everything gets from the sky whatever way it faces, as a share of the sky's colour. */
export const SKY_FILL = 0.55;
/** The faint witchlight rim on a character's outline, so they stand out against dark stone at any hour. */
export const RIM_LIGHT: [number, number, number] = [0.28, 0.34, 0.46];

/** The sun or moon at set hours of the game day, eased between (Perpetual Gloaming). */
const KEYS: { hour: number; dir: [number, number, number]; color: [number, number, number] }[] = [
  { hour: 0, dir: [0, 0.25, 1], color: [0.28, 0.36, 0.58] }, // the moon, overhead, dim and cool
  { hour: 4.5, dir: [0, 0.25, 1], color: [0.28, 0.36, 0.58] },
  { hour: 6, dir: [-0.85, 0.2, 0.5], color: [0.76, 0.48, 0.28] }, // dawn, low on the left, copper-amber
  { hour: 9, dir: [-0.5, 0.25, 0.85], color: [0.64, 0.55, 0.52] },
  { hour: 12.5, dir: [0, 0.25, 1], color: [0.62, 0.58, 0.62] }, // midday gloaming, steep planar contrast
  { hour: 16, dir: [0.5, 0.25, 0.85], color: [0.66, 0.52, 0.48] },
  { hour: 19, dir: [0.85, 0.2, 0.5], color: [0.8, 0.42, 0.22] }, // dusk, low on the right, burnt ember
  { hour: 20.5, dir: [0, 0.25, 1], color: [0.28, 0.36, 0.58] },
  { hour: 24, dir: [0, 0.25, 1], color: [0.28, 0.36, 0.58] },
];

/** How much of the sun gets through each weather; the rest is spread into the sky's light. */
const THROUGH: Record<Weather, number> = { clear: 1, cloudy: 0.45, rain: 0.3, storm: 0.2, fog: 0.25, snow: 0.45, sandstorm: 0.35 };

const unit = (v: [number, number, number]): [number, number, number] => {
  const len = Math.hypot(...v) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
};
const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i]! - x) * t) as [number, number, number];

/** The sun or moon at `phase` of the day (0 midnight) in `weather`. */
export function sunAt(phase: number, weather: Weather = 'clear'): Sun {
  const h = gameHour(phase);
  const i = Math.max(0, KEYS.findIndex((k) => k.hour > h) - 1);
  const a = KEYS[i]!;
  const b = KEYS[i + 1] ?? a;
  const t = b.hour > a.hour ? (h - a.hour) / (b.hour - a.hour) : 0;
  const eased = (1 - Math.cos(Math.PI * t)) / 2;
  const through = THROUGH[weather] ?? 1;
  return { dir: unit(mix(a.dir, b.dir, eased)), color: mix(a.color, b.color, eased).map((c) => c * through) as [number, number, number] };
}

/** How much the sky lights everything all round at `weather`: more when clouds spread the sun. */
export function skyFill(weather: Weather = 'clear'): number {
  return SKY_FILL + (1 - (THROUGH[weather] ?? 1)) * 0.35;
}

/**
 * The light reaching a surface facing `normal`, as a colour: the sky's
 * colour all round plus the sun or moon on the side facing it, plus the rim
 * light when `rim` (characters). The game's shader does the same sum.
 */
export function lightOn(normal: [number, number, number], sky: [number, number, number], sun: Sun, fill: number, rim = false): [number, number, number] {
  const facing = Math.max(0, normal[0] * sun.dir[0] + normal[1] * sun.dir[1] + normal[2] * sun.dir[2]);
  const edge = rim ? (1 - Math.min(1, Math.max(0, normal[2]))) ** 2 : 0;
  return [0, 1, 2].map((c) => sky[c]! * (fill + sun.color[c]! * facing) + RIM_LIGHT[c]! * edge) as [number, number, number];
}

/**
 * The steady light inside a building, whatever the hour or weather outside:
 * a warm all-round colour and its share, with no sun or moon. Rooms stay
 * readable at night, and their own lamps still add to it.
 */
export const INDOOR_LIGHT = { tint: 0xf0dcc0, fill: 1 };

/** A faint cool glow around your own character after dark, so the ground at your feet stays readable. */
export const SELF_GLOW: Light = { color: '#c9d3f2', radius: 3, strength: 0.6 };

/** A lantern's or candle's steady warm light. */
export const LAMP_LIGHT: Light = { color: '#ffd27a', radius: 2.5, flicker: true };
/** A shrine's or altar's soft gold, steady. */
const HOLY_LIGHT: Light = { color: '#ffe9b0', radius: 3 };
/** The warm light from a building's windows after dark. */
export const WINDOW_LIGHT: Light = { color: '#ffc477', radius: 2.5 };

/**
 * The light a set piece or piece of furniture gives off, from its art id:
 * fires, lanterns and shrines glow; everything else is lit, not lighting.
 */
export function glowOf(asset: string): Light | undefined {
  if (/moth|firebolt|item-|scroll-/.test(asset)) return undefined;
  if (/brazier|hearth|campfire|bonfire|torch|forge|fire-?pit|fireplace/.test(asset)) return FLAME_LIGHT;
  if (/lantern|lamp|candle|watchpost|mining-rig/.test(asset)) return LAMP_LIGHT;
  if (/shrine|altar/.test(asset)) return HOLY_LIGHT;
  return undefined;
}

/** How far above where a piece stands its glow sits, in game pixels, before the Art Studio moves it. */
export const GLOW_LIFT = TILE_PIXELS * 0.6;

/**
 * The light a set piece gives off as the game shows it: its kind's
 * (glowOf), changed by what the Art Studio chose for its picture (asset-fit.ts
 * FitLight), and how far from the usual place the glow sits, in game pixels.
 * A piece chosen to glow that gives no light of its own gets a lantern's.
 */
export function glowFor(asset: string): { light: Light; at: [number, number] } | undefined {
  return glowWith(glowOf(asset), fitOf(asset)?.light);
}

/** A kind's light (or none) changed by a picture's own (glowFor); the Studio shows a draft's the same way. */
export function glowWith(kind: Light | undefined, own: FitLight | undefined): { light: Light; at: [number, number] } | undefined {
  if (!own) return kind ? { light: kind, at: [0, 0] } : undefined;
  if (own.strength === 0) return undefined;
  const hasPointChoice = Boolean(own.at || own.color || own.strength !== undefined || own.radius !== undefined || own.flicker !== undefined);
  if (!kind && !hasPointChoice) return undefined;
  const light: Light = {
    ...(kind ?? LAMP_LIGHT),
    ...(own.color ? { color: own.color } : {}),
    ...(own.radius !== undefined ? { radius: own.radius } : {}),
    ...(own.strength !== undefined && own.strength !== 1 ? { strength: own.strength } : {}),
  };
  if (own.flicker === true) light.flicker = true;
  if (own.flicker === false) delete light.flicker;
  return { light, at: own.at ?? [0, 0] };
}

/**
 * The light a lamp adds to a surface facing `normal`, `dx` and `dy` from it
 * towards the lamp (y up the screen) in the same units as `radius`: it fades
 * to nothing at its reach and lights the side facing it, as the game's
 * shader does.
 */
export function lampOn(normal: [number, number, number], dx: number, dy: number, radius: number, color: [number, number, number], intensity: number): [number, number, number] {
  const len = Math.hypot(dx, dy, 0.1 * radius) || 1;
  const facing = Math.max(0, (normal[0] * dx + normal[1] * dy + normal[2] * 0.1 * radius) / len);
  const reach = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius));
  return color.map((c) => c * facing * reach * intensity) as [number, number, number];
}

/** The hours God's View previews a picture's light at. */
export const PREVIEW_HOURS: { label: string; hour: number }[] = [
  { label: 'Dawn', hour: 6 },
  { label: 'Midday', hour: 12.5 },
  { label: 'Dusk', hour: 19 },
  { label: 'Night', hour: 23 },
];
