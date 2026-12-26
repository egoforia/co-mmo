import type { IsoWay } from '@co-mmo/shared';
import type { ImageRequest, ReferenceRole } from '../assets/provider.ts';
import { checkProportionDrift, type SheetLayout } from '../assets/turnaround-grid.ts';
import { type Carried, waysSheetPrompt } from '../assets/walk-video.ts';
import { extractAndVerifyWays } from './verify-ways.ts';

/** Max allowed width/height ratio drift between the reference image and the sliced `front-left` view. */
export const MAX_PROPORTION_DRIFT = 0.22;

/** Returns true when a reference label refers to a pose guide rather than a character reference. */
export const isGuideLabel = (label?: string): boolean => Boolean(label?.toLowerCase().includes('guide'));

/** Resolves the turnaround sheet layout consistently from guide presence or a full-prompt override. */
export function detectWaysLayout(labels: string[], prompt?: string): SheetLayout {
  if (labels.some((l) => isGuideLabel(l))) return '1x4';
  if (prompt && prompt.includes('Stylised low-poly')) {
    const lower = prompt.toLowerCase();
    // Check 2×2 before row wording so prompts saying "2×2 grid, not in one row" stay 2×2.
    if (lower.includes('2×2') || lower.includes('2x2')) return '2x2';
    if (lower.includes('four times side by side in one row') || lower.includes('one row')) return '1x4';
  }
  return '2x2';
}

/** Returns the reference image explicitly marked with role `'character'` in `request`. */
export function characterReferenceFromRequest(request: ImageRequest): Buffer | undefined {
  const refs = request.references;
  if (!refs?.length) return undefined;
  const idx = refs.findIndex((_, i) => request.roles?.[i] === 'character');
  return idx >= 0 ? refs[idx]!.data : undefined;
}

/** Builds the image generation request for a walker's 4-way turnaround sheet (`2x2` square grid unless a pose guide or row override is provided). */
export function buildWaysRequest(
  walker: { name: string; gear: Carried[] },
  references: NonNullable<ImageRequest['references']>,
  labels: string[],
  prompt?: string,
  roles?: ReferenceRole[],
): ImageRequest {
  const hasGuide = labels.some((l) => isGuideLabel(l)) || roles?.some((r) => r === 'guide') === true;
  const layout = detectWaysLayout(labels, prompt);
  const basePrompt = waysSheetPrompt(walker.name, walker.gear, { references: references.length, hasGuide, layout });
  const fullPrompt = prompt
    ? (prompt.includes('Stylised low-poly') ? prompt : `${basePrompt}\n\n${prompt}`)
    : basePrompt;
  return {
    prompt: fullPrompt,
    references,
    labels,
    ...(roles ? { roles } : {}),
    edit: true,
    // Four standing figures in a 2×2 square grid by default; 16:9 row when paired with a pose guide or row override.
    aspectRatio: layout === '2x2' ? '1:1' : '16:9',
    size: '2K',
  };
}

/** Cuts a generated 4-way turnaround sheet into views, normalizes/verifies directions, and rejects it when figure count, headings, or proportions fail. */
export async function sliceCheckedWaysSheet(
  walkerId: string,
  sheetPng: Buffer,
  referencePng: Buffer,
  layout?: SheetLayout,
): Promise<{ ways: Record<IsoWay, Buffer> } | { refusal: string }> {
  let ways: Record<IsoWay, Buffer>;
  try {
    ways = await extractAndVerifyWays(sheetPng, layout ? { layout } : undefined);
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
