import { facingSide, type Facing } from '@co-mmo/shared';

// A monster with one picture is turned to the side it walks by mirroring it.
// Which side the picture looks to begin with differs from one to the next.

/** Monster pictures painted looking left; every other one looks right, or straight at us. */
const LOOKS_LEFT = new Set([
  'desert-ash-vulture', 'desert-mirage-djinn', 'desert-mummy-guard', 'desert-sand-wyrm', 'desert-scarab', 'desert-tomb-stinger',
  'frostpeak-hoarfrost-roc', 'frostpeak-rime-stalker', 'hollow-glowcap-beetle', 'hollow-rootless-king',
  'shore-crab-knight', 'shore-drowned-deckhand', 'shore-gull-raider', 'shore-tide-siren',
  'woods-bramble-weaver', 'woods-thorn-wolf', 'woods-thornback-boar',
]);

/** Whether a lone picture must be mirrored to look the way its owner faces, so nothing walks backwards. */
export const mirroredFor = (art: string, facing: Facing): boolean => (facingSide(facing) === 'left') !== LOOKS_LEFT.has(art);
