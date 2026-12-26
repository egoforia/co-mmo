import { type IsoWay } from '@co-mmo/shared';
import { verifySheetDirections, waysFromSheet, type SheetLayout } from '../assets/walk-video.ts';

/** Uniform character body height (in pixels) used when normalizing 4-way turnaround slices. */
export const TURNAROUND_BODY_HEIGHT = 520;

/** Transparent canvas margin (in pixels) placed around normalized 4-way turnaround slices. */
export const TURNAROUND_PADDING = 24;

/** Preview notes describing normalization and opposite-diagonal verification for 4-way turnaround sheets. */
export const WAYS_PREVIEW_NOTES: string[] = [
  'The four ways are painted together on one sheet, so they keep one look, then cut apart into a standing picture each and normalized to a uniform body height on a shared foot baseline. The pictures they replace are kept as versions.',
  'A sheet that does not show exactly four figures or fails opposite-diagonal direction verification is painted once more, for about the same again.',
];

/** Opposite-diagonal view pairs verified on a 4-way isometric turnaround sheet. */
export type TurnaroundPair = 'front-left vs front-right' | 'back-left vs back-right';

/** Raw pixel-difference diagnostics comparing same-orientation vs mirrored opposite views. */
export interface SheetDirectionDiagnostics {
  frontsOpposite: boolean;
  backsOpposite: boolean;
  frontDiffSame: number;
  frontDiffFlop: number;
  backDiffSame: number;
  backDiffFlop: number;
}

/**
 * Thrown when opposite diagonal views on a 4-way turnaround sheet face the same
 * diagonal instead of horizontally mirrored opposite diagonals.
 */
export class TurnaroundDirectionError extends Error {
  readonly diagnostics: SheetDirectionDiagnostics;
  readonly failedPairs: readonly TurnaroundPair[];

  constructor(diagnostics: SheetDirectionDiagnostics) {
    const failedPairs: TurnaroundPair[] = [];
    const details: string[] = [];
    if (!diagnostics.frontsOpposite) {
      failedPairs.push('front-left vs front-right');
      details.push(
        `front-left vs front-right faced the same direction (frontDiffFlop=${diagnostics.frontDiffFlop.toFixed(2)}, frontDiffSame=${diagnostics.frontDiffSame.toFixed(2)})`,
      );
    }
    if (!diagnostics.backsOpposite) {
      failedPairs.push('back-left vs back-right');
      details.push(
        `back-left vs back-right faced the same direction (backDiffFlop=${diagnostics.backDiffFlop.toFixed(2)}, backDiffSame=${diagnostics.backDiffSame.toFixed(2)})`,
      );
    }
    super(`Turnaround sheet failed opposite-diagonal direction verification: ${details.join('; ')}.`);
    this.name = 'TurnaroundDirectionError';
    this.diagnostics = diagnostics;
    this.failedPairs = failedPairs;
  }
}

export interface ExtractAndVerifyWaysOptions {
  layout?: SheetLayout;
  normalize?: boolean;
  bodyHeight?: number;
  padding?: number;
  verifyDirections?: boolean;
}

/**
 * Cuts a painted 4-way isometric turnaround sheet into standing views in layout order
 * (`2x2` grid or `1x4` turntable row), normalizing all four figures to a uniform body
 * height on a shared foot baseline and verifying that opposite diagonals
 * (`front-left`/`front-right` and `back-left`/`back-right`) face opposite mirrored headings.
 */
export async function extractAndVerifyWays(
  sheetPng: Buffer,
  options?: ExtractAndVerifyWaysOptions,
): Promise<Record<IsoWay, Buffer>> {
  const ways = await waysFromSheet(sheetPng, undefined, {
    ...(options?.layout ? { layout: options.layout } : {}),
    normalize: options?.normalize ?? true,
    bodyHeight: options?.bodyHeight ?? TURNAROUND_BODY_HEIGHT,
    padding: options?.padding ?? TURNAROUND_PADDING,
  });
  if (options?.verifyDirections !== false) {
    const diagnostics = await verifySheetDirections(ways);
    if (!diagnostics.frontsOpposite || !diagnostics.backsOpposite) {
      throw new TurnaroundDirectionError(diagnostics);
    }
  }
  return ways;
}
