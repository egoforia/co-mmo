// The launch lands' ground patches (docs/ground-and-water.md, Ground patches):
// painted by editing the land's own ground picture, so their texture, scale
// and colours are the ground's; only the worn places the model adds are kept
// (ground-patch-edit.ts). Painted with `npm run ground-patches -- --only <ground>`,
// never on their own. A first way, loose patches on a magenta sheet, came out
// as smooth stickers with rims that matched nothing in the game.

/** What changes in one land's ground for its patches. */
export interface GroundPatchRecipe {
  /** The ground picture edited, and the prefix of its patches' ids. */
  ground: string;
  /** The worn place, in a few words: what it is and how it differs from the ground around it. */
  change: string;
}

/** The four launch lands' patches, one recipe per main ground. */
export const GROUND_PATCH_RECIPES: GroundPatchRecipe[] = [
  { ground: 'sanctum-meadow', change: 'a trodden place where the withered grass is worn thin and a little dark bare earth shows through, barely darker than the grass' },
  { ground: 'woods-moss', change: 'a thin place in the moss where a little dark old leaf litter shows through, barely darker than the moss' },
  { ground: 'shore-sand', change: 'a damp place where the last wave soaked the sand a shade darker' },
  { ground: 'desert-dunes', change: 'a place where the wind scoured the ripples flat and left a thin film of slightly darker grit' },
];
