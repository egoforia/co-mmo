import { K, type KitSizes } from './sizes.ts';
import type { BuildingSpec } from './spec.ts';

/** Where the bell tower's upper floors lie, in bays above the ground: at the string courses painted round it (bell-tower.ts). */
const BELL_TOWER_TOPS = [2.1, 3.95];

/** The top of storey i's floor, in bays above the ground: every storey is as tall as the kit's, but in a form of its own. */
export function floorTop(spec: Pick<BuildingSpec, 'form'>, i: number, k: KitSizes = K): number {
  if (i === 0) return k.floor;
  return (spec.form === 'bell-tower' ? BELL_TOWER_TOPS[i - 1] : undefined) ?? i * k.H + k.floorUp;
}
