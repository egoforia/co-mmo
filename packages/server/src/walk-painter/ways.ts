import type { IsoWay } from '@co-mmo/shared';
import type { ImageRequest } from '../assets/provider.ts';
import { checkProportionDrift, type SheetLayout } from '../assets/turnaround-grid.ts';
import { type Carried, waysFromSheet, waysSheetPrompt } from '../assets/walk-video.ts';

/** Max allowed width/height ratio drift between the reference image and the sliced `front-left` view. */
export const MAX_PROPORTION_DRIFT = 0.22;

/** Builds the image generation request for a walker's 4-way turnaround sheet (`2x2` square grid unless a pose guide is provided). */
export function buildWaysRequest(
  walker: { name: string; gear: Carried[] },
  references: NonNullable<ImageRequest['references']>,
  labels: string[],
  prompt?: string,
): ImageRequest {
  const hasGuide = labels.some((l) => l.toLowerCase().includes('guide'));
  const layout: SheetLayout = hasGuide ? '1x4' : '2x2';
  const basePrompt = waysSheetPrompt(walker.name, walker.gear, { references: references.length, hasGuide, layout });
  const fullPrompt = prompt
    ? (prompt.includes('Stylised low-poly') ? prompt : `${basePrompt}\n\n${prompt}`)
    : basePrompt;
  return {
    prompt: fullPrompt,
    references,
    labels,
    edit: true,
    // Four standing figures in a 2×2 square grid by default; 16:9 row when paired with a pose guide.
    aspectRatio: layout === '2x2' ? '1:1' : '16:9',
    size: '2K',
  };
}

/** Cuts a generated 4-way turnaround sheet into views and rejects it when figure count or proportions fail. */
export async function sliceCheckedWaysSheet(
  walkerId: string,
  sheetPng: Buffer,
  referencePng: Buffer,
): Promise<{ ways: Record<IsoWay, Buffer> } | { refusal: string }> {
  let ways: Record<IsoWay, Buffer>;
  try {
    ways = await waysFromSheet(sheetPng);
  } catch (err) {
    const refusal = (err as Error).message;
    console.error(`The ways sheet of ${walkerId} was refused:`, refusal);
    return { refusal };
  }
  const drift = await checkProportionDrift(referencePng, ways['front-left'], MAX_PROPORTION_DRIFT);
  if (!drift.ok) {
    const pct = (drift.drift * 100).toFixed(1);
    const refusal = `proportion drift ${pct}% (ref ${drift.referenceRatio.toFixed(2)}, view ${drift.viewRatio.toFixed(2)})`;
    console.error(`The ways sheet of ${walkerId} was refused: ${refusal}.`);
    return { refusal };
  }
  return { ways };
}
