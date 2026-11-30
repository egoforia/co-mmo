import type { TieredAsset } from './skill-anchors.ts';

// Frostpeak's and Mushroom Hollow's creatures and people (gather and craft
// plan, step 1), described in Style Bible v4 ("Twilight Mythic") and shipped
// with full low-poly isometric sprites (home-land-art.ts says at what size).

/** The two lands' creatures and people, each painted beside an approved anchor so it matches. */
export const HOME_LAND_ANCHORS: TieredAsset[] = [
  // Frostpeak
  {
    id: 'frostpeak-snow-hare', name: 'Snow Hare', kind: 'monster', biome: 'frostpeak', tier: 'small', references: ['woods-mushroom', 'zephyr-falcon'],
    silhouetteHook: 'a compact rime-silver mountain hare with long frost-tipped ears as tall as its body, mid-hop',
    body: 'faceted compact body, broad snowshoe hind paws, short puff tail, dark obsidian eyes', materials: ['rime-silver winter fur', 'frost'],
    colors: { main: 'weathered rime-silver (#c8d4e3)', secondary: 'storm-slate shadow facets (#4a586e)', accent: 'faint aurora-cyan ear tips (#6ef0d6)' },
    details: ['rime frost along its spine'], mood: 'wary, swift, alpine', extra: { threat: 'harmless', movement: 'hop' },
  },
  {
    id: 'frostpeak-crag-ram', name: 'Crag Ram', kind: 'monster', biome: 'frostpeak', tier: 'medium', references: ['woods-mushroom', 'shore-crab-knight'],
    silhouetteHook: 'a heavy storm-slate mountain ram with massive spiral basalt-and-rime horns lowered to charge',
    body: 'four sturdy cloven legs, shaggy dark storm-wool mantle, broad chest, iron-hard hooves', materials: ['storm-wool', 'ridged slate horn', 'rime'],
    colors: { main: 'dark storm-slate fleece (#424d5e)', secondary: 'charcoal-basalt horn (#2a313d)', accent: 'luminous aurora-cyan eyes (#6ef0d6)' },
    details: ['rime icicles in its beard', 'frosty breath wisp'], mood: 'territorial, fierce, stoic', extra: { threat: 'charges anyone who comes close', movement: 'trot' },
  },
  {
    id: 'frostpeak-ice-wisp', name: 'Ice Wisp', kind: 'monster', biome: 'frostpeak', tier: 'small', references: ['sanctum-lantern-moth'],
    silhouetteHook: 'a hovering polyhedral shard-heart of dark glacier ice wreathed in luminous aurora-cyan and rime-silver wisps',
    body: 'legless floating crystalline spirit as tall as a child, twin glowing cyan slit-eyes', materials: ['dark glacier ice', 'aurora light'],
    colors: { main: 'luminous aurora-cyan (#6ef0d6)', secondary: 'deep glacier indigo-slate (#22384f)', accent: 'rime-silver crystal sparks (#dce8f5)' },
    details: ['orbiting frost shards'], mood: 'uncanny, bitter, luminous', extra: { threat: 'dangerous at night', movement: 'drift' },
  },
  {
    id: 'frostpeak-hoarfrost-roc', name: 'Hoarfrost Roc', kind: 'monster', biome: 'frostpeak', tier: 'colossal', references: ['zephyr-falcon', 'desert-sand-wyrm'],
    silhouetteHook: 'a colossal storm-and-rime raptor sovereign with jagged frost-crusted wings half spread and a tarnished silver talon-band',
    body: 'hooked obsidian-and-gold beak, massive scuted talons, swept icy crest plumes, layered low-poly pinions', materials: ['rime-crusted feathers', 'glacier ice', 'tarnished silver'],
    colors: { main: 'weathered rime-silver (#b8c6d8)', secondary: 'deep storm-slate pinions (#2d3a4d)', accent: 'piercing amber-gold eyes (#ffb35c) and aurora-cyan wing-ice (#6ef0d6)' },
    details: ['glacier icicles along the primary feathers', 'ancient First Watch silver leg-band'], mood: 'monumental, ancient, sovereign', extra: { threat: 'a boss, very dangerous', movement: 'stalks and beats its wings' },
  },
  {
    id: 'frostpeak-ysolde', name: 'Ysolde', kind: 'npc', biome: 'frostpeak', references: ['zephyr-falcon'],
    silhouetteHook: 'an elder Zephyr Falcon matron wrapped in a storm-slate felt mantle, leaning on a carved staff crowned with an aurora-plume',
    body: 'tall lean falconfolk elder, silver-barred slate feathers, aquiline beak, keen amber eyes, clawed talons', materials: ['storm-slate felt', 'rime-wool', 'carved cedar'],
    colors: { main: 'deep storm-slate felt (#344254)', secondary: 'weathered bone-wool trim (#c8c0b4)', accent: 'amber eyes (#ffb35c) and aurora-cyan beads (#6ef0d6)' },
    details: ['strand of glacier-glass prayer beads', 'rime dust on her mantle'], mood: 'watchful, solemn, sanctuary-warm', extra: { role: 'Falcon elder of Frostpeak' },
  },
  {
    id: 'frostpeak-rime-stalker', name: 'Rime Stalker', kind: 'monster', biome: 'frostpeak', tier: 'medium', references: ['zephyr-falcon', 'woods-thorn-wolf'],
    silhouetteHook: 'a gaunt quadrupedal predator of dark glacier crystal and razor rime-shards prowling low to the crags',
    body: 'four digitigrade crystal legs with ice-talon claws, serrated dorsal ice-crest, glowing aurora-cyan slit eyes', materials: ['glacier crystal', 'storm-slate permafrost'],
    colors: { main: 'deep glacier slate-blue (#294259)', secondary: 'abyssal indigo ice (#1b283b)', accent: 'luminous aurora-cyan spine and eyes (#6ef0d6)' },
    details: ['faceted crystalline whip-tail'], mood: 'predatory, silent, uncanny', extra: { threat: 'fast and strikes from shadows', movement: 'prowl' },
  },
  {
    id: 'frostpeak-deep-matriarch', name: 'Deep Crag Matriarch', kind: 'monster', biome: 'frostpeak', tier: 'high', references: ['frostpeak-crag-ram'],
    silhouetteHook: 'a hulking subterranean crag-ram matriarch with sweeping silver-veined obsidian horns and stone-matted wool',
    body: 'massive armored shoulders, heavy stone-dreadlock fleece, iron-slate cloven hooves', materials: ['stone-wool', 'silver-veined horn', 'cavern crystal'],
    colors: { main: 'charcoal cavern-slate wool (#2c3240)', secondary: 'tarnished rime-silver horn veins (#b8c4d4)', accent: 'burning amber eyes (#ffb35c) and cyan crystal clusters' },
    details: ['glowing cavern crystals fused into her horns'], mood: 'ancient, subterranean, formidable', extra: { threat: 'subterranean brute', movement: 'heavy charge' },
  },
  {
    id: 'frostpeak-kaen', name: 'Talon-Mason Kaen', kind: 'npc', biome: 'frostpeak', references: ['zephyr-falcon'],
    silhouetteHook: 'a broad-shouldered Falconfolk master mason in a smoked-leather apron wielding a cold-silver chisel and stone mallet',
    body: 'sturdy raptor beastfolk artisan, stone-dusted slate pinions, aquiline beak, scuted talons', materials: ['smoked oxhide apron', 'cold-forged silver steel', 'storm-slate'],
    colors: { main: 'smoked walnut leather (#4a3528)', secondary: 'rime-dusted storm-slate feathers (#465466)', accent: 'gleaming silver-steel chisel (#d4e0ed) and falcon-gold eye' },
    details: ['belt pouch of carving irons', 'stone dust on wing-tips'], mood: 'stoic, exact, steadfast', extra: { role: 'Master mason of Whiteledge' },
  },
  {
    id: 'frostpeak-kip', name: 'Kip the Spelunker', kind: 'npc', biome: 'frostpeak', references: ['zephyr-falcon'],
    silhouetteHook: 'a nimble young Falconfolk cave-delver in a strapped climbing harness with brass forehead-goggles and a glowing frost-lantern',
    body: 'lean raptor scout, coiled hemp rope across chest, iron crampons on talons', materials: ['oiled leather', 'tarnished brass', 'hemp rope'],
    colors: { main: 'burnt umber climbing leather (#5c3a28)', secondary: 'dark slate plumage (#364252)', accent: 'warm amber-and-cyan frost-lantern (#6ef0d6)' },
    details: ['iron delve-pick slung behind', 'brass goggles on brow'], mood: 'keen, daring, alert', extra: { role: 'Cave explorer and delve guide' },
  },
  {
    id: 'frostpeak-sula', name: 'Sula the Feather-Weaver', kind: 'npc', biome: 'frostpeak', references: ['zephyr-falcon'],
    silhouetteHook: 'a poised Falconfolk master weaver draped in a twilight-indigo and rime-wool plume mantle, holding a carved bone shuttle',
    body: 'slender raptor artisan, brass spectacles on silk cord, layered pinion sleeves', materials: ['dyed alpine wool', 'woven plumes', 'carved bone'],
    colors: { main: 'twilight indigo-slate wool (#2e3b54)', secondary: 'smoked bone-fleece (#c8c0b4)', accent: 'tarnished gold silk embroidery (#d9a441)' },
    details: ['dyed yarn skeins at her sash', 'silver quill-pins'], mood: 'focused, poised, sanctuary-warm', extra: { role: 'Master weaver of Mount Zephyr' },
  },
  {
    id: 'frostpeak-aurius', name: 'Elder Aurius the Keen', kind: 'npc', biome: 'frostpeak', references: ['zephyr-falcon'],
    silhouetteHook: 'a regal Falconfolk high councilor bearing a tall staff crowned with a tarnished-brass celestial astrolabe',
    body: 'silver-crested raptor elder, deep midnight-slate hooded First Watch mantle, scuted talons', materials: ['midnight wool', 'tarnished brass', 'aurora glass'],
    colors: { main: 'midnight astral-slate (#222c42)', secondary: 'tarnished antique brass (#b88b3c)', accent: 'rime-silver crest and aurora-cyan astrolabe core (#6ef0d6)' },
    details: ['star-chart embroidery along the hem', 'flowing wind-ribbons on the staff'], mood: 'sovereign, vigilant, ancient', extra: { role: 'High council elder of the Eyrie' },
  },
  {
    id: 'frostpeak-vail', name: 'Watcher Vail', kind: 'npc', biome: 'frostpeak', references: ['zephyr-falcon'],
    silhouetteHook: 'a wind-scoured Falconfolk precipice sentry in a rime-frosted storm-cloak gripping a recurved horn longbow',
    body: 'lean raptor sentinel, ruffled storm-grey pinions, piercing amber eyes, quiver of roc-fletched arrows', materials: ['wind-hardened storm wool', 'horn-and-yew bow', 'silver watch-band'],
    colors: { main: 'charcoal storm-slate (#2d3847)', secondary: 'rime-silver cloak frost (#b4c2d4)', accent: 'piercing amber eyes (#ffb35c)' },
    details: ['silver First Watch arm-ring', 'roc-feathered arrows'], mood: 'solitary, unwavering, vigilant', extra: { role: 'Sentinel of the Crown' },
  },
  // Mushroom Hollow
  {
    id: 'hollow-spore-puff', name: 'Spore Puff', kind: 'monster', biome: 'mushroom-hollow', tier: 'small', references: ['woods-mushroom'],
    silhouetteHook: 'a plump velvet-plum puffball fungus on stubby root-feet exhaling a wisp of glowing cyan spores',
    body: 'faceted round fungal body, two short root-legs, gleaming cyan-dot eyes', materials: ['velvet puffball rind', 'bioluminescent spores'],
    colors: { main: 'deep bruised plum (#4a2e54)', secondary: 'dark velvet-indigo (#2b1e38)', accent: 'luminous cyan spore cloud (#5cf2e8)' },
    details: ['drifting cyan spore motes'], mood: 'uncanny, hushed, skittish', extra: { threat: 'harmless', movement: 'waddle' },
  },
  {
    id: 'hollow-glowcap-beetle', name: 'Glowcap Beetle', kind: 'monster', biome: 'mushroom-hollow', tier: 'small', references: ['desert-scarab', 'woods-mushroom'],
    silhouetteHook: 'an armoured cavern beetle with a luminous cerise-and-cyan fungal cap sprouting from its obsidian-violet carapace',
    body: 'six serrated chitin legs, faceted dark shell, curved horn, symbiotic bioluminescent mushroom cap', materials: ['obsidian-violet chitin', 'bioluminescent fungus'],
    colors: { main: 'abyssal indigo-violet chitin (#261e3d)', secondary: 'deep cerise-crimson fungal cap (#9e2b5c)', accent: 'vivid cyan bioluminescent spots (#5cf2e8)' },
    details: ['glowing gill-veins under the cap'], mood: 'chittering, uncanny, territorial', extra: { threat: 'dangerous in swarms', movement: 'scuttle' },
  },
  {
    id: 'hollow-mycelid', name: 'Mycelid Stalker', kind: 'monster', biome: 'mushroom-hollow', tier: 'high', references: ['woods-bark-golem', 'woods-mushroom'],
    silhouetteHook: 'a gaunt towering revenant woven of smoked-bone mycelium cords crowned with a cracked dark-indigo fungal cap',
    body: 'long braided-hyphae limbs, hollow rib-weave, two piercing cyan spore-eyes under the cap brim', materials: ['braided mycelium cords', 'cavern fungus'],
    colors: { main: 'smoked bone-ash hyphae (#a8a096)', secondary: 'deep velvet-indigo cap (#2e2042)', accent: 'piercing cyan eyes and vein-glow (#5cf2e8)' },
    details: ['trailing root-threads at its talons'], mood: 'silent, eerie, relentless', extra: { threat: 'strikes anyone in its way', movement: 'long slow strides' },
  },
  {
    id: 'hollow-rootless-king', name: 'Rootless King', kind: 'monster', biome: 'mushroom-hollow', tier: 'colossal', references: ['woods-mushroom', 'woods-bark-golem'],
    silhouetteHook: 'a colossal ancient fungal sovereign with a shattered crimson-plum cap, a jagged crown of shelf-fungi, and glowing cyan fissures',
    body: 'massive braided-stalk torso, heavy root-club arms, tangled root-tendril legs, tragic glowing eyes beneath the broken cap', materials: ['ancient fungal flesh', 'petrified shelf-fungus', 'mycelium roots'],
    colors: { main: 'deep oxblood-crimson cap (#78223c)', secondary: 'smoked bone-umber stalk (#8c8275)', accent: 'vivid cyan wishstuff-spore fissures (#5cf2e8)' },
    details: ['crown of tiered shelf-fungi', 'drifting cyan spore-ash'], mood: 'tragic, wrathful, monumental', extra: { threat: 'a boss, very dangerous', movement: 'lumbers' },
  },
  {
    id: 'hollow-mother-morel', name: 'Mother Morel', kind: 'npc', biome: 'mushroom-hollow', references: ['sylvan-cervid'],
    silhouetteHook: 'a stooped Sylvan Cervid elder whose branching velvet antlers sprout tiny glowing cyan mushrooms, carrying a woven spore-basket',
    body: 'ancient deerfolk wise-woman, 3.5 heads tall, dappled smoked-fawn fur, round brass spectacles, cloven hooves', materials: ['moss-dyed fungal cloth', 'wicker', 'velvet antler', 'brass'],
    colors: { main: 'deep moss-umber robe (#38332a)', secondary: 'bruised-plum mycelium shawl (#4a2e52)', accent: 'luminous cyan antler-mushrooms (#5cf2e8)' },
    details: ['round brass spectacles', 'glowing cyan caps in her wicker basket'], mood: 'ancient, gentle, uncanny-wise', extra: { role: 'Cervid elder of Mushroom Hollow' },
  },
];
