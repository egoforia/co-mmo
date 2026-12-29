/** How much of the full sharpness, along each side, a heavy fight that runs late is drawn at. */
export const SOFT_SHARE = 0.75;
/** A fight this big, counting us, is a heavy one. */
export const HEAVY_FIGHT = 6;
/** Frames are judged over this long, ms. */
export const JUDGE_MS = 2000;
/** Frames this far apart on average run late: below about 55 a second, ms. */
export const LATE_MS = 18;
/** The picture stays soft this long after the fight, so a short lull does not make it flicker, ms. */
export const CALM_MS = 5000;
/** After softening did not help, it is not tried again for this long, ms. */
export const RETRY_MS = 60_000;
/** A frame longer than this is a pause (a hidden tab, a land being drawn), not the pace of the game, ms. */
const PAUSE_MS = 250;
/** Softening has to bring frames at least this much closer together to be kept. */
const WORTH = 0.95;

let share = 1;

/** The share of full sharpness, along each side, the world is drawn at now. */
export function pictureShare(): number {
  return share;
}

/** Remembers the share the world is drawn at (soft-picture.ts). */
export function setPictureShare(next: number): void {
  share = next;
}

/**
 * Decides when the picture is drawn softer: only in a heavy fight whose
 * frames run late, and only while it helps. Where the processor is what is
 * slow, fewer pixels change nothing, so the sharp picture comes back.
 */
export class PicturePace {
  private soft = false;
  private last?: number;
  /** When the frames being judged began, how many there are, and whether all were in a heavy fight. */
  private from = 0;
  private frames = 0;
  private heavy = true;
  private foughtAt = -Infinity;
  private retryAt = -Infinity;
  /** How far apart frames were when the picture was softened, until that is judged. */
  private before?: number;

  /** One frame at `now` (ms): the share of full sharpness to draw at from here on. */
  frame(now: number, heavyFight: boolean): number {
    const gap = this.last === undefined ? Infinity : now - this.last;
    this.last = now;
    if (heavyFight) this.foughtAt = now;
    if (this.soft && now - this.foughtAt > CALM_MS) this.turn(false, now);
    else if (gap > PAUSE_MS) this.begin(now);
    else {
      this.frames++;
      this.heavy &&= heavyFight;
      if (now - this.from >= JUDGE_MS) this.judge(now, (now - this.from) / this.frames);
    }
    return this.soft ? SOFT_SHARE : 1;
  }

  /** Back to the sharp picture now, as when the window changes size or the world editor opens. */
  sharpen(now: number): void {
    this.turn(false, now);
  }

  private judge(now: number, apart: number): void {
    if (!this.soft && this.heavy && apart > LATE_MS && now >= this.retryAt) {
      this.turn(true, now);
      this.before = apart;
    } else if (this.soft && this.before !== undefined && apart > this.before * WORTH) {
      this.retryAt = now + RETRY_MS;
      this.turn(false, now);
    } else {
      this.before = undefined;
      this.begin(now);
    }
  }

  private turn(soft: boolean, now: number): void {
    this.soft = soft;
    this.before = undefined;
    this.begin(now);
  }

  private begin(now: number): void {
    this.from = now;
    this.frames = 0;
    this.heavy = true;
  }
}
