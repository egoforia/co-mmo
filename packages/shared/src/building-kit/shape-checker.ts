import type { BuildingSpec } from './spec.ts';

// The kit's shape checks build a house in 3D, which only the server (and the
// tools that make art) load: the game in a browser never carries the 3D kit.
// Shared rules that want them (the world editor's kit designer, a land's
// checks) ask here, and get no answer where the checks are not loaded.

/** Checks a spec's shape: what failed, in words. */
export type KitShapeChecks = (spec: BuildingSpec) => string[];

let checks: KitShapeChecks | undefined;

/** Loads the kit's shape checks into the shared rules (the server does at start, with buildingKit.kitShapeProblems). */
export function useKitShapeChecks(fn: KitShapeChecks | undefined): void {
  checks = fn;
}

/** The shape checks' problems with a spec, or undefined where they are not loaded (the browser). */
export function kitShapeChecks(spec: BuildingSpec): string[] | undefined {
  return checks?.(spec);
}
