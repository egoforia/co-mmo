import { KitBuilding } from './building.ts';
import { shapeChecks } from './checks.ts';
import type { BuildingSpec } from './spec.ts';

/** Every failed shape check of a spec built by the kit, in words (none when it holds together). */
export function kitShapeProblems(spec: BuildingSpec): string[] {
  try {
    return shapeChecks(new KitBuilding(spec)).filter((c) => !c.ok).map((c) => `${c.check}${c.detail ? `: ${c.detail}` : ''}`);
  } catch (err) {
    return [`The kit could not build it: ${(err as Error).message}`];
  }
}
