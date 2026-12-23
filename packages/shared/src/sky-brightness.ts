// How bright the world is, as the Owner sets it in God's View's Sky tab: a
// share of the game's own light by day, by night and indoors, and of the
// faint glow around a player's own character after dark. 1 is the game's own
// light (lighting.ts, sky.ts); the screen scales the sky's all-round light
// and the sun or moon by it, so colours keep their hue.

/** The Owner's brightness, each a share of the game's own: 1 leaves it as it is. */
export interface SkyBrightness {
  /** Outdoors by day. */
  day: number;
  /** Outdoors at night. */
  night: number;
  /** Inside buildings, at any hour. */
  indoor: number;
  /** The glow around your own character after dark; 0 puts it out. */
  glow: number;
}

/** The game's own light. */
export const DEFAULT_BRIGHTNESS: SkyBrightness = { day: 1, night: 1, indoor: 1, glow: 1 };

/** How far each brightness may go, so a typo cannot black out or wash out every screen. */
export const BRIGHTNESS_LIMITS: Record<keyof SkyBrightness, { min: number; max: number }> = {
  // Above 1 the light is stronger than the paint, which is how a dark painted land gets brighter still.
  day: { min: 0.5, max: 2 },
  night: { min: 0.25, max: 4 },
  indoor: { min: 0.25, max: 2 },
  glow: { min: 0, max: 3 },
};

/** A brightness with every share within its limits; missing or odd values are the game's own. */
export function cleanBrightness(raw: unknown): SkyBrightness {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof SkyBrightness, unknown>>;
  const out = { ...DEFAULT_BRIGHTNESS };
  for (const k of Object.keys(BRIGHTNESS_LIMITS) as (keyof SkyBrightness)[]) {
    const n = Number(r[k]);
    if (r[k] !== undefined && r[k] !== null && Number.isFinite(n)) out[k] = Math.min(BRIGHTNESS_LIMITS[k].max, Math.max(BRIGHTNESS_LIMITS[k].min, n));
  }
  return out;
}

/** True when `b` is the game's own light, so nothing needs saving. */
export function isDefaultBrightness(b: SkyBrightness): boolean {
  return (Object.keys(DEFAULT_BRIGHTNESS) as (keyof SkyBrightness)[]).every((k) => Math.abs(b[k] - DEFAULT_BRIGHTNESS[k]) < 1e-6);
}

/** How much to scale the light by: indoors its own share, outdoors day's eased into night's as it darkens (0 day to 1 night). */
export function brightnessAt(b: SkyBrightness | undefined, dark: number, indoors: boolean): number {
  const x = b ?? DEFAULT_BRIGHTNESS;
  if (indoors) return x.indoor;
  const d = Math.min(1, Math.max(0, dark));
  return x.day + (x.night - x.day) * d;
}
