import type { KitAsset } from './kit.ts';
import type { AssetDescription } from './style.ts';

/**
 * The launch lands' new set pieces, creatures, people and treasures (shared
 * places.ts and lands.ts), and the plank bridge where roads cross water.
 * Each is painted beside an approved anchor of its land, so it matches.
 * Their gaps (an archway, between sails or limbs, a ring) let the key
 * colour show through, so it is cleared there too.
 */
export const LAND_ANCHORS: KitAsset[] = ([
  // Shared
  {
    id: 'bridge-planks', name: 'Plank bridge', kind: 'tile', biome: 'any', references: ['woods-path', 'sanctum-pond'],
    silhouetteHook: 'weathered smoked-oak bridge planks bound with forged iron rivets, seen from straight above', body: 'flat walkable deck of dark timber planks running left to right, filling the whole tile',
    materials: ['smoked oak', 'forged iron'], colors: { main: 'dark smoked walnut-umber (#3d2e24)', secondary: 'weathered pewter-oak (#4a423b)', accent: 'tarnished iron rivet heads' },
    details: ['recessed dark seams between planks', 'subtle carved wood facets'], mood: 'sturdy, weathered',
  },

  // The shared stash's chest (docs/stash.md), stood in any land's safe area by the world editor.
  {
    id: 'stash-chest', name: 'Stash chest', kind: 'set-piece', biome: 'any', references: ['sanctum-shrine'],
    silhouetteHook: 'a heavy smoked-oak reliquary chest bound in cold-forged iron straps with a tarnished brass lock and glowing cyan-gold Shrine sigil',
    body: 'long low 2x1 isometric carved chest knee high, lid closed', materials: ['smoked oak', 'forged iron', 'tarnished brass'],
    colors: { main: 'dark smoked oak (#3b2c22)', secondary: 'cold-forged iron straps (#2b303d)', accent: 'tarnished brass lock and cyan-gold Wishstuff keyhole glow' }, details: ['glowing sigil on the lid', 'bevelled iron corners'], mood: 'warded, trusted',
  },

  // The Sanctum
  {
    id: 'sanctum-standing-stones', name: 'Ring of standing stones', kind: 'set-piece', biome: 'sanctum', references: ['sanctum-shrine'],
    silhouetteHook: 'a half-ring of tall weathered obsidian-slate megaliths etched with glowing cyan-teal and violet runes, one cracked lintel resting across two stones',
    body: 'five faceted dark stone monoliths twice a person\'s height on a 4x2 isometric arc, no ground floor slab',
    materials: ['obsidian slate', 'dark moss', 'wishstuff rune inlay'],
    colors: { main: 'charcoal obsidian-slate (#2d3342)', secondary: 'weathered bone-grey lichen and dark moss', accent: 'vivid cyan-teal (#64f0df) and violet rune inlays' },
    details: ['chipped low-poly stone bevels', 'dark moss at the stone bases'], mood: 'ancient, solemn, arcane',
  },
  {
    id: 'sanctum-fountain', name: 'Fountain of the Pilgrims', kind: 'set-piece', biome: 'sanctum', references: ['sanctum-shrine'],
    silhouetteHook: 'a carved dark obsidian-slate and bone-limestone basin centred on a hooded Barn-Owl beastfolk pilgrim statue pouring shimmering cyan-tinted water from a brass vessel',
    body: 'octagonal 2x1 isometric stone basin with bone-ivory coping rim, central Strigid barn-owl cleric statue with heart-shaped owl facial disc, beak and feathered cowl (zero human features)',
    materials: ['obsidian slate', 'weathered bone-ivory stone', 'tarnished brass', 'sacred water'],
    colors: { main: 'dark obsidian-slate (#2d3342) and bone-ivory (#d6cbb5)', secondary: 'deep abyssal teal water (#1f3d4d)', accent: 'tarnished brass ewer and cyan wishstuff water shimmer (#64f0df)' },
    details: ['heart-shaped owl facial disc under a pointed monastic hood', 'a few dusk-rose petals on the dark water'], mood: 'reverent, hushed, sacred',
  },
  {
    id: 'sanctum-bell-tower', name: 'Old bell tower', kind: 'set-piece', biome: 'sanctum', references: ['sanctum-shrine'],
    silhouetteHook: 'a tall slender ruined gothic belfry of dark obsidian-slate and bone-ivory stone with a great verdigris-patinated bronze bell and warm amber lantern in its open arch',
    body: 'square 2x2 isometric gothic stone tower five people tall, weathered battlements crumbling at one corner, pointed lancet arch',
    materials: ['obsidian slate', 'bone-ivory trim', 'patinated bronze', 'dark ivy'],
    colors: { main: 'weathered obsidian-slate (#2c3140)', secondary: 'carved bone-ivory arch trim (#d0c5ae) and verdigris bronze bell', accent: 'warm amber lantern core (#ffb35c)' },
    details: ['dark creeping ivy on the buttresses', 'oxidized bronze memory-bell hanging in the open belfry'], mood: 'elegiac, solemn, sacred',
  },
  {
    id: 'sanctum-lantern-moth', name: 'Lantern Moth', kind: 'monster', biome: 'sanctum', references: ['sanctum-pilgrim'],
    silhouetteHook: 'a dusk-winged sanctuary moth as large as a lynx whose faceted abdomen glows like a warm amber-and-cyan reliquary lantern',
    body: 'velvet-slate thorax, four wide scalloped moth wings with lunar eyespots, feathery antennae, dark compound eyes', materials: ['velvet wing-scales', 'wishstuff dust'],
    colors: { main: 'smoked bone-ash (#b8b0a4)', secondary: 'twilight indigo-plum wings (#3d3454)', accent: 'warm amber-gold lantern belly glow (#ffb35c)' }, details: ['faint luminous dust drifting from the wing-tips'], mood: 'hushed, uncanny, gentle', extra: { threat: 'harmless', movement: 'flutter' },
  },
  {
    id: 'sanctum-antler-warden', name: 'Ossuary Antler-Warden', kind: 'monster', biome: 'sanctum', references: ['desert-mummy-guard'],
    silhouetteHook: 'an undead antlered stag-folk bone warden with a tall branching antler crown, a tattered cathedral tabard and a cracked silver lantern-mace',
    body: 'skeletal deer beastfolk crypt guardian, 4 heads tall, long stag skull, bones wired together with tarnished silver, digitigrade hooved legs',
    materials: ['weathered bone', 'tarnished silver wire', 'moth-eaten oxblood tabard', 'forged iron'],
    colors: { main: 'weathered bone-ivory (#cbbfa8)', secondary: 'oxblood tabard and tarnished silver (#6e2a2e)', accent: 'cold cyan Hush-light in the eye sockets (#64f0df)' },
    details: ['a small cracked bell hanging from one antler', 'cloven bone hooves'], mood: 'silent, watchful, relentless', extra: { threat: 'normal', movement: 'stiff patrol' },
  },
  {
    id: 'sanctum-bell-keeper', name: 'Brother Tolle', kind: 'npc', biome: 'sanctum', references: ['sanctum-pilgrim'],
    silhouetteHook: 'a stout Stone-Badger monk with bold black-and-bone head stripes cradling a patinated verdigris-bronze temple bell',
    body: 'Meles badger-folk monk, 3.5 heads tall, broad striped badger snout, rounded badger ears, heavy clawed paws',
    materials: ['smoked walnut wool', 'hemp rope', 'patinated bronze', 'forged iron'],
    colors: { main: 'smoked walnut-umber (#423328)', secondary: 'bone-white and charcoal badger stripes', accent: 'verdigris-patinated bronze bell (#4ca38d)' },
    details: ['iron belfry key on his rope belt', 'clawed badger feet'], mood: 'solemn, steadfast, gentle', extra: { role: 'temple bell keeper' },
  },

  // Whispering Woods
  {
    id: 'woods-fairy-ring', name: 'Fairy ring', kind: 'set-piece', biome: 'whispering-woods', references: ['woods-tree-a'],
    silhouetteHook: 'a wide ring of tall faceted bioluminescent cyan-teal and dusk-crimson spore mushrooms standing in a circle',
    body: 'low wide oval ring of about ten sculpted low-poly mushrooms with plain faceted teal caps, much wider than it is tall, knee-to-waist high, every stem standing free, the middle of the ring empty; no disc, plinth, soil or moss carpet joining them', materials: ['bioluminescent mushroom', 'dark pine moss', 'spore light'],
    colors: { main: 'deep pine-teal (#1f4742) and cyan-teal caps (#4de8d2)', secondary: 'dusk-crimson gills (#8f2f42)', accent: 'warm amber firefly spores (#ffb35c)' }, details: ['a small tuft of pine moss at the foot of each stem'], mood: 'uncanny, folkloric, hushed',
  },
  {
    id: 'woods-fallen-giant', name: 'Fallen giant tree', kind: 'set-piece', biome: 'whispering-woods', references: ['woods-tree-a'],
    silhouetteHook: 'an enormous fallen hollow charcoal-bark trunk cloaked in pine-teal moss, wide enough to walk inside',
    body: 'very long and wide faceted log lying left to right, torn buttress roots at one end', materials: ['charcoal bark', 'pine-teal moss', 'dark ferns'],
    colors: { main: 'charcoal-umber bark (#332620)', secondary: 'deep pine-teal moss (#1e423a)', accent: 'oxblood-russet shelf fungi and cyan spore glints' }, details: ['dark ferns along the spine', 'hollow opening at one end, dark umber inside'], mood: 'ancient, hushed, monumental',
  },
  {
    id: 'woods-castle-gate', name: 'Mossgate ruin', kind: 'set-piece', biome: 'whispering-woods', references: ['woods-tree-house'],
    silhouetteHook: 'a ruined gothic dark-slate gatehouse arch strangled by ancient charcoal tree roots and lit by a rusted iron lantern',
    body: 'broad cyclopean stone lancet arch with two broken bastion towers, four people tall', materials: ['charcoal-green bastion stone', 'ancient roots', 'forged iron', 'moss'],
    colors: { main: 'dark moss-slate stone (#323c3a)', secondary: 'charcoal-umber roots (#332620)', accent: 'warm amber lantern (#ffb35c) and cyan crack-spores (#4de8d2)' }, details: ['broken forged-iron portcullis teeth', 'bioluminescent shelf-fungi in the mortar cracks'], mood: 'forgotten, solemn, grand',
  },
  {
    id: 'woods-thorn-wolf', name: 'Thorn Wolf', kind: 'monster', biome: 'whispering-woods', references: ['woods-mushroom'],
    silhouetteHook: 'a gaunt charcoal-slate forest wolf with a jagged spine-mane of blackthorn briars and glowing amber eyes',
    body: 'four sinewy legs, long snarling muzzle, luminous amber eyes, briar-wrapped tail', materials: ['coarse slate fur', 'blackthorn vines'],
    colors: { main: 'charcoal storm-slate (#363e4a)', secondary: 'deep pine-briar (#1e382e)', accent: 'piercing amber eyes (#ffb35c) and oxblood berries' }, details: ['blood-red nightshade berries tangled in the thorns'], mood: 'predatory, uncanny, wild', extra: { threat: 'dangerous in packs', movement: 'lope' },
  },
  {
    id: 'woods-bark-golem', name: 'Bark Golem', kind: 'monster', biome: 'whispering-woods', references: ['woods-mushroom'],
    silhouetteHook: 'a towering warden of charred ironwood bark and knotted roots with a burning amber sap-heart in its ribcage',
    body: 'broad hulking torso, long stone-knuckled root arms, heavy pillar legs, glowing amber eye-slits', materials: ['charcoal bark', 'pine-teal moss', 'obsidian slate'],
    colors: { main: 'charred walnut-umber bark (#332620)', secondary: 'deep pine-teal moss (#1e423a)', accent: 'burning amber heartwood core (#ffb35c)' }, details: ['carved ward-runes in the shoulder bark'], mood: 'ancient, solemn, mighty', extra: { threat: 'tough guardian', movement: 'heavy stomp' },
  },
  {
    id: 'woods-old-knight', name: 'Sir Alder', kind: 'npc', biome: 'whispering-woods', references: ['woods-herbalist'],
    silhouetteHook: 'a scarred silver-muzzled Iron-Hound veteran knight in dented mossy-steel plate with a tattered pine-green cloak',
    body: 'Canid wolfhound beastfolk knight, 4 heads tall, hound ears and scarred grey muzzle, plumed helm tucked under one arm',
    materials: ['moss-patinated steel', 'tattered wool cloak', 'tarnished brass'],
    colors: { main: 'mossy dark steel (#4a5850)', secondary: 'deep pine-green (#234236)', accent: 'tarnished brass oak-leaf crest (#c89b48)' },
    details: ['oak-leaf crest on the breastplate', 'digitigrade armored greaves'], mood: 'vigilant, weary, noble', extra: { role: 'last knight of Mossgate' },
  },

  // Sunlit Shore
  {
    id: 'shore-shipwreck', name: 'Shipwreck', kind: 'set-piece', biome: 'sunlit-shore', references: ['shore-lighthouse'],
    silhouetteHook: 'a shattered dark-timber galleon hull tilted on its side with snapped masts, tattered storm-canvas sails, and a glowing stern lantern',
    body: 'long smoked-oak hull heeled on its side, wide and low, iron ribs exposed', materials: ['charred shipwreck timber', 'weathered canvas', 'tarred rope', 'barnacles'],
    colors: { main: 'smoked driftwood-umber (#382e28)', secondary: 'weathered bone-grey torn canvas (#9c968c)', accent: 'oxblood pennant (#7a222c) and cyan barnacle bioluminescence (#5ef2e4)' }, details: ['pale barnacle clusters along the keel', 'tarnished brass stern lantern', 'no pink or purple anywhere'], mood: 'haunted, brine-soaked, ancient',
  },
  {
    id: 'shore-giant-shell', name: 'Giant spiral shell', kind: 'set-piece', biome: 'sunlit-shore', references: ['shore-palm-a'],
    silhouetteHook: 'a colossal abyssal nacre sea-snail shell as big as a cottage, lying on its side, one big round flat coil like a nautilus, encrusted with dark basalt barnacles and cyan sea-glow',
    body: 'wide faceted round coil, wider than it is tall, resting low, with its chambered aperture at the lower right facing the viewer', materials: ['abyssal mother-of-pearl', 'crimson coral', 'barnacles'],
    colors: { main: 'dark slate-blue nacre (#3f4c63) and deep crimson coral (#7d2b3b)', secondary: 'weathered bone-pearl lip (#c8c0b4)', accent: 'bioluminescent cyan inner chamber shimmer (#5ef2e4)' }, details: ['barnacle ridges along the whorls', 'dark kelp fronds'], mood: 'ancient, oceanic, wondrous',
  },
  {
    id: 'shore-tide-shrine', name: 'Tide shrine', kind: 'set-piece', biome: 'sunlit-shore', references: ['shore-lighthouse', 'sanctum-shrine'],
    silhouetteHook: 'a carved dark volcanic-basalt and pale whalebone shrine cradling a luminous cyan-teal sea-glass orb in a sculpted wave',
    body: 'slender gothic-coastal reliquary cairn about two people tall', materials: ['volcanic basalt', 'weathered whalebone', 'sea glass', 'tarred rope'],
    colors: { main: 'wet charcoal basalt (#283040) and pale bone-stone (#cfc6b4)', secondary: 'deep abyssal teal wave carving (#1f4652)', accent: 'luminous cyan sea-glass orb (#5ef2e4) and crimson coral votives' }, details: ['barnacles and pearl offerings at the base'], mood: 'solemn, sacred, tidal',
  },
  {
    id: 'shore-gull-raider', name: 'Gull Raider', kind: 'monster', biome: 'sunlit-shore', references: ['shore-crab-knight'],
    silhouetteHook: 'a scarred storm-petrel sea-raider wearing a tattered oxblood bandana and iron eye-patch',
    body: 'sinewy coastal seabird on webbed talons, ragged slate wings half spread, hooked bone beak', materials: ['storm feathers', 'salt-stained cloth', 'tarnished brass'],
    colors: { main: 'dark storm-slate (#3b4454)', secondary: 'weathered bone-ash plumage (#b5aea2)', accent: 'oxblood crimson bandana (#82222c) and tarnished gold coin' }, details: ['a stolen tarnished gold coin clamped in its beak'], mood: 'voracious, salt-bitten, bold', extra: { threat: 'normal, in flocks', movement: 'hop and flap' },
  },
  {
    id: 'shore-hermit-crab', name: 'Hermit Crab', kind: 'monster', biome: 'sunlit-shore', references: ['shore-crab-knight'],
    silhouetteHook: 'a cautious reef crab peering from an oversized barnacled abyssal-nacre spiral shell',
    body: 'compact rust-crimson crab, heavy faceted spiral shell on its back, luminous cyan eye-stalks', materials: ['abyssal shell', 'chitin', 'kelp'],
    colors: { main: 'deep sea-slate shell (#2a4852)', secondary: 'burnt rust-coral chitin (#8f3b2e)', accent: 'bioluminescent cyan eye-stalks (#5ef2e4)' }, details: ['wet dark kelp draped over the whorls'], mood: 'watchful, uncanny, scuttling', extra: { threat: 'harmless', movement: 'scuttle sideways' },
  },
  {
    id: 'shore-drowned-deckhand', name: 'Brine-Corsair', kind: 'monster', biome: 'sunlit-shore', references: ['shore-crab-knight'],
    silhouetteHook: 'an undead abyssal anglerfish corsair with a glowing cyan brow-lure, barnacled tricorn hat, and rusted iron boat hook',
    body: 'hunched deep-sea fishfolk undead sailor, 3.5 heads tall, jagged maw, webbed clawed feet, rotting kelp-and-rope coat',
    materials: ['abyssal scales', 'rotting kelp', 'tarred rope', 'rusted iron'],
    colors: { main: 'abyssal slate-teal (#28464c)', secondary: 'charcoal shipwreck cloth (#262d2a)', accent: 'bioluminescent cyan lure and eye (#5ef2e4)' },
    details: ['encrusted pale barnacles on the coat', 'knotted ship rope across the chest'], mood: 'haunted, brine-soaked, relentless', extra: { threat: 'normal', movement: 'shamble' },
  },
  {
    id: 'shore-sea-queen', name: 'Queen Nerissa', kind: 'npc', biome: 'sunlit-shore', references: ['shore-trader'],
    silhouetteHook: 'an Abyssal Coral Leviathan sovereign with swept bioluminescent fin-ears and a tall crown of crimson coral and black obsidian',
    body: 'non-human aquatic Leviathan-folk queen, 4 heads tall, iridescent teal scales, flowing midnight-nacre scale gown',
    materials: ['abyssal nacre scales', 'crimson coral', 'black obsidian', 'glowing pearls'],
    colors: { main: 'midnight abyssal teal (#183b46)', secondary: 'iridescent mother-of-pearl (#d4d0dc)', accent: 'crimson coral crown (#9e2b3e) and cyan pearls (#5ef2e4)' },
    details: ['draped strands of glowing cyan pearls', 'bioluminescent gill-frills'], mood: 'ancient, sovereign, fathomless', extra: { role: 'queen of the Coral Palace' },
  },

  // Mirage Desert
  {
    id: 'desert-pyramid', name: 'Pyramid of the Sun King', kind: 'set-piece', biome: 'mirage-desert', references: ['desert-ruin'],
    silhouetteHook: 'a monumental stepped pyramid of burnt-umber sandstone and black obsidian crowned with a tarnished-gold and turquoise soul-fire capstone',
    body: 'wide stepped pyramid on a 5x5 isometric base, jackal-flanked dark tomb portal at its foot', materials: ['burnt sandstone', 'black obsidian', 'tarnished gold', 'turquoise soul-stone'],
    colors: { main: 'burnt umber-ochre sandstone (#784d30)', secondary: 'faceted black obsidian tiers (#26222c)', accent: 'tarnished antique gold capstone (#d49b38) and turquoise soul-fire (#4de8d2)' }, details: ['carved jackal sentinel statues flanking the portal', 'drifted umber sand along the lower steps'], mood: 'monumental, ancient, solemn',
  },
  {
    id: 'desert-obelisk', name: 'Sun obelisk', kind: 'set-piece', biome: 'mirage-desert', references: ['desert-pyramid'],
    silhouetteHook: 'a tall needle obelisk of scorched oxblood granite and black obsidian etched with glowing turquoise hieroglyphs and a tarnished-gold pyramidion',
    body: 'slender four-sided monolith six people tall on a stepped dark stone plinth', materials: ['scorched oxblood granite', 'black obsidian', 'tarnished gold'],
    colors: { main: 'scorched oxblood-sienna granite (#5e312b)', secondary: 'black obsidian base (#26222c)', accent: 'tarnished gold tip (#d49b38) and turquoise rune inlays (#4de8d2)' }, details: ['chipped low-poly stone facets', 'umber sand drifted at the plinth'], mood: 'ancient, starlit, solemn',
  },
  {
    id: 'desert-wyrm-bones', name: 'Wyrm bones', kind: 'set-piece', biome: 'mirage-desert', references: ['desert-ruin'],
    silhouetteHook: 'the colossal weathered bone-ivory ribcage and horned skull of an ancient sand leviathan lying in one long curve',
    body: 'long arc of towering faceted ribs and a horned wyrm skull, the bones alone with nothing between or under them', materials: ['weathered leviathan bone', 'obsidian grit', 'soul-crystal'],
    colors: { main: 'weathered smoked bone-ivory (#c9bfa8)', secondary: 'burnt umber shadow facets (#5c3c28)', accent: 'luminous turquoise soul-crystals (#4de8d2) growing inside the ribs' }, details: ['chipped, weathered bone ends', 'every rib the same pale ivory from the spine to its tip, no pink or purple on the bones'], mood: 'elegiac, eerie, awe-inspiring',
  },
  {
    id: 'desert-dune-jackal', name: 'Dune Jackal', kind: 'monster', biome: 'mirage-desert', references: ['desert-scarab'],
    silhouetteHook: 'a gaunt twilight-ochre tomb jackal with tall black-tipped ears and a turquoise soul-stone collar',
    body: 'four long sinewy legs, lean ribcage, narrow snarling muzzle, glowing amber eyes', materials: ['scorched fur', 'obsidian & turquoise beads', 'tarnished gold'],
    colors: { main: 'burnt ochre-umber (#825432)', secondary: 'charcoal-black spine mane (#262228)', accent: 'luminous turquoise collar (#4de8d2) and amber eyes' }, details: ['tarnished gold tomb-ring in one ear'], mood: 'prowling, haunted, hungry', extra: { threat: 'dangerous in packs', movement: 'lope' },
  },
  {
    id: 'desert-mummy-guard', name: 'Jackal Sentinel', kind: 'monster', biome: 'mirage-desert', references: ['desert-scarab'],
    silhouetteHook: 'a tall mummified jackal-folk sentinel wearing a tarnished-gold and black-obsidian jackal war-mask and holding a curved bronze spear',
    body: 'digitigrade jackal beastfolk tomb guardian, 4 heads tall, tall pointed jackal ears, wrapped in spiced umber linen bandages',
    materials: ['spiced ancient linen', 'tarnished gold', 'black obsidian', 'bronze'],
    colors: { main: 'spiced umber linen (#7a5638)', secondary: 'tarnished gold and black obsidian mask (#b88b3c)', accent: 'glowing turquoise soul-stone eyes (#4de8d2) and lapis sash' },
    details: ['digitigrade clawed jackal feet', 'no pink or purple anywhere'], mood: 'oath-bound, grim, relentless', extra: { threat: 'normal', movement: 'stiff march' },
  },
  {
    id: 'desert-sand-wyrm', name: 'Sand Wyrm', kind: 'monster', biome: 'mirage-desert', references: ['desert-scarab'],
    silhouetteHook: 'a colossal armoured bronze-and-obsidian dune wyrm erupting from twilight sand with a furnace-lit ring of fangs',
    body: 'thick faceted chitin segments, heavy horned head-plate, lower coils churning dark umber sand', materials: ['tarnished bronze chitin', 'black obsidian', 'furnace fire'],
    colors: { main: 'tarnished dark bronze (#7d582d)', secondary: 'faceted black obsidian plates (#26222c)', accent: 'molten amber-orange maw glow (#ff9d3b)' }, details: ['scorched sand spraying around its coils'], mood: 'terrifying, ancient, colossal', extra: { threat: 'very dangerous', movement: 'burrow and lunge' },
  },
  {
    id: 'desert-sultana', name: 'Sultana Zahra', kind: 'npc', biome: 'mirage-desert', references: ['desert-cactus-folk'],
    silhouetteHook: 'a regal Oasis Caracal sovereign with tall black-tufted lynx ears, obsidian-and-turquoise soul-stone collar, and oxblood-saffron silk robes',
    body: 'Felid caracal beastfolk ruler, 4 heads tall, sleek golden-ochre feline muzzle, amber eyes, curved feline tail',
    materials: ['burnt-saffron silk', 'black obsidian', 'tarnished gold', 'turquoise soul-stones'],
    colors: { main: 'burnt saffron-amber (#c46224)', secondary: 'deep oxblood crimson (#5c181e)', accent: 'turquoise soul-stone collar (#4de8d2) and gold bangles' },
    details: ['black ear-tufts', 'heavy gold wrist-bangles'], mood: 'regal, piercing, sanctuary-warm', extra: { role: 'ruler of the desert palace' },
  },

  // Treasures from the new creatures, shops and quests
  item('item-moth-dust', 'Moth Dust', 'a little glass vial of softly glowing golden powder', 'vial with a cork', ['glass', 'glowing dust'], { main: 'warm gold', secondary: 'clear glass', accent: 'lilac sparkle' }, 'material', 'sanctum-lantern-moth'),
  item('item-temple-lantern', 'Temple Lantern', 'a brass temple lantern with amber glass panes and a warm flame inside', 'lantern with a carrying ring on top', ['brass', 'amber glass'], { main: 'brass', secondary: 'amber glow', accent: 'violet tassel' }, 'off-hand light', 'item-tonic'),
  item('item-wolf-pelt', 'Thorn Wolf Pelt', 'a folded grey wolf pelt with little thorns along one edge', 'folded fur', ['fur', 'thorns'], { main: 'slate grey', secondary: 'pale grey', accent: 'bramble green thorns' }, 'material', 'woods-thorn-wolf'),
  item('item-heartwood', 'Golem Heartwood', 'a knot of amber wood glowing from inside', 'chunk of wood', ['wood', 'amber light'], { main: 'bark brown', secondary: 'amber', accent: 'glow' }, 'material', 'woods-bark-golem'),
  item('item-golem-club', 'Golem Club', 'a heavy club made from a gnarled branch with moss and an amber knot', 'big club, handle at the bottom', ['wood', 'moss'], { main: 'dark bark brown', secondary: 'teal moss', accent: 'amber glow' }, 'weapon', 'woods-bark-golem'),
  item('item-gull-feather', 'Gull Feather', 'a long grey and white feather', 'single feather lying diagonally', ['feather'], { main: 'grey', secondary: 'white', accent: 'black tip' }, 'material', 'shore-gull-raider'),
  item('item-pearl', 'Pearl', 'a round shining pearl resting in an open little shell', 'small shell holding a pearl', ['pearl', 'shell'], { main: 'pearly white', secondary: 'pink shimmer', accent: 'sand' }, 'material', 'item-tonic'),
  item('item-coral-spear', 'Coral Spear', 'a spear with a shaft of driftwood and a sharp red coral head', 'long spear lying diagonally', ['coral', 'driftwood', 'rope'], { main: 'coral red', secondary: 'driftwood', accent: 'turquoise bead' }, 'weapon', 'item-crab-lance'),
  item('item-jackal-fang', 'Jackal Fang', 'a long curved fang on a turquoise cord', 'fang pendant', ['bone', 'cord'], { main: 'bone white', secondary: 'turquoise', accent: 'gold bead' }, 'material', 'desert-dune-jackal'),
  item('item-ancient-linen', 'Ancient Linen', 'a rolled bundle of old golden linen tied with a cord', 'cloth roll', ['linen', 'cord'], { main: 'dusty cream', secondary: 'faded gold', accent: 'turquoise thread' }, 'material', 'desert-mummy-guard'),
  item('item-wyrm-scale', 'Wyrm Scale', 'a large bronze-coloured scale shaped like a shield', 'single scale', ['scale'], { main: 'bronze', secondary: 'sand gold', accent: 'orange sheen' }, 'material', 'desert-sand-wyrm'),
  item('item-sunstone-amulet', 'Sunstone Amulet', 'a golden sun-shaped amulet with a glowing orange stone in the middle', 'pendant on a chain', ['gold', 'sunstone'], { main: 'gold', secondary: 'orange stone', accent: 'turquoise' }, 'charm', 'item-scarab-charm'),
  item('item-pelt-cloak', 'Thorn Pelt Cloak', 'a folded hooded grey fur cloak with a thorny collar and a wooden clasp', 'folded cloak, hood on top', ['fur', 'leather', 'wood'], { main: 'slate grey', secondary: 'brown leather', accent: 'bramble green' }, 'armour', 'item-traveller-coat'),
] as KitAsset[]).map((a) => ({ holes: true, ...a }));

/** A treasure's description, painted beside the item style anchor and what it comes from. */
function item(
  id: string, name: string, hook: string, body: string, materials: string[],
  colors: AssetDescription['colors'], category: string, from: string,
): KitAsset {
  return {
    id, name, kind: 'item', biome: 'any', references: ['item-tonic', from],
    silhouetteHook: hook, body, materials, colors, mood: 'treasured, inviting', extra: { category },
  };
}
