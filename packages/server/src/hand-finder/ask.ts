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
