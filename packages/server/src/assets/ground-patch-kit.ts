import type { KitAsset } from './kit.ts';

// The launch lands' ground patch sheets (docs/ground-and-water.md, Breaking up
// the repeat): four small flat patches each, painted on magenta with the land's
// ground picture as reference, cut apart (ground-patches.ts) and scattered by
// the game over a few tiles in ten, so a big field never reads as one picture
// repeated. Painted with `npm run anchors -- --only <id>`, never on their own.
// Same rules as grounds: one natural structure, two close colour codes, nothing lying on them.

const GRID = { cols: 2, rows: 2 };

/** The four launch lands' patch sheets, one per main ground. */
export const GROUND_PATCH_KIT: KitAsset[] = [
  {
    id: 'sanctum-meadow-patches', name: 'Heath patches', kind: 'decal', biome: 'sanctum', patches: GRID, references: ['sanctum-meadow'],
    silhouetteHook: 'small worn places in an old dark heath: thin withered grass parting over a little trodden bare earth',
    body: 'each patch a different ragged shape, mostly grass of the field at its edges with a little bare earth in the middle',
    materials: ['withered heath grass', 'trodden earth'],
    colors: { main: 'dark pine-slate green (#2f3f37)', secondary: 'dark trodden earth (#38352f), almost the same lightness' },
    details: ['nothing lying on them', 'very low contrast'], mood: 'ancient, hushed, worn',
  },
  {
    id: 'woods-moss-patches', name: 'Forest floor patches', kind: 'decal', biome: 'whispering-woods', patches: GRID, references: ['woods-moss'],
    silhouetteHook: 'small thin places in a deep carpet of dark forest moss, where a little dark leaf litter shows through',
    body: 'each patch a different ragged shape, moss at its edges with a few soft dark leaf-litter shapes in the middle',
    materials: ['forest moss', 'dark leaf litter'],
    colors: { main: 'deep pine-teal moss (#24423b)', secondary: 'dark brown leaf litter (#2e2a24), almost the same lightness' },
    details: ['nothing glowing', 'very low contrast'], mood: 'old, damp, quiet',
  },
  {
    id: 'shore-sand-patches', name: 'Wet sand patches', kind: 'decal', biome: 'sunlit-shore', patches: GRID, references: ['shore-sand'],
    silhouetteHook: 'small damp places in dark volcanic beach sand, where the last wave soaked it a shade darker',
    body: 'each patch a different soft ragged shape: its edges exactly the dark charcoal of the sand around it, a slightly darker soaked middle',
    materials: ['volcanic basalt sand'],
    colors: { main: 'wet charcoal-basalt sand (#2d3442)', secondary: 'darker soaked sand (#272d39)' },
    details: ['no shells, no glints', 'very low contrast'], mood: 'cold, lonely, tidal',
  },
  {
    id: 'desert-dunes-patches', name: 'Dune patches', kind: 'decal', biome: 'mirage-desert', patches: GRID, references: ['desert-dunes'],
    silhouetteHook: 'small places in dark umber desert sand where the wind scoured the ripples flat and left a thin film of darker grit',
    body: 'each patch a different soft ragged shape, the rippled sand at its edges and flat scoured sand in the middle',
    materials: ['burnt umber sand', 'dark grit'],
    colors: { main: 'burnt umber-ochre (#6b442a)', secondary: 'deep scorched sienna (#5a3a26)' },
    details: ['no stones, no bones', 'very low contrast'], mood: 'dry, desolate, ancient',
  },
];
