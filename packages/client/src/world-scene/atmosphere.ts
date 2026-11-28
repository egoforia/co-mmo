// Grounded world-space atmosphere for Style Bible v4 ("Twilight Mythic"):
// 1. Soft isometric contact shadows anchoring trees, rocks, landmarks and furniture.
// 2. Per-biome drifting ambient particles (Wishstuff motes, fireflies, spores, embers).
// 3. Active weather & creeping low ground mist (rain streaks + stone puddle ripples,
//    indigo fog banks, wind-driven snow and desert dust) — with zero screen vignette.

import type Phaser from 'phaser';
import type { BiomeId, Weather } from '@co-mmo/shared';
import { GROUND_DEPTH, LABEL_DEPTH } from './depth.ts';

/** Phaser.BlendModes values, kept without importing `phaser` at runtime so pure math tests run in Node. */
const BLEND_NORMAL = 0;
const BLEND_ADD = 1;

const CONTACT_SHADOW_KEY = '__contact-shadow';
const MOTE_KEY = '__atmo-mote';
const STREAK_KEY = '__atmo-streak';
const RIPPLE_KEY = '__atmo-ripple';
const MIST_KEY = '__atmo-mist';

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

/** Ensures the shared soft 2:1 isometric contact-shadow texture exists on `scene`. */
export function ensureContactShadowTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(CONTACT_SHADOW_KEY)) return CONTACT_SHADOW_KEY;
  const [w, h] = [96, 48];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [w, h];
  const ctx = canvas.getContext('2d')!;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, 0.5);
  const r = w / 2;
  const grad = ctx.createRadialGradient(0, 0, r * 0.08, 0, 0, r);
  grad.addColorStop(0, 'rgba(10, 12, 22, 0.46)');
  grad.addColorStop(0.55, 'rgba(10, 12, 22, 0.22)');
  grad.addColorStop(1, 'rgba(10, 12, 22, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  scene.textures.addCanvas(CONTACT_SHADOW_KEY, canvas);
  return CONTACT_SHADOW_KEY;
}

/** Places an unlit soft isometric contact shadow at `(x, y)` spanning `widthPx` by `widthPx / 2`. */
export function addContactShadow(
  scene: Phaser.Scene,
  x: number,
  y: number,
  widthPx: number,
  depth: number,
  alpha = 1,
): Phaser.GameObjects.Image {
  const key = ensureContactShadowTexture(scene);
  const img = scene.add.image(x, y, key).setOrigin(0.5, 0.5);
  img.setData('unlit', true);
  img.setDisplaySize(widthPx, widthPx * 0.5);
  img.setDepth(depth).setAlpha(alpha);
  return img;
}

function ensureAtmosphereTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists(MOTE_KEY)) {
    const c = document.createElement('canvas');
    c.width = c.height = 24;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(12, 12, 1.5, 12, 12, 12);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.32, 'rgba(255, 255, 255, 0.72)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 24, 24);
    scene.textures.addCanvas(MOTE_KEY, c);
  }
  if (!scene.textures.exists(STREAK_KEY)) {
    const c = document.createElement('canvas');
    [c.width, c.height] = [6, 44];
    const g = c.getContext('2d')!;
    const grad = g.createLinearGradient(3, 0, 3, 44);
    grad.addColorStop(0, 'rgba(210, 226, 250, 0)');
    grad.addColorStop(0.55, 'rgba(210, 226, 250, 0.78)');
    grad.addColorStop(1, 'rgba(225, 238, 255, 0.05)');
    g.fillStyle = grad;
    g.fillRect(1, 0, 4, 44);
    scene.textures.addCanvas(STREAK_KEY, c);
  }
  if (!scene.textures.exists(RIPPLE_KEY)) {
    const c = document.createElement('canvas');
    [c.width, c.height] = [48, 24];
    const g = c.getContext('2d')!;
    g.save();
    g.translate(24, 12);
    g.scale(1, 0.5);
    g.strokeStyle = 'rgba(198, 218, 248, 0.65)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, 19, 0, Math.PI * 2);
    g.stroke();
    g.restore();
    scene.textures.addCanvas(RIPPLE_KEY, c);
  }
  if (!scene.textures.exists(MIST_KEY)) {
    const c = document.createElement('canvas');
    [c.width, c.height] = [192, 96];
    const g = c.getContext('2d')!;
    g.save();
    g.translate(96, 48);
    g.scale(1, 0.5);
    const grad = g.createRadialGradient(0, 0, 10, 0, 0, 94);
    grad.addColorStop(0, 'rgba(215, 225, 248, 0.65)');
    grad.addColorStop(0.55, 'rgba(195, 208, 238, 0.3)');
    grad.addColorStop(1, 'rgba(180, 195, 230, 0)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(0, 0, 94, 0, Math.PI * 2);
    g.fill();
    g.restore();
    scene.textures.addCanvas(MIST_KEY, c);
  }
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

  constructor(private readonly scene: Phaser.Scene) {
    ensureAtmosphereTextures(scene);
    this.motes = this.makePool(MAX_MOTES, MOTE_KEY, LABEL_DEPTH - 44);
    this.precip = this.makePool(MAX_PRECIP, STREAK_KEY, LABEL_DEPTH - 40);
    this.ripples = this.makePool(MAX_RIPPLES, RIPPLE_KEY, GROUND_DEPTH + 24);
    this.mists = this.makePool(MAX_MIST, MIST_KEY, LABEL_DEPTH - 56);
  }

  private makePool(count: number, key: string, depth: number): SeededSprite[] {
    const out: SeededSprite[] = [];
    for (let i = 0; i < count; i++) {
      const img = this.scene.add.image(0, 0, key).setVisible(false).setDepth(depth);
      img.setData('unlit', true);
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

    const pSpec = biomeParticleSpec(biome);
    const activeMotes = floor < 0 ? Math.max(8, Math.round(pSpec.count * 0.4)) : pSpec.count;
    const nightBoost = 1 + darkness * 0.28;
    for (let i = 0; i < this.motes.length; i++) {
      const m = this.motes[i]!;
      if (i >= activeMotes) {
        if (m.img.visible) m.img.setVisible(false);
        continue;
      }
      const swayX = Math.sin(t * 0.9 * m.speed + m.phase) * 26;
      const swayY = Math.cos(t * 0.7 * m.speed + m.phase * 1.3) * 14;
      const wx = wrapSpan(m.seedX * spanX + t * pSpec.driftX * m.speed + swayX, minX, spanX);
      const wy = wrapSpan(m.seedY * spanY + t * pSpec.driftY * m.speed + swayY, minY, spanY);
      const pulse = 0.5 + 0.5 * Math.sin(t * pSpec.pulseSpeed * m.speed + m.phase);
      const alpha = Math.min(1, (pSpec.alpha[0] + (pSpec.alpha[1] - pSpec.alpha[0]) * pulse) * nightBoost);
      const scale = pSpec.scale[0] + (pSpec.scale[1] - pSpec.scale[0]) * (0.4 + 0.6 * pulse);
      const color = pSpec.colors[i % pSpec.colors.length]!;
      m.img
        .setVisible(true)
        .setPosition(wx, wy)
        .setScale(scale)
        .setTint(color)
        .setAlpha(alpha)
        .setBlendMode(pSpec.additive ? BLEND_ADD : BLEND_NORMAL);
    }

    const wSpec = weatherLayerSpec(weather, darkness, floor);

    // Rain streaks, falling snow, or wind-driven desert dust share `precip`.
    const mode = wSpec.rainCount > 0 ? 'rain' : wSpec.snowCount > 0 ? 'snow' : wSpec.dustCount > 0 ? 'dust' : 'none';
    const activePrecip = mode === 'rain' ? wSpec.rainCount : mode === 'snow' ? wSpec.snowCount : mode === 'dust' ? wSpec.dustCount : 0;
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
          .setScale(0.75, storm ? 1.25 : 0.95)
          .setTint(0x9fb8de)
          .setAlpha(storm ? 0.44 : 0.32)
          .setBlendMode(BLEND_NORMAL);
      } else if (mode === 'snow') {
        const sway = Math.sin(t * 1.4 + p.phase) * 28;
        const wx = wrapSpan(p.seedX * spanX + t * 38 * p.speed + sway, minX, spanX);
        const wy = wrapSpan(p.seedY * spanY + t * 92 * p.speed, minY, spanY);
        if (p.img.texture.key !== MOTE_KEY) p.img.setTexture(MOTE_KEY);
        p.img
          .setVisible(true)
          .setPosition(wx, wy)
          .setRotation(0)
          .setScale(0.28 + (i % 3) * 0.1)
          .setTint(0xdce8fa)
          .setAlpha(0.62)
          .setBlendMode(BLEND_NORMAL);
      } else {
        const wx = wrapSpan(p.seedX * spanX + t * 260 * p.speed, minX, spanX);
        const wy = wrapSpan(p.seedY * spanY + t * 44 * p.speed + Math.sin(t * 2 + p.phase) * 16, minY, spanY);
        if (p.img.texture.key !== STREAK_KEY) p.img.setTexture(STREAK_KEY);
        p.img
          .setVisible(true)
          .setPosition(wx, wy)
          .setRotation(-1.38)
          .setScale(0.9, 1.15)
          .setTint(i % 5 === 0 ? 0x4de8d2 : 0xd4a062)
          .setAlpha(i % 5 === 0 ? 0.34 : 0.28)
          .setBlendMode(BLEND_NORMAL);
      }
    }

    // Isometric rain puddle ripples on outdoor stone & ground (floor 0).
    const activeRipples = floor === 0 ? wSpec.rippleCount : 0;
    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i]!;
      if (i >= activeRipples) {
        if (r.img.visible) r.img.setVisible(false);
        continue;
      }
      const cycle = (t * 1.15 * r.speed + r.phase) % 1;
      const wx = wrapSpan(r.seedX * spanX, minX, spanX);
      const wy = wrapSpan(r.seedY * spanY, minY, spanY);
      r.img
        .setVisible(true)
        .setPosition(wx, wy)
        .setScale(0.3 + cycle * 0.85)
        .setTint(0xa8c2e8)
        .setAlpha((1 - cycle) * 0.42);
    }

    // Low creeping indigo/ochre ground mist banks.
    for (let i = 0; i < this.mists.length; i++) {
      const m = this.mists[i]!;
      if (i >= wSpec.mistCount) {
        if (m.img.visible) m.img.setVisible(false);
        continue;
      }
      const drift = weather === 'sandstorm' ? 42 : 14;
      const wx = wrapSpan(m.seedX * spanX + t * drift * m.speed, minX, spanX);
      const wy = wrapSpan(m.seedY * spanY + Math.sin(t * 0.35 + m.phase) * 18, minY, spanY);
      const breath = 0.78 + 0.22 * Math.sin(t * 0.55 + m.phase);
      m.img
        .setVisible(true)
        .setPosition(wx, wy)
        .setScale(1.8 + (i % 3) * 0.55)
        .setTint(wSpec.mistTint)
        .setAlpha(wSpec.mistAlpha * breath);
    }
  }

  destroy(): void {
    for (const pool of [this.motes, this.precip, this.ripples, this.mists]) {
      for (const s of pool) s.img.destroy();
      pool.length = 0;
    }
  }
}
