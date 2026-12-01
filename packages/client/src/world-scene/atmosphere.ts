// Grounded world-space atmosphere for Style Bible v4 ("Twilight Mythic"):
// 1. Soft isometric contact shadows anchoring trees, rocks, landmarks and furniture.
// 2. Per-biome drifting ambient particles (Wishstuff motes, fireflies, spores, embers).
// 3. Active weather & creeping low ground mist (rain streaks + stone puddle ripples,
//    indigo fog banks, wind-driven snow and desert dust) — with zero screen vignette.
// Every picture is painted (server/src/assets/atmosphere-art.ts) and tinted here;
// none is drawn in code, and a layer whose picture is missing is simply not drawn.

import type Phaser from 'phaser';
import type { BiomeId, Weather } from '@co-mmo/shared';
import { GROUND_DEPTH, LABEL_DEPTH } from './depth.ts';

/** Phaser.BlendModes values, kept without importing `phaser` at runtime so pure math tests run in Node. */
const BLEND_NORMAL = 0;
const BLEND_ADD = 1;

const CONTACT_SHADOW_KEY = 'atmo-contact-shadow';
const MOTE_KEY = 'atmo-mote';
const SNOW_KEY = 'atmo-snowflake';
const STREAK_KEY = 'atmo-rain-streak';
const DUST_KEY = 'atmo-dust-wisp';
const RIPPLE_KEY = 'atmo-ripple';
const MIST_KEY = 'atmo-mist';

/**
 * Each picture's size on screen at scale 1, in world pixels, whatever size it
 * is painted at, and how opaque its most solid part is drawn.
 */
const SHOWN = {
  mote: { width: 24, height: 24 },
  streak: { width: 6, height: 44, alpha: 0.78 },
  dust: { width: 36, height: 18 },
  ripple: { width: 48, height: 24, alpha: 0.65 },
  mist: { width: 192, height: 96, alpha: 0.65 },
  shadow: { alpha: 0.46, tint: 0x0a0c16 },
} as const;

/** The screen the particle counts are set for: on a bigger screen more are drawn (up to each pool), on a smaller one fewer. */
export const COUNT_SCREEN = 1280 * 800;

/** How many of a layer to draw: its count for a 1280 x 800 screen, scaled by screen area and halved when motion is reduced. */
export function layerCount(count: number, screenArea: number, pool: number, reducedMotion: boolean): number {
  const n = Math.round(count * (screenArea / COUNT_SCREEN) * (reducedMotion ? 0.5 : 1));
  return Math.max(0, Math.min(pool, n));
}

/**
 * How much brighter a lit layer's colour is set than its look unlit: the lit
 * pipeline multiplies it by the light reaching it, which is below 1 away from
 * lamps, so this keeps rain and mist about as bright as before and lets
 * lamplight lift them above it.
 */
export const LIT_GAIN = 1.8;

/** A lit layer's colour: `tint` brightened by LIT_GAIN, each channel at most full. */
export function litTint(tint: number): number {
  const ch = (shift: number) => Math.min(255, Math.round(((tint >> shift) & 0xff) * LIT_GAIN));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** True when the player's system asks for less motion. */
function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface BiomeParticleSpec {
  colors: number[];
  count: number;
  /** World pixels per second. */
  driftX: number;
  driftY: number;
  pulseSpeed: number;
  scale: [number, number];
  alpha: [number, number];
  additive: boolean;
}

export interface WeatherLayerSpec {
  rainCount: number;
  rippleCount: number;
  snowCount: number;
  dustCount: number;
  mistCount: number;
  mistTint: number;
  mistAlpha: number;
}

const BIOME_PARTICLES: Record<BiomeId, BiomeParticleSpec> = {
  sanctum: {
    colors: [0x64f0df, 0xf5c85b, 0xe88d96],
    count: 28,
    driftX: 6,
    driftY: -14,
    pulseSpeed: 1.8,
    scale: [0.28, 0.62],
    alpha: [0.3, 0.78],
    additive: true,
  },
  'verdant-meadows': {
    colors: [0xd9cfa8, 0x9ec4d6, 0xe8d07a],
    count: 20,
    driftX: 12,
    driftY: -6,
    pulseSpeed: 1.3,
    scale: [0.24, 0.5],
    alpha: [0.22, 0.55],
    additive: false,
  },
  'whispering-woods': {
    colors: [0xf5c84c, 0xb8f06e, 0x64e8d2],
    count: 26,
    driftX: 5,
    driftY: -8,
    pulseSpeed: 2.2,
    scale: [0.26, 0.58],
    alpha: [0.28, 0.82],
    additive: true,
  },
  'mushroom-hollow': {
    colors: [0x5cf2e8, 0xe066b5, 0xa982f0],
    count: 30,
    driftX: 4,
    driftY: -11,
    pulseSpeed: 1.7,
    scale: [0.28, 0.64],
    alpha: [0.3, 0.8],
    additive: true,
  },
  'sunlit-shore': {
    colors: [0x5ef2e4, 0x8ce8ff, 0xf0d8a8],
    count: 22,
    driftX: -10,
    driftY: -7,
    pulseSpeed: 1.9,
    scale: [0.24, 0.54],
    alpha: [0.25, 0.72],
    additive: true,
  },
  frostpeak: {
    colors: [0xd8e8fa, 0x6ef0d6, 0xb6c8f0],
    count: 26,
    driftX: 18,
    driftY: 16,
    pulseSpeed: 1.6,
    scale: [0.24, 0.52],
    alpha: [0.26, 0.68],
    additive: true,
  },
  'ember-wastes': {
    colors: [0xff8c3b, 0xffd15c, 0x6b5660],
    count: 30,
    driftX: 14,
    driftY: -24,
    pulseSpeed: 2.5,
    scale: [0.25, 0.58],
    alpha: [0.32, 0.85],
    additive: true,
  },
  'mirage-desert': {
    colors: [0xd9a45b, 0x4de8d2, 0xf0c987],
    count: 24,
    driftX: 22,
    driftY: -5,
    pulseSpeed: 1.6,
    scale: [0.22, 0.52],
    alpha: [0.24, 0.68],
    additive: true,
  },
  'murkmire-swamp': {
    colors: [0x9ce06c, 0x64e0c8, 0xc8e890],
    count: 24,
    driftX: 3,
    driftY: -9,
    pulseSpeed: 1.4,
    scale: [0.3, 0.65],
    alpha: [0.26, 0.72],
    additive: true,
  },
  'sky-ruins': {
    colors: [0xe8c468, 0xc8d4fa, 0x7ef0e4],
    count: 24,
    driftX: 10,
    driftY: -10,
    pulseSpeed: 1.5,
    scale: [0.26, 0.58],
    alpha: [0.26, 0.72],
    additive: true,
  },
};

/** Ambient particle profile for a biome, falling back to the Sanctum's Wishstuff motes. */
export function biomeParticleSpec(biome: string): BiomeParticleSpec {
  return BIOME_PARTICLES[biome as BiomeId] ?? BIOME_PARTICLES.sanctum;
}

/**
 * Active weather and low creeping ground-mist counts for `weather`, `darkness`
 * (0 day gloaming to 1 midnight) and `floor` (< 0 suppresses outdoor weather).
 */
export function weatherLayerSpec(weather: Weather, darkness: number, floor = 0): WeatherLayerSpec {
  if (floor < 0) {
    return { rainCount: 0, rippleCount: 0, snowCount: 0, dustCount: 0, mistCount: 4, mistTint: 0x1e2438, mistAlpha: 0.12 };
  }
  const nightMist = darkness > 0.3 ? Math.round(darkness * 6) : 0;
  const nightAlpha = 0.06 + darkness * 0.1;
  switch (weather) {
    case 'rain':
      return { rainCount: 44, rippleCount: 14, snowCount: 0, dustCount: 0, mistCount: Math.max(5, nightMist), mistTint: 0x2d3a56, mistAlpha: 0.14 };
    case 'storm':
      return { rainCount: 68, rippleCount: 20, snowCount: 0, dustCount: 0, mistCount: 8, mistTint: 0x232d45, mistAlpha: 0.2 };
    case 'fog':
      return { rainCount: 0, rippleCount: 0, snowCount: 0, dustCount: 0, mistCount: 14, mistTint: 0x354263, mistAlpha: 0.26 };
    case 'snow':
      return { rainCount: 0, rippleCount: 0, snowCount: 46, dustCount: 0, mistCount: Math.max(5, nightMist), mistTint: 0x4e5f80, mistAlpha: 0.13 };
    case 'sandstorm':
      return { rainCount: 0, rippleCount: 0, snowCount: 0, dustCount: 44, mistCount: 10, mistTint: 0x8a643e, mistAlpha: 0.22 };
    case 'cloudy':
      return { rainCount: 0, rippleCount: 0, snowCount: 0, dustCount: 0, mistCount: Math.max(3, nightMist), mistTint: 0x28324c, mistAlpha: Math.max(0.08, nightAlpha) };
    case 'clear':
    default:
      return { rainCount: 0, rippleCount: 0, snowCount: 0, dustCount: 0, mistCount: nightMist, mistTint: 0x222b45, mistAlpha: nightAlpha };
  }
}

/** Wraps `v` into `[min, min + span)` so world-space particles recycle seamlessly around the camera. */
export function wrapSpan(v: number, min: number, span: number): number {
  if (span <= 0) return min;
  const rel = (v - min) % span;
  return min + (rel < 0 ? rel + span : rel);
}

/**
 * Places an unlit soft isometric contact shadow (the painted pad) at `(x, y)`,
 * spanning `widthPx` by `widthPx / 2`, or nothing while the pad is not painted.
 */
export function addContactShadow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  widthPx: number,
  depth: number,
  alpha = 1,
): Phaser.GameObjects.Image | undefined {
  if (!scene.textures.exists(CONTACT_SHADOW_KEY)) return undefined;
  const img = scene.add.image(x, y, CONTACT_SHADOW_KEY).setOrigin(0.5, 0.5);
  img.setData('unlit', true).setData('keepLook', true);
  img.setDisplaySize(widthPx, widthPx * 0.5);
  // The pad is painted white, like every atmosphere picture; a shadow is it tinted near black.
  img.setTint(SHOWN.shadow.tint);
  img.setDepth(depth).setAlpha(alpha * SHOWN.shadow.alpha);
  return img;
}

interface SeededSprite {
  img: Phaser.GameObjects.Image;
  seedX: number;
  seedY: number;
  phase: number;
  speed: number;
}

const MAX_MOTES = 32;
const MAX_PRECIP = 72;
const MAX_RIPPLES = 22;
const MAX_MIST = 14;

/** Pooled world-space biome motes, active precipitation, puddle ripples, and creeping ground mist. */
export class WorldAtmosphere {
  private readonly motes: SeededSprite[] = [];
  private readonly precip: SeededSprite[] = [];
  private readonly ripples: SeededSprite[] = [];
  private readonly mists: SeededSprite[] = [];
  private elapsed = 0;
  private readonly reducedMotion = prefersReducedMotion();

  constructor(private readonly scene: Phaser.Scene) {
    // A pool whose picture is not painted stays empty: that layer is not drawn.
    const has = (key: string) => scene.textures.exists(key);
    const precipKey = [STREAK_KEY, SNOW_KEY, DUST_KEY].find(has);
    if (has(MOTE_KEY)) this.motes = this.makePool(MAX_MOTES, MOTE_KEY, LABEL_DEPTH - 44);
    // Rain, snow, dust, ripples and mist are lit like the world, so they catch the lamplight
    // and the sky's colour (a lantern glows through fog); the motes are lights of their own.
    if (precipKey) this.precip = this.makePool(MAX_PRECIP, precipKey, LABEL_DEPTH - 40, true);
    if (has(RIPPLE_KEY)) this.ripples = this.makePool(MAX_RIPPLES, RIPPLE_KEY, GROUND_DEPTH + 24, true);
    if (has(MIST_KEY)) this.mists = this.makePool(MAX_MIST, MIST_KEY, LABEL_DEPTH - 56, true);
  }

  private makePool(count: number, key: string, depth: number, lit = false): SeededSprite[] {
    const out: SeededSprite[] = [];
    for (let i = 0; i < count; i++) {
      const img = this.scene.add.image(0, 0, key).setVisible(false).setDepth(depth);
      if (!lit) img.setData('unlit', true);
      // Halton-like low-discrepancy seeds keep particles evenly spread with zero clumping.
      const seedX = ((i * 0.61803398875) % 1 + 1) % 1;
      const seedY = ((i * 0.75487766625 + 0.19) % 1 + 1) % 1;
      const phase = ((i * 2.39996323) % (Math.PI * 2));
      const speed = 0.78 + ((i * 0.37) % 0.48);
      out.push({ img, seedX, seedY, phase, speed });
    }
    return out;
  }

  update(deltaMs: number, biome: string, weather: Weather, darkness: number, floor: number): void {
    this.elapsed += Math.min(deltaMs, 100) / 1000;
    const t = this.elapsed;
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const pad = 160;
    const minX = (view.x || cam.scrollX) - pad;
    const minY = (view.y || cam.scrollY) - pad;
    const spanX = (view.width || cam.width / cam.zoom) + pad * 2;
    const spanY = (view.height || cam.height / cam.zoom) + pad * 2;
    // Counts follow the screen: as dense on a phone as on a desktop, not crowded; fewer with reduced motion.
    const screen = cam.width * cam.height;
    const calm = this.reducedMotion;
    const motion = calm ? 0 : 1;

    const pSpec = biomeParticleSpec(biome);
    const activeMotes = layerCount(floor < 0 ? Math.max(8, Math.round(pSpec.count * 0.4)) : pSpec.count, screen, this.motes.length, calm);
    const nightBoost = 1 + darkness * 0.28;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i]!;
      if (i >= activeMotes) {
        if (m.img.visible) m.img.setVisible(false);
        continue;
      }
      const swayX = Math.sin(t * 0.9 * m.speed + m.phase) * 26 * motion;
      const swayY = Math.cos(t * 0.7 * m.speed + m.phase * 1.3) * 14 * motion;
      const wx = wrapSpan(m.seedX * spanX + t * pSpec.driftX * m.speed + swayX, minX, spanX);
      const wy = wrapSpan(m.seedY * spanY + t * pSpec.driftY * m.speed + swayY, minY, spanY);
      const pulse = calm ? 0.5 : 0.5 + 0.5 * Math.sin(t * pSpec.pulseSpeed * m.speed + m.phase);
      const alpha = Math.min(1, (pSpec.alpha[0] + (pSpec.alpha[1] - pSpec.alpha[0]) * pulse) * nightBoost);
      const scale = pSpec.scale[0] + (pSpec.scale[1] - pSpec.scale[0]) * (0.4 + 0.6 * pulse);
      const color = pSpec.colors[i % pSpec.colors.length]!;
      m.img
        .setVisible(true)
        .setPosition(wx, wy)
        .setDisplaySize(SHOWN.mote.width * scale, SHOWN.mote.height * scale)
        .setTint(color)
        .setAlpha(alpha)
        .setBlendMode(pSpec.additive ? BLEND_ADD : BLEND_NORMAL);
    }

    const wSpec = weatherLayerSpec(weather, darkness, floor);
    const has = (key: string) => this.scene.textures.exists(key);

    // Rain streaks, falling snow, or wind-driven desert dust share `precip`, each with its own picture.
    const mode = wSpec.rainCount > 0 && has(STREAK_KEY) ? 'rain' : wSpec.snowCount > 0 && has(SNOW_KEY) ? 'snow' : wSpec.dustCount > 0 && has(DUST_KEY) ? 'dust' : 'none';
    const count = mode === 'rain' ? wSpec.rainCount : mode === 'snow' ? wSpec.snowCount : mode === 'dust' ? wSpec.dustCount : 0;
    const activePrecip = layerCount(count, screen, this.precip.length, calm);
    for (let i = 0; i < this.precip.length; i++) {
      const p = this.precip[i]!;
      if (i >= activePrecip) {
        if (p.img.visible) p.img.setVisible(false);
        continue;
      }
      if (mode === 'rain') {
        const storm = weather === 'storm';
        const vx = storm ? -190 : -110;
        const vy = storm ? 640 : 480;
        const wx = wrapSpan(p.seedX * spanX + t * vx * p.speed, minX, spanX);
        const wy = wrapSpan(p.seedY * spanY + t * vy * p.speed, minY, spanY);
        if (p.img.texture.key !== STREAK_KEY) p.img.setTexture(STREAK_KEY);
        p.img
          .setVisible(true)
          .setPosition(wx, wy)
          .setRotation(0.22 + (storm ? 0.08 : 0))
          .setDisplaySize(SHOWN.streak.width * 0.75, SHOWN.streak.height * (storm ? 1.25 : 0.95))
          .setTint(litTint(0x9fb8de))
          .setAlpha((storm ? 0.44 : 0.32) * SHOWN.streak.alpha)
          .setBlendMode(BLEND_NORMAL);
      } else if (mode === 'snow') {
        const sway = Math.sin(t * 1.4 + p.phase) * 28 * motion;
        const wx = wrapSpan(p.seedX * spanX + t * 38 * p.speed + sway, minX, spanX);
        const wy = wrapSpan(p.seedY * spanY + t * 92 * p.speed, minY, spanY);
        if (p.img.texture.key !== SNOW_KEY) p.img.setTexture(SNOW_KEY);
        const size = SHOWN.mote.width * (0.28 + (i % 3) * 0.1);
        p.img
          .setVisible(true)
          .setPosition(wx, wy)
          // Upright, not spinning: the lit pipeline turns its light with each picture, so a turning flake is a draw call of its own.
          .setRotation(0)
          .setDisplaySize(size, size)
          .setTint(litTint(0xdce8fa))
          .setAlpha(0.62)
          .setBlendMode(BLEND_NORMAL);
      } else {
        const wx = wrapSpan(p.seedX * spanX + t * 260 * p.speed, minX, spanX);
        const wy = wrapSpan(p.seedY * spanY + t * 44 * p.speed + Math.sin(t * 2 + p.phase) * 16 * motion, minY, spanY);
        if (p.img.texture.key !== DUST_KEY) p.img.setTexture(DUST_KEY);
        p.img
          .setVisible(true)
          .setPosition(wx, wy)
          .setRotation(0)
          .setDisplaySize(SHOWN.dust.width * (0.7 + (i % 3) * 0.2), SHOWN.dust.height * (0.7 + (i % 3) * 0.2))
          .setTint(litTint(i % 5 === 0 ? 0x4de8d2 : 0xd4a062))
          .setAlpha(i % 5 === 0 ? 0.34 : 0.28)
          .setBlendMode(BLEND_NORMAL);
      }
    }

    // Isometric rain puddle ripples on outdoor stone & ground (floor 0).
    const activeRipples = floor === 0 ? layerCount(wSpec.rippleCount, screen, this.ripples.length, calm) : 0;
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i]!;
      if (i >= activeRipples) {
        if (r.img.visible) r.img.setVisible(false);
        continue;
      }
      const cycle = (t * 1.15 * r.speed + r.phase) % 1;
      const wx = wrapSpan(r.seedX * spanX, minX, spanX);
      const wy = wrapSpan(r.seedY * spanY, minY, spanY);
      const grow = 0.3 + cycle * 0.85;
      r.img
        .setVisible(true)
        .setPosition(wx, wy)
        .setDisplaySize(SHOWN.ripple.width * grow, SHOWN.ripple.height * grow)
        .setTint(litTint(0xa8c2e8))
        .setAlpha((1 - cycle) * 0.42 * SHOWN.ripple.alpha);
    }

    // Low creeping indigo/ochre ground mist banks: few and large, so their count follows the screen too.
    const activeMist = layerCount(wSpec.mistCount, screen, this.mists.length, false);
    for (let i = 0; i < this.mists.length; i++) {
      const m = this.mists[i]!;
      if (i >= activeMist) {
        if (m.img.visible) m.img.setVisible(false);
        continue;
      }
      const drift = weather === 'sandstorm' ? 42 : 14;
      const wx = wrapSpan(m.seedX * spanX + t * drift * m.speed * motion, minX, spanX);
      const wy = wrapSpan(m.seedY * spanY + Math.sin(t * 0.35 + m.phase) * 18 * motion, minY, spanY);
      const breath = calm ? 0.89 : 0.78 + 0.22 * Math.sin(t * 0.55 + m.phase);
      const grow = 1.8 + (i % 3) * 0.55;
      m.img
        .setVisible(true)
        .setPosition(wx, wy)
        .setDisplaySize(SHOWN.mist.width * grow, SHOWN.mist.height * grow)
        .setTint(litTint(wSpec.mistTint))
        .setAlpha(wSpec.mistAlpha * breath * SHOWN.mist.alpha);
    }
  }

  destroy(): void {
    for (const pool of [this.motes, this.precip, this.ripples, this.mists]) {
      for (const s of pool) s.img.destroy();
      pool.length = 0;
    }
  }
}
