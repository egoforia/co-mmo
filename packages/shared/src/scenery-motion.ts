// Scenery that moves (the Owner's ask, 2026-12-14, way A): a flame that
// flickers, a tree that sways, a fountain's water that runs, a crystal that
// pulses, leaves or bubbles that drift off. The game moves the PAINTED pixels
// of a part of the picture (its box) and draws nothing new, as moving water
// does (docs/ground-and-water.md). A picture's motions are worked out from
// the Owner's words by a chat model in the Studio's Animate workspace,
// changed there by hand, and kept beside the picture. Both the game and the
// Studio's preview read a part's pose from motionPose, so they agree.

/** The ways a part can move. */
export const MOTION_KINDS = ['flicker', 'sway', 'flow', 'pulse', 'drift'] as const;
export type MotionKind = (typeof MOTION_KINDS)[number];

/** Each way in the Owner's words, also what the planning model is told. */
export const MOTION_WORDS: Record<MotionKind, string> = {
  flicker: 'flickers like a flame: stretches and shrinks a little from its base, unevenly',
  sway: 'sways from its base like a branch or a hanging thing in the wind',
  flow: 'runs downward like falling or pouring water',
  pulse: 'glows brighter and dimmer and swells a little, like a crystal or ember',
  drift: 'bits of it come loose and drift off, fading: falling leaves, rising bubbles or sparks',
};

/** One moving part of a picture. */
export interface SceneryMotion {
  kind: MotionKind;
  /** The part, as fractions of the picture (left, top, right, bottom, 0 to 1). */
  box: [number, number, number, number];
  /** How much it moves, 0.1 (barely) to 1 (a lot). */
  strength: number;
  /** Seconds one beat takes, 0.3 to 12. */
  seconds: number;
  /** Drift only: the bits rise (bubbles, sparks) rather than fall (leaves). */
  up?: boolean;
}

/** The most moving parts one picture has. */
export const MOST_MOTIONS = 6;
/** Bits each drifting part lets go of at once. */
export const DRIFT_BITS = 3;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** A picture's motions checked and tidied, or why they cannot be kept. */
export function validateMotions(v: unknown): SceneryMotion[] | string {
  if (!Array.isArray(v)) return 'Give a list of moving parts.';
  if (v.length > MOST_MOTIONS) return `A picture can have at most ${MOST_MOTIONS} moving parts.`;
  const out: SceneryMotion[] = [];
  for (const raw of v as unknown[]) {
    const m = raw as Partial<SceneryMotion> | null;
    if (!m || !(MOTION_KINDS as readonly string[]).includes(m.kind as string)) return 'Choose how each part moves.';
    const box = Array.isArray(m.box) && m.box.length === 4 && m.box.every((n) => typeof n === 'number' && Number.isFinite(n)) ? m.box.map((n) => clamp(n, 0, 1)) : undefined;
    if (!box || box[2]! - box[0]! < 0.01 || box[3]! - box[1]! < 0.01) return 'Each moving part needs a box on the picture.';
    if (typeof m.strength !== 'number' || typeof m.seconds !== 'number' || !Number.isFinite(m.strength) || !Number.isFinite(m.seconds)) return 'Give each part a strength and a speed.';
    out.push({ kind: m.kind!, box: box as SceneryMotion['box'], strength: clamp(m.strength, 0.1, 1), seconds: clamp(m.seconds, 0.3, 12), ...(m.kind === 'drift' && m.up === true ? { up: true } : {}) });
  }
  return out;
}

/** Where a part turns and stretches from, as fractions of its box: a flame and a branch from their base, a glow from its middle. */
export function motionAnchor(kind: MotionKind): [number, number] {
  return kind === 'pulse' ? [0.5, 0.5] : kind === 'drift' || kind === 'flow' ? [0.5, 0] : [0.5, 1];
}

/** A part's pose at a moment: moved by box sizes, stretched, turned (degrees) and how opaque. */
export interface MotionPose {
  dx: number;
  dy: number;
  scaleX: number;
  scaleY: number;
  angle: number;
  alpha: number;
}

/**
 * A part's pose `seconds` into the game. `copy` tells a drifting part's bits
 * (0 to DRIFT_BITS - 1) and a flowing part's two copies apart; `seed` keeps
 * two pieces of the same picture from moving in step.
 */
export function motionPose(m: SceneryMotion, seconds: number, copy = 0, seed = 0): MotionPose {
  const s = m.strength;
  const beat = (seconds / m.seconds + seed) % 1;
  const turn = beat * Math.PI * 2;
  const still: MotionPose = { dx: 0, dy: 0, scaleX: 1, scaleY: 1, angle: 0, alpha: 1 };
  switch (m.kind) {
    case 'flicker': {
      // Two uneven beats, so it never looks like a pump.
      const n = 0.6 * Math.sin(turn) + 0.4 * Math.sin(turn * 2.7 + 1.3);
      return { ...still, scaleY: 1 + 0.12 * s * n, scaleX: 1 - 0.05 * s * n, angle: 3 * s * Math.sin(turn * 1.9), alpha: 0.9 + 0.1 * n };
    }
    case 'sway':
      return { ...still, angle: 4 * s * Math.sin(turn) + 1.2 * s * Math.sin(turn * 2.3) };
    case 'pulse':
      return { ...still, scaleX: 1 + 0.05 * s * Math.sin(turn), scaleY: 1 + 0.05 * s * Math.sin(turn), alpha: 0.8 + 0.2 * Math.sin(turn) };
    case 'flow': {
      // Two copies a half beat apart slide down a little and fade in and out, so the water seems to run.
      const t = (beat + copy * 0.5) % 1;
      return { ...still, dy: 0.12 * s * t, alpha: Math.sin(t * Math.PI) * 0.9 };
    }
    case 'drift': {
      const t = (beat + copy / DRIFT_BITS) % 1;
      const way = m.up ? -1 : 1;
      return { ...still, dy: way * (0.4 + 1.6 * s) * t, dx: 0.3 * s * Math.sin(t * Math.PI * 2 + copy), angle: (m.up ? 0 : 90) * s * t, scaleX: 1 - 0.3 * t, scaleY: 1 - 0.3 * t, alpha: 1 - t };
    }
  }
}

/** How many copies of a part move at once: a drift's bits, a flow's two, else one. */
export function motionCopies(kind: MotionKind): number {
  return kind === 'drift' ? DRIFT_BITS : kind === 'flow' ? 2 : 1;
}
