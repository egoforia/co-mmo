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
    // Repainted to the ground rules (docs/ground-and-water.md): the first one was a carpet of tiny leaves that hid creatures.
    silhouetteHook: 'soft twilight pine-moss turf in broad faceted patches of two close, fairly saturated greens, with a rare tiny dusk-rose bud',
    body: 'flat square-on turf made of large low faceted moss patches meeting at soft bevel seams, no single leaves, clover or grass blades drawn',
    materials: ['dark moss', 'twilight turf'],
    colors: { main: 'twilight pine-moss green (#34493e)', secondary: 'muted forest moss (#3d5244)', accent: 'very sparse tiny dusk-rose (#b84a58) buds' },
    details: ['softer rounder turf facets, not flat stone plates', 'a tiny dusk-rose bud here and there, about one for every two tiles'], mood: 'hushed, sacred, calm',
  },
  {
    // Scattered over the meadow by the game, so the big ground never reads as one picture repeating.
    id: 'sanctum-meadow-patches', name: 'Sanctum meadow patches', kind: 'decal', biome: 'sanctum', patches: { cols: 3, rows: 2 },
    silhouetteHook: 'six different small patches that lie on twilight pine-moss turf: a worn bare-earth scuff, a denser moss clump, a scatter of fallen dusk-rose petals, a few flat sunken slate pebbles, a clover tuft, a ring of tiny pale bone-white mushrooms',
    body: 'each patch a flat loose cluster of a few faceted shapes, about one ground tile wide, wider than tall',
    materials: ['moss', 'earth', 'petals', 'slate pebbles'],
    colors: { main: 'twilight pine-moss green (#34493e) and muted forest moss (#3d5244)', secondary: 'smoked umber earth (#3e3530) and slate (#3f4657)', accent: 'a little dusk-rose (#b84a58) and bone-ivory (#d6cbb5)' },
    details: ['one patch per cell, all six different', 'every patch only a shade or two apart from the turf'], mood: 'hushed, sacred, calm',
  },
  {
    id: 'sanctum-pond', name: 'Sanctum pond water', kind: 'tile', biome: 'sanctum',
    silhouetteHook: 'deep abyssal indigo-slate sacred water with subtle faceted ripples and tiny floating ember petals',
    body: OPEN_WATER, centerCrop: 0.5, water: true,
    materials: ['sacred dark water'],
    colors: { main: 'deep abyssal indigo-teal (#1b2a3b)', secondary: 'dark slate-blue (#263b4f)', accent: 'sparse cyan wishstuff glints and dusk-rose petals' },
    details: ['even low-contrast faceted ripple planes', 'a few tiny dusk-rose petals'], mood: 'still, solemn, sacred',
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
    silhouetteHook: 'packed dark forest peat and sunken slate flagstones worn smooth, with damp fallen leaves', body: 'flat bare ground, low-value dark mineral and peat earth, no edges',
    materials: ['dark peat earth', 'sunken slate', 'fallen leaves'], colors: { main: 'deep umber-charcoal earth (#2d2622)', secondary: 'mossy pine-slate (#243832)', accent: 'sparse russet and teal-spore leaves' },
    details: ['sunken dark pebbles', 'scattered damp leaves'], mood: 'hushed, ancient, trodden',
  },
  {
    id: 'woods-pool', name: 'Dark forest pool water', kind: 'tile', biome: 'whispering-woods',
    silhouetteHook: 'abyssal pine-teal forest water with subtle faceted ripples and firefly glints', body: OPEN_WATER, centerCrop: 0.5, water: true,
    materials: ['dark forest water'], colors: { main: 'abyssal pine-teal (#182e2d)', secondary: 'deep slate-blue (#1f3640)', accent: 'warm amber firefly glints' },
    details: ['even low-contrast faceted ripples', 'faint canopy reflections'], mood: 'hushed, mysterious',
  },
  {
    id: 'woods-tree-a', name: 'Twisting forest tree', kind: 'prop', biome: 'whispering-woods', references: ['woods-tree-house', 'woods-mushroom'],
    silhouetteHook: 'a gnarled charcoal-bark trunk with a heavy sculpted low-poly canopy of deep pine-teal foliage', body: 'tall twisted tree, roots gripping the dark earth',
    materials: ['charcoal bark', 'pine-teal leaves'], colors: { main: 'deep pine-teal (#1e3b36)', secondary: 'charcoal-umber bark (#332722)', accent: 'warm amber firefly sparks' },
    details: ['a dark hollow in the trunk', 'two glowing amber fireflies'], mood: 'ancient, folkloric',
  },
  {
    id: 'woods-tree-b', name: 'Old leaning tree', kind: 'prop', biome: 'whispering-woods', references: ['woods-tree-house', 'woods-mushroom'],
    silhouetteHook: 'a leaning ancient tree with faceted dark forest boughs and glowing teal shelf-fungi on its trunk', body: 'stout gnarled trunk, layered low-poly leaf canopy',
    materials: ['bark', 'leaves', 'bioluminescent shelf-fungus'], colors: { main: 'deep forest slate-green (#244238)', secondary: 'dark umber bark (#362923)', accent: 'cyan-teal shelf mushrooms (#4de8d2)' },
    details: ['dark moss on the roots', 'glowing shelf fungi'], mood: 'ancient, uncanny',
  },
  {
    id: 'woods-rock', name: 'Mossy boulder', kind: 'prop', biome: 'whispering-woods', references: ['woods-tree-house'],
    silhouetteHook: 'a carved low-poly dark slate boulder cloaked in pine-teal moss with a dark fern', body: 'low wide faceted boulder',
    materials: ['dark slate', 'moss'], colors: { main: 'charcoal-slate (#2f3640)', secondary: 'deep pine-teal moss (#24473e)', accent: 'faint amber spore speck' },
    details: ['chipped stone bevels', 'a dark fern'], mood: 'hushed, ancient',
  },
  // Sunlit Shore
  {
    id: 'shore-sea', name: 'Shallow sea water', kind: 'tile', biome: 'sunlit-shore',
    silhouetteHook: 'deep nocturnal teal-indigo sea water with bioluminescent cyan ripple glints', body: OPEN_WATER, centerCrop: 0.5, water: true,
    materials: ['abyssal sea water'], colors: { main: 'deep abyssal teal (#183b4a)', secondary: 'midnight ocean slate (#1f2d42)', accent: 'bioluminescent cyan glints (#5ef2e4)' },
    details: ['even low-contrast faceted wave planes'], mood: 'nocturnal, oceanic, luminous',
  },
  {
    id: 'shore-palm-a', name: 'Leaning palm', kind: 'prop', biome: 'sunlit-shore', references: ['shore-lighthouse', 'shore-crab-knight'],
    silhouetteHook: 'a wind-bent dark driftwood palm with sculpted deep sea-teal fronds and barnacles at its base', body: 'tall curved ringed trunk, faceted storm-blown frond crown',
    materials: ['weathered dark palm bark', 'sea-teal fronds', 'barnacles'], colors: { main: 'deep sea-pine green (#234742)', secondary: 'charcoal driftwood trunk (#3b3532)', accent: 'bioluminescent cyan barnacle glint (#5ef2e4)' },
    details: ['dark sea coconuts', 'encrusted pale barnacles at the root'], mood: 'windswept, nocturnal',
  },
  {
    id: 'shore-palm-b', name: 'Short palm', kind: 'prop', biome: 'sunlit-shore', references: ['shore-lighthouse', 'shore-crab-knight'],
    silhouetteHook: 'a stout storm-weathered coastal palm with a broad umbrella of dark slate-green fronds', body: 'short ringed driftwood trunk, heavy faceted fronds',
    materials: ['palm bark', 'fronds'], colors: { main: 'dark kelp-teal (#284d48)', secondary: 'weathered ash-brown trunk (#453e38)', accent: 'muted crimson sea-pod' },
    details: ['dark sea-pods under the crown'], mood: 'weathered, coastal',
  },
  {
    id: 'shore-rock', name: 'Shore rock', kind: 'prop', biome: 'sunlit-shore', references: ['shore-lighthouse'],
    silhouetteHook: 'a wet volcanic basalt sea-boulder encrusted with pale pearl barnacles and glowing tidepool kelp', body: 'low wide angular basalt boulder',
    materials: ['volcanic basalt', 'barnacles', 'kelp'], colors: { main: 'wet charcoal basalt (#262c38)', secondary: 'pale pearl barnacles (#bfb8a8)', accent: 'bioluminescent cyan tide-kelp (#5ef2e4)' },
    details: ['pale barnacle clusters', 'dark wet sea-wrack'], mood: 'coastal, ancient',
  },
  // Mirage Desert
  {
    id: 'desert-oasis', name: 'Oasis water', kind: 'tile', biome: 'mirage-desert',
    silhouetteHook: 'deep obsidian-jade oasis water with turquoise soul-fire shimmer', body: OPEN_WATER, centerCrop: 0.5, water: true,
    materials: ['sacred oasis water'], colors: { main: 'deep obsidian-jade (#183d3b)', secondary: 'abyssal teal (#142d33)', accent: 'turquoise soul-fire and tarnished gold glints (#4de8d2)' },
    details: ['even low-contrast faceted ripple planes'], mood: 'hushed, sacred, nocturnal',
  },
  {
    id: 'desert-cactus-a', name: 'Arm cactus', kind: 'prop', biome: 'mirage-desert', references: ['desert-ruin', 'desert-cactus-folk'],
    silhouetteHook: 'a tall ribbed twilight saguaro cactus with two raised arms and a luminous night-blooming flower', body: 'sculpted low-poly ribbed cactus',
    materials: ['dark cactus skin', 'night blossom'], colors: { main: 'deep olive-slate green (#2b4538)', secondary: 'dusty umber-green (#3b4f3a)', accent: 'luminous turquoise-and-amber night blossom (#4de8d2)' },
    details: ['pale bone spines'], mood: 'solemn, starlit',
  },
  {
    id: 'desert-cactus-b', name: 'Barrel cactus cluster', kind: 'prop', biome: 'mirage-desert', references: ['desert-ruin', 'desert-cactus-folk'],
    silhouetteHook: 'a cluster of three faceted dark barrel cacti with glowing amber night-buds', body: 'low cluster, wider than tall',
    materials: ['cactus'], colors: { main: 'deep sage-umber (#324a3b)', secondary: 'burnt ochre base (#6e482c)', accent: 'warm amber night-buds (#f2b84b)' },
    details: ['bone-pale spines', 'small glowing buds'], mood: 'ancient, arid',
  },
  {
    id: 'desert-rock', name: 'Obsidian & sandstone rock', kind: 'prop', biome: 'mirage-desert', references: ['desert-ruin'],
    silhouetteHook: 'a wind-sheared burnt-umber sandstone and black obsidian outcrop with a turquoise mineral vein', body: 'low wide faceted outcrop',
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
