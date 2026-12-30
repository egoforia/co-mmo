// Where the game's own pictures stand on their tiles when the picture alone
// can't say: a palm that leans away from its foot, a log or a skeleton lying
// across tiles, kelp hanging lower than the shell it grows on. Each is moved,
// in its picture's own pixels, until what touches the ground lies on its
// tiles. A choice made in the Art Studio wins over these (asset-fit.ts fitOf).

/** Picture pixels each shipped picture is moved: +x right, +y down. */
export const SHIPPED_OFFSETS: Readonly<Record<string, readonly [number, number]>> = {
  'desert-cactus-a': [-9, 0],
  'desert-rock': [0, 12],
  'desert-wyrm-bones': [-55, 105],
  'shore-giant-shell': [0, 44],
  'shore-palm-a': [48, 0],
  'shore-palm-b': [48, 0],
  'shore-rock': [0, 12],
  'shore-tide-shrine': [0, 16],
  'woods-fairy-ring': [0, 28],
  'woods-fallen-giant': [-60, 121],
  'woods-rock': [0, 12],
};
