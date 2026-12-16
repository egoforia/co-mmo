// How big a hand search may be before it waits for the Owner's go: every look
// is a paid call to the judge model, one per frame.

/** Looks the finder makes on its own before it waits for the Owner's go: one walker's four walks of 12 frames. */
export const HAND_ASK_ABOVE = 48;

/** The limit from .env HAND_FINDER_ASK_ABOVE: a number of looks, or `off` to never ask. */
export function handAskAbove(value: string | undefined): number | undefined {
  if (value?.trim().toLowerCase() === 'off') return undefined;
  const n = Number(value);
  return value?.trim() && Number.isFinite(n) && n >= 0 ? Math.floor(n) : HAND_ASK_ABOVE;
}

/** Holds a search bigger than the limit until the Owner says go for the looks they were shown. */
export class AskGate {
  /** The looks the Owner said go for, until that search has started. */
  private allowed?: number;

  constructor(private readonly askAbove: number | undefined) {}

  /** True while `looks` waiting are more than the finder may make without the Owner's go. */
  holds(looks: number): boolean {
    return this.askAbove !== undefined && looks > this.askAbove && looks > (this.allowed ?? 0);
  }

  /** The Owner's go for exactly `looks`; a later, bigger search asks again. */
  allow(looks: number): void {
    this.allowed = looks;
  }

  /** The search the go was for has started: the go is spent. */
  spent(): void {
    this.allowed = undefined;
  }
}
