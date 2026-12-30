import type { AssetDescription } from './style.ts';

/**
 * The biome kit: the trees, rocks and water each launch biome is built from,
 * plus the Sanctum's meadow. Each is painted with its biome's approved
 * anchors as style references, so the kit matches the reference set.
 */
export type KitAsset = AssetDescription & {
  id: string;
  /** Approved anchors sent along as style references. */
  references?: string[];
  /**
   * Keep only this central share of a tile before making it seamless. The
   * model frames water as a pool with banks and ripple rings; the middle of
   * it is plain open water.
   */
  centerCrop?: number;
  /** Clear the key colour showing through gaps inside the subject too (an archway, a ring); on unless set to false. */
  holes?: boolean;
};

const OPEN_WATER = 'flat open water seen from directly above, as if cut from the middle of a large lake: no shore, bank, rim, border or ripple rings, no centre point';

export const BIOME_KIT: KitAsset[] = [
  // The Sanctum
  {
    id: 'sanctum-meadow', name: 'Sanctum meadow', kind: 'tile', biome: 'sanctum', span: 4,
    // One natural structure with crisp flat shapes, as the grounds that work (desert ripples, Frostpeak cracks): faceted
    // patches came out as cobbles in a grid, soft colour as fog (docs/ground-and-water.md).
    silhouetteHook: 'an ancient, sombre sacred heath at dusk: mostly one flat dark pine-slate grass, with a few long wind-flattened swathes of dry withered grass that all lean roughly the same way, like the gentle ripples of a dune',
    body: 'flat old heath seen from high above, deliberately low in detail and with nothing lying on it: one flat dark field with only six to eight swathes across the whole picture, of very different lengths and widths, curving at slightly different angles, with ragged torn ends, each barely a shade apart from the field; large empty calm areas between them; no small shapes, no single blades',
    materials: ['withered heath grass'],
    colors: { main: 'dark pine-slate green (#2f3f37)', secondary: 'a barely different dry olive-slate (#36413a), almost the same lightness as the field' },
    details: ['very low contrast: the whole picture stays within the two colours given, which differ by only about three percent in lightness, so the swathes are only just visible', 'as plain and calm as a desert of gentle dune ripples or a flat wet sand shore, but solemn and worn'], mood: 'ancient, hushed, solemn, a little melancholic',
  },
  {
    id: 'sanctum-pond', name: 'Sanctum pond water', kind: 'tile', biome: 'sanctum',
    // One picture over 8x8 tiles, uncropped, with softly feathered submerged current veils and no static glint pellets.
    span: 8,
    silhouetteHook: 'deep still slate-teal sacred water with faint softly feathered submerged current veils and subtle murky depth',
    body: OPEN_WATER, water: true,
    materials: ['sacred dark water'],
    colors: { main: 'dark cool slate-teal (#203e4d)', secondary: 'a barely darker slate-blue (#1e3b49), almost the same lightness' },
    details: ['faint softly feathered current veils dissolving smoothly into dark water', 'nothing floating on it, very low contrast'], mood: 'still, solemn, sacred',
  },
  {
    id: 'sanctum-blossom-tree-a', name: 'Blossom tree', kind: 'prop', biome: 'sanctum', references: ['sanctum-shrine', 'sanctum-pilgrim'],
    silhouetteHook: 'a gnarled charcoal-bark sanctuary tree crowned with faceted dusk-rose, oxblood, and luminous ember-gold blossoms',
    body: 'compact graceful low-poly tree, dark curving trunk and exposed roots, faceted blossom canopy about as wide as tall',
    materials: ['charcoal bark', 'ember-rose blossoms', 'dark pine foliage'],
    colors: { main: 'dusk-rose (#9e3648) and deep oxblood (#661f2c)', secondary: 'weathered charcoal-slate bark (#2b2d38)', accent: 'warm ember-gold (#f5a642) blossom tips' },
    details: ['dark slate-green inner leaves', 'a few falling ember-rose petals'], mood: 'solemn, enchanted, sacred',
  },
  {
    id: 'sanctum-blossom-tree-b', name: 'Tall blossom tree', kind: 'prop', biome: 'sanctum', references: ['sanctum-shrine', 'sanctum-pilgrim'],
    silhouetteHook: 'a slender tall charcoal-bark tree with three tiered low-poly clusters of dusk-rose, crimson, and ember-amber blossoms',
    body: 'slim leaning dark-bark tree with sculpted faceted petal tiers and gnarled root feet',
    materials: ['charcoal bark', 'ember-rose blossoms'],
    colors: { main: 'deep dusk-rose (#8f2f42)', secondary: 'charcoal-umber trunk (#2a2833)', accent: 'glowing ember-amber (#f7b24d) inner blossom clusters' },
    details: ['dark pine-green leaf accents', 'carved root flare'], mood: 'ancient, hushed, luminous',
  },
  {
    id: 'sanctum-rock', name: 'Mossy sanctuary stone', kind: 'prop', biome: 'sanctum', references: ['sanctum-shrine'],
    silhouetteHook: 'a carved low-poly dark obsidian-slate boulder veined with pale bone-stone and dark pine moss',
    body: 'low wide faceted boulder with crisp chipped bevels, no ground plinth',
    materials: ['obsidian slate', 'bone-ivory vein', 'dark moss'],
    colors: { main: 'weathered obsidian-slate (#323846)', secondary: 'deep pine-moss (#284239)', accent: 'faint cyan-teal (#64f0df) carved rune mark' },
    details: ['chipped angular facets', 'dark moss cap'], mood: 'ancient, grounded',
  },
  // Whispering Woods
  {
    id: 'woods-path', name: 'Forest path', kind: 'tile', biome: 'whispering-woods',
    // Was painted pale and busy (lightness 91, pebbles and leaves); repainted by the ground rules (docs/ground-and-water.md).
    silhouetteHook: 'an old trodden forest path of packed dark peat earth, worn smooth by centuries of feet, split by a few long thin dry cracks, like dried mud',
    body: 'flat packed earth seen from high above, deliberately low in detail and with nothing lying on it: one flat earth colour split by only a few long thin cracks into large plates of very different sizes; large empty calm areas; no small shapes',
    materials: ['packed peat earth'],
    colors: { main: 'dark trodden umber earth (#4a4038)', secondary: 'a barely different dry umber (#453c35), almost the same lightness' },
    details: ['very low contrast: the whole picture stays within the two colours given; the cracks are only a shade darker than the earth', 'as plain and calm as a flat wet sand shore, but old and worn'], mood: 'hushed, ancient, trodden, a little ominous',
  },
  {
    id: 'woods-pool', name: 'Dark forest pool water', kind: 'tile', biome: 'whispering-woods',
    // One picture over 8x8 tiles, uncropped, with softly feathered submerged forest-stream veils and no static firefly glint dots.
    span: 8,
    silhouetteHook: 'deep still pine-slate-teal forest pool water with faint softly feathered underwater current veils and murky woodland depth', body: OPEN_WATER, water: true,
    materials: ['dark forest water'], colors: { main: 'deep pine-slate-teal (#1b3844)', secondary: 'murky nocturnal forest slate-blue (#18323e), almost the same lightness' },
    details: ['faint softly feathered underwater current veils dissolving smoothly into dark forest water', 'no firefly dots, no leaves, nothing floating on it, very low contrast'], mood: 'hushed, mysterious, ancient, still',
  },
  {
    id: 'woods-tree-a', name: 'Twisting forest tree', kind: 'prop', biome: 'whispering-woods', references: ['woods-tree-house', 'woods-mushroom'],
    silhouetteHook: 'a gnarled charcoal-bark trunk with a heavy sculpted low-poly canopy of deep pine-teal foliage', body: 'tall twisted tree, roots gripping the dark earth',
    materials: ['charcoal bark', 'pine-teal leaves'], colors: { main: 'deep pine-teal (#1e3b36)', secondary: 'charcoal-umber bark (#332722)', accent: 'warm amber firefly sparks' },
    details: ['a dark hollow in the trunk', 'two glowing amber fireflies'], mood: 'ancient, folkloric',
  },
  {
    id: 'woods-tree-b', name: 'Old leaning tree', kind: 'prop', biome: 'whispering-woods', references: ['woods-tree-a'],
    silhouetteHook: 'a leaning ancient tree with faceted dark forest boughs and glowing teal shelf-fungi on its trunk', body: 'stout gnarled dark brown trunk almost hidden by one wide heavy layered low-poly leaf canopy, every leaf facet a deep saturated forest green',
    materials: ['bark', 'leaves', 'bioluminescent shelf-fungus'], colors: { main: 'deep forest slate-green (#244238)', secondary: 'dark umber bark (#362923)', accent: 'cyan-teal shelf mushrooms (#4de8d2)' },
    details: ['dark moss on the roots', 'glowing shelf fungi'], mood: 'ancient, uncanny',
  },
  {
    id: 'woods-rock', name: 'Mossy boulder', kind: 'prop', biome: 'whispering-woods', references: ['sanctum-rock'],
    silhouetteHook: 'a carved low-poly dark slate boulder cloaked in pine-teal moss with a dark fern', body: 'low wide faceted boulder',
    materials: ['dark slate', 'moss'], colors: { main: 'charcoal-slate (#2f3640)', secondary: 'deep pine-teal moss (#24473e)', accent: 'faint amber spore speck' },
    details: ['chipped stone bevels', 'a dark fern'], mood: 'hushed, ancient',
  },
  // Sunlit Shore
  {
    id: 'shore-sea', name: 'Shallow sea water', kind: 'tile', biome: 'sunlit-shore',
    // One picture over 8x8 tiles, uncropped, with softly feathered submerged ocean swell veils and no static glint pellets.
    span: 8,
    silhouetteHook: 'deep nocturnal ocean teal-slate sea water with faint softly feathered underwater swell veils and subtle abyssal depth', body: OPEN_WATER, water: true,
    materials: ['abyssal sea water'], colors: { main: 'deep abyssal ocean teal (#183b4a)', secondary: 'midnight ocean slate-blue (#1f2d42), almost the same lightness' },
    details: ['faint softly feathered underwater swell veils dissolving smoothly into dark ocean water', 'no glint dots, no foam, nothing floating on it, very low contrast'], mood: 'nocturnal, oceanic, hushed, deep',
  },
  {
    id: 'shore-palm-a', name: 'Leaning palm', kind: 'prop', biome: 'sunlit-shore', references: ['shore-lighthouse', 'shore-crab-knight'],
    silhouetteHook: 'a wind-bent dark driftwood palm with sculpted deep sea-teal fronds and barnacles at its base', body: 'tall curved ringed trunk, faceted storm-blown frond crown',
    materials: ['weathered dark palm bark', 'sea-teal fronds', 'barnacles'], colors: { main: 'deep sea-pine green (#234742)', secondary: 'charcoal driftwood trunk (#3b3532)', accent: 'bioluminescent cyan barnacle glint (#5ef2e4)' },
    details: ['dark sea coconuts', 'encrusted pale barnacles at the root'], mood: 'windswept, nocturnal',
  },
  {
    id: 'shore-palm-b', name: 'Short palm', kind: 'prop', biome: 'sunlit-shore', references: ['woods-tree-a'],
    silhouetteHook: 'a short stout storm-weathered coastal palm standing straight up, its broad umbrella of dark slate-green fronds wider than the tree is tall', body: 'thick upright ringed driftwood trunk no taller than the crown, long heavy arching palm fronds, each one folded along its middle',
    materials: ['palm bark', 'fronds'], colors: { main: 'dark kelp-teal (#284d48)', secondary: 'weathered ash-brown trunk (#453e38)', accent: 'muted crimson sea-pod' },
    details: ['dark sea-pods under the crown'], mood: 'weathered, coastal',
  },
  {
    id: 'shore-rock', name: 'Shore rock', kind: 'prop', biome: 'sunlit-shore', references: ['sanctum-rock'],
    silhouetteHook: 'a wet volcanic basalt sea-boulder encrusted with pale pearl barnacles and glowing tidepool kelp', body: 'one natural boulder, low and squat, about twice as wide as it is tall, broken into a few broad tilted facets; the kelp lies flat on the stone',
    materials: ['volcanic basalt', 'barnacles', 'kelp'], colors: { main: 'wet charcoal basalt (#262c38)', secondary: 'pale pearl barnacles (#bfb8a8)', accent: 'bioluminescent cyan tide-kelp (#5ef2e4)' },
    details: ['pale barnacle clusters', 'dark wet sea-wrack'], mood: 'coastal, ancient',
  },
  // Mirage Desert
  {
    id: 'desert-oasis', name: 'Oasis water', kind: 'tile', biome: 'mirage-desert',
    // One picture over 8x8 tiles, uncropped, with softly feathered submerged spring-current veils and no static glint pellets.
    span: 8,
    silhouetteHook: 'deep obsidian-jade desert oasis spring water with faint softly feathered underwater teal current veils and subtle murky mineral depth', body: OPEN_WATER, water: true,
    materials: ['sacred oasis water'], colors: { main: 'deep obsidian-jade (#183d3b)', secondary: 'abyssal mineral teal (#142d33), almost the same lightness' },
    details: ['faint softly feathered underwater current veils dissolving smoothly into dark oasis water', 'no glint dots, no shimmer specks, nothing floating on it, very low contrast'], mood: 'hushed, sacred, nocturnal, still',
  },
  {
    id: 'desert-cactus-a', name: 'Arm cactus', kind: 'prop', biome: 'mirage-desert', references: ['desert-ruin', 'woods-tree-a'],
    silhouetteHook: 'a tall ribbed twilight saguaro cactus with two raised arms and a luminous night-blooming flower', body: 'sculpted low-poly ribbed cactus',
    materials: ['dark cactus skin', 'night blossom'], colors: { main: 'deep olive-slate green (#2b4538)', secondary: 'dusty umber-green (#3b4f3a)', accent: 'luminous turquoise-and-amber night blossom (#4de8d2)' },
    details: ['pale bone spines'], mood: 'solemn, starlit',
  },
  {
    id: 'desert-cactus-b', name: 'Barrel cactus cluster', kind: 'prop', biome: 'mirage-desert', references: ['sanctum-rock'],
    silhouetteHook: 'three separate round barrel cacti side by side, a big one in the middle and two small ones, with glowing amber night-buds on top', body: 'squat ribbed globes like faceted pumpkins, the whole group wider than tall; no arms, no trunk, no pot, no ground under them',
    materials: ['cactus'], colors: { main: 'deep sage-umber (#324a3b)', secondary: 'burnt ochre base (#6e482c)', accent: 'warm amber night-buds (#f2b84b)' },
    details: ['bone-pale spines', 'small glowing buds'], mood: 'ancient, arid',
  },
  {
    id: 'desert-rock', name: 'Obsidian & sandstone rock', kind: 'prop', biome: 'mirage-desert', references: ['frostpeak-rock'],
    silhouetteHook: 'a wind-sheared burnt-umber sandstone boulder with a few black obsidian shards at its foot and one thin turquoise mineral vein', body: 'one natural boulder, low and squat, about twice as wide as it is tall, broken into a few broad tilted facets; a wild rock nobody built, with no bricks, blocks, steps, runes or carvings',
    materials: ['burnt sandstone', 'black obsidian'], colors: { main: 'burnt umber-ochre (#6e452b)', secondary: 'faceted black obsidian (#28242e)', accent: 'turquoise soul-stone vein (#4de8d2)' },
    details: ['wind-carved strata'], mood: 'ancient, monumental',
  },
  // Effects
  {
    id: 'fx-slash', name: 'Sword slash', kind: 'effect', biome: 'any',
    silhouetteHook: 'a single bright crescent-moon arc of a sword swing, thick in the middle and tapering to points at both ends, curving from upper left to lower right',
    body: 'a glowing pale cream and white streak of motion with a few small sparkles trailing it, nothing else',
    colors: { main: 'warm white', secondary: 'pale gold', accent: 'soft sky blue sparkles' },
    mood: 'swift, sharp',
  },
];
