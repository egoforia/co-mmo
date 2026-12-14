import type { BuildingStyle } from './buildings.ts';

// The great buildings of the launch lands (see places.ts): a temple, a cave,
// a castle, a coral palace, a smugglers' sea cave, a desert palace and a
// tomb. Like every building they are only descriptions here; the image
// model paints them, outside and in, each beside an approved picture of
// its land so it matches.

/** The launch lands' great buildings, by id. */
export const LAND_BUILDING_STYLES: Record<string, BuildingStyle> = {
  'sanctum-temple': {
    id: 'sanctum-temple',
    name: 'The Temple of the Bell',
    biome: 'sanctum',
    kit: 'temple-stone',
    // A flat roof under the great dome; the belfry is its finial for now.
    kitShape: { roof: 'flat', dome: { finial: true } },
    references: ['sanctum-shrine'],
    exterior:
      'a solemn gothic sanctuary temple of dark obsidian-slate ashlar with pale bone-ivory lancet trim: wide slate steps up to tall tarnished-bronze double doors, ' +
      'fluted pilasters, a weathered verdigris bronze dome crowned by an open belfry with an antique bronze memory-bell, ' +
      'lancet stained-glass windows glowing amber and cyan, dark ivy on the buttresses, and iron braziers flanking the steps',
    floor: 'dressed dark obsidian-slate and muted bone-grey flagstones laid in a solemn chequer with thin tarnished-brass seams',
    wall: 'the top of a thick obsidian-slate temple wall topped with a pale bone-ivory limestone coping cap (`L >= 135`)',
    door: 'a wide worn dark slate threshold inlaid with a gleaming tarnished-brass strip running left to right',
    furniture: {
      altar: { name: 'altar', look: 'a carved low-poly bone-ivory and obsidian-slate altar draped in oxblood velvet, topped with brass votive candles and a bronze sanctum bell', width: 3 },
      'bell-rack': { name: 'bell rack', look: 'a carved smoked-oak frame hung with a graduated row of verdigris-and-brass memory-bells', width: 3 },
      brazier: { name: 'brazier', look: 'a tall faceted tarnished-bronze tripod brazier burning with a crisp warm amber fire', width: 1 },
      pew: { name: 'pew', look: 'a carved low-poly smoked-oak temple pew with gothic lancet tracery on its back', width: 3 },
    },
  },
  'sanctum-cathedral': {
    id: 'sanctum-cathedral',
    name: 'The High Cathedral of the Bell',
    biome: 'sanctum',
    kit: 'temple-stone',
    kitShape: { roof: 'flat', battlements: true, towers: [{ corner: 'front-left' }, { corner: 'front-right' }], numStoreys: 3 },
    references: ['sanctum-shrine'],
    exterior:
      'a towering gothic cathedral of dark obsidian-slate and carved bone-ivory limestone: twin belfry towers hung with great bronze bells, heavy tarnished-bronze double doors, ' +
      'a gothic rose window glowing amber, oxblood and cyan Wishstuff, carved owl-gargoyles and flying buttresses, and iron braziers burning on the wide slate steps',
    floor: 'dark obsidian-slate and muted bone-stone mosaic flagstones inlaid with tarnished brass warding lines',
    wall: 'the top of a massive obsidian-slate cathedral wall crowned with pale bone-limestone coping (`L >= 135`)',
    door: 'a double-width tarnished-bronze threshold engraved with celestial seal-runes',
    furniture: {
      'high-altar': { name: 'high altar', look: 'a monumental carved bone-ivory and obsidian altar draped in oxblood and brass brocade, topped with bronze candelabras and a sanctum chime', width: 4 },
      'gold-pew': { name: 'sanctuary pew', look: 'a carved smoked-cedar cathedral pew with owl-wing finials and oxblood velvet cushions', width: 3 },
      brazier: { name: 'brazier', look: 'a tall faceted tarnished-bronze tripod brazier burning with a crisp warm amber fire', width: 1 },
      lectern: { name: 'owl lectern', look: 'a cast tarnished-brass barn-owl lectern bearing an iron-bound illuminated folio', width: 1.5 },
      'crypt-gate': { name: 'crypt gate', look: 'a heavy cold-forged wrought-iron gate bound with silver-brass chains and a glowing cyan celestial seal-rune', width: 2 },
    },
  },
  'sanctum-scriptorium': {
    id: 'sanctum-scriptorium',
    name: "The Clerics' Scriptorium",
    biome: 'sanctum',
    kit: 'timber-cottage',
    kitShape: { numStoreys: 2 },
    references: ['sanctum-shrine'],
    exterior:
      'a solemn two-storey monastic scriptorium of dark obsidian-slate and charred oak timber: leaded lancet windows, steep weathered slate roof with stone dormers, ' +
      'bone-ivory gothic arch framing an iron-studded oak door, and warm amber lantern light within',
    floor: 'dark smoked-oak parquet floorboards laid in a tight low-value herringbone pattern',
    wall: 'the top of a dark ashlar wall topped with pale bone-limestone coping (`L >= 135`) and smoked-oak wainscoting',
    door: 'a heavy dark oak threshold reinforced with forged iron studs and a tarnished-brass lip',
    furniture: {
      'scribe-desk': { name: 'scribe desk', look: 'a slanted carved smoked-oak desk with iron-gall inkwells, smoked-vellum folios, feather quills, and a brass lens', width: 2 },
      'tall-bookshelf': { name: 'tall bookshelf', look: 'a tall carved dark-oak reliquary bookcase packed with oxblood-leather tomes, brass-chained chronicles, and sealed scrolls', width: 2 },
      'reading-lectern': { name: 'reading lectern', look: 'a carved dark-wood standing lectern holding an open vellum chronicle beside a brass oil lamp', width: 1.5 },
      'relic-case': { name: 'relic case', look: 'a tarnished-brass and bevelled-glass reliquary case holding memory-bells, bone tallies, and an astral censer', width: 2 },
    },
  },
  'sanctum-inn': {
    id: 'sanctum-inn',
    name: "The Pilgrim's Haven",
    biome: 'sanctum',
    kit: 'timber-cottage',
    kitShape: { numStoreys: 2 },
    references: ['sanctum-shrine'],
    exterior:
      'a hearth-warm two-storey sanctuary inn of smoked plaster, charred oak beams, and dark slate: a wrought-iron hanging sign showing a bronze bell over a steaming bowl, ' +
      'woodsmoke rising from a dark stone chimney, warm amber leaded windows, and a heavy iron-strapped tavern door',
    floor: 'wide smoked-pine floorboards in deep warm umber worn smooth by travellers',
    wall: 'the top of a sturdy smoked-plaster and charred-oak wall with a pale limestone coping strip (`L >= 135`)',
    door: 'a heavy weathered oak threshold with a tarnished-brass step plate and oxblood woven runner',
    furniture: {
      hearth: { name: 'hearth', look: 'a massive carved dark-slate tavern fireplace with a warm amber log fire and an iron stew cauldron on a wrought-iron crane', width: 3 },
      'bar-counter': { name: 'bar counter', look: 'a heavy carved smoked-oak tavern counter with tarnished brass taps, stoneware tankards, and a brass lantern', width: 3 },
      'dining-table': { name: 'dining table', look: 'a sturdy faceted dark-oak trestle table set with stoneware bowls, ash-rye loaves, and pewter mugs', width: 2.6 },
      bench: { name: 'wooden bench', look: 'a carved smoked-oak dining bench reinforced with black-iron brackets', width: 2 },
      'ale-cask': { name: 'ale cask', look: 'a dark oak cask of spiced sanctuary ale bound in iron hoops on a carved cradle', width: 1 },
    },
  },
  'woods-cave': {
    id: 'woods-cave',
    name: 'The Thornwolf Cave',
    biome: 'whispering-woods',
    references: ['woods-tree-house'],
    exterior:
      'the mouth of a deep cave in a huge mossy hill of grey boulders: a wide dark rounded opening at the bottom middle, ' +
      'gnarled tree roots hanging over the entrance, glowing teal mushrooms and ferns around it, ' +
      'old claw marks and a few scattered bones by the opening, a twisted old tree growing on top of the hill',
    floor: 'rough cave floor of packed dark earth and flat grey stones, with small pebbles and a few patches of glowing teal moss',
    wall: 'the top of a rough cave wall of dark grey rock with jagged edges and trickles of moss',
    door: 'the rocky lip of the cave mouth running left to right, rough grey stone a little lighter than the floor',
    furniture: {
      crystals: { name: 'crystals', look: 'a cluster of glowing pale-blue crystals growing out of the rock', width: 2 },
      stalagmite: { name: 'stalagmite', look: 'a tall pointed grey stalagmite, wet and shiny', width: 1 },
      'old-chest': { name: 'old chest', look: 'a battered old wooden treasure chest with rusty iron bands, half covered in moss', width: 2 },
    },
  },
  'woods-castle': {
    id: 'woods-castle',
    name: 'Mossgate Castle',
    biome: 'whispering-woods',
    kit: 'castle-stone',
    // Round towers with pointed roofs either side of the gate (the south wall), square ones behind.
    kitShape: {
      roof: 'flat',
      battlements: true,
      towers: [
        { corner: 'front-left', size: 1.5, above: 1.4, round: true, top: 'cone' },
        { corner: 'back-left', size: 1.5, above: 1.4, round: true, top: 'cone' },
        { corner: 'front-right', size: 1.5, above: 0.8 },
        { corner: 'back-right', size: 1.5, above: 0.8 },
      ],
    },
    references: ['woods-tree-house'],
    exterior:
      'an overgrown dark-stone forest fortress of deep charcoal-green ashlar wrapped in thorns and pine moss: a gothic gatehouse arch with a rusted iron portcullis, ' +
      'twin round towers with storm-slate conical roofs and tattered oak-crest banners, crumbling battlements, and warm amber watch-slits',
    floor: 'worn dark slate keep flagstones with pine moss in recessed seams and a tattered oxblood-and-forest banner runner',
    wall: 'the top of a thick Mossgate bastion wall of dark charcoal-green blocks topped with pale lichen-stone coping (`L >= 135`)',
    door: 'a worn dark stone threshold reinforced with a cold-forged iron lip',
    furniture: {
      throne: { name: 'throne', look: 'a tall carved bog-oak warden throne crowned with stag antlers and deep pine velvet cushions', width: 2 },
      tapestry: { name: 'tapestry', look: 'a weathered hanging tapestry of iron-hound knights and the Great Tree in muted forest green, oxblood, and tarnished gold', width: 3 },
      pillar: { name: 'pillar', look: 'a faceted dark bastion stone pillar wrapped in thorny ivy', width: 1 },
      'armour-stand': { name: 'armour stand', look: 'a dented suit of mossy cold-forged knight plate on a smoked-oak stand', width: 1 },
    },
  },
  'shore-coral-palace': {
    id: 'shore-coral-palace',
    name: 'The Coral Palace',
    biome: 'sunlit-shore',
    kit: 'coral-palace',
    // Tall round towers like seashells at its corners, and a pearly dome.
    kitShape: {
      roof: 'flat',
      dome: { finial: true },
      towers: (['front-left', 'front-right', 'back-left', 'back-right'] as const).map((corner) => ({ corner, size: 1.2, above: 2, round: true, top: 'cone' as const })),
    },
    references: ['shore-lighthouse'],
    exterior:
      'an abyssal sea-court palace grown from dark indigo-crimson coral and volcanic basalt on a tide-swept promontory: a tall mother-of-pearl arch doorway, ' +
      'spiral sea-spire towers, barnacled dark reef walls, lancet windows of glowing bioluminescent cyan sea-glass, and dark brine cascades',
    floor: 'deep abyssal teal stone and smoked mother-of-pearl floor tiles inlaid with pale nacre shells',
    wall: 'the top of a dark basalt-and-coral wall crowned with pale whalebone-pearl coping (`L >= 135`)',
    door: 'a curved threshold of smoked mother-of-pearl and tarnished ship-brass',
    furniture: {
      'coral-throne': { name: 'coral throne', look: 'a sculpted low-poly throne of deep crimson abyssal coral and dark nacre with cyan bioluminescent tips', width: 2 },
      'giant-clam': { name: 'giant clam', look: 'a dark barnacled giant clam open around a luminous cyan-and-pearl memory-orb', width: 2 },
      'kelp-pillar': { name: 'kelp pillar', look: 'a dark basalt column entwined with bioluminescent teal kelp and crimson coral', width: 1 },
      'pearl-fountain': { name: 'pearl fountain', look: 'a carved dark coral and bone-nacre basin spilling luminous cyan tide-water over sunken memory-pearls', width: 2 },
    },
  },
  'shore-sea-cave': {
    id: 'shore-sea-cave',
    name: "The Smugglers' Sea Cave",
    biome: 'sunlit-shore',
    references: ['shore-lighthouse'],
    exterior:
      'a cavern mouth in sheer wet black basalt sea-cliffs: a jagged arch with a shipwreck-plank gangway, ' +
      'tattered oxblood corsair banner, barnacles and dark kelp, and a warm brass ship-lantern glowing within',
    floor: 'wet volcanic black sand and slick basalt slabs with bioluminescent cyan tide puddles',
    wall: 'the top of a jagged wet basalt cavern wall encrusted with pale barnacles (`L >= 135` rim)',
    door: 'salt-darkened shipwreck planks bound in iron bolts running left to right',
    furniture: {
      'treasure-chest': { name: 'treasure chest', look: 'an iron-bound shipwreck chest spilling tarnished gold coins and glowing memory-pearls', width: 2 },
      'rum-barrel': { name: 'rum barrel', look: 'a barnacled dark oak ship cask bound in rusted iron hoops with a brass tap', width: 1 },
      'rope-coil': { name: 'rope coil', look: 'a heavy coil of tarred hawser rope beside an iron grapnel', width: 1 },
      'ship-lantern': { name: 'ship lantern', look: 'a tarnished brass ship-lantern on a driftwood post burning with a warm amber flame', width: 1 },
    },
  },
  // The Sunken Galleon Dungeon (wish #273, galleon.ts): built from its kit's
  // pieces, so it shows no outside; its own tiles stand in until those are painted.
  'shore-sunken-galleon': {
    id: 'shore-sunken-galleon',
    name: 'The Sunken Galleon',
    biome: 'sunlit-shore',
    references: ['shore-shipwreck'],
    exterior:
      'a colossal three-masted dark-timber galleon careened in wet black volcanic sand: shattered masts, tattered oxblood-and-slate sails, ' +
      'bioluminescent barnacles on its hull ribs, and an iron-chained gangway',
    // The busiest floor in the game (spread 17.8, painted tilted): repainted by the ground rules.
    groundFloor: true,
    floor: 'its deck floor. Most recognisable feature: long waterlogged deck planks all running left to right, of different lengths with staggered ends, joined by thin seams of wet black sand. ' +
      'Body and shape: deliberately low in detail and with nothing lying on it: only four or five planks across the picture, each one flat colour with no grain lines, knots, nails or barnacles. ' +
      'Colours: main dark brine-oak (#3a3430), secondary a barely different wet oak (#403933), seams of wet black sand (#2c2826) only a shade darker; the whole picture stays within these three colours. ' +
      'Mood: drowned, ancient, solemn',
    wall: 'the top of a heavy dark oak bulwark rail with pale barnacle-and-brass cap (`L >= 135`)',
    door: 'an iron-bolted shipwreck gangway running left to right',
    furniture: {},
  },
  'desert-palace': {
    id: 'desert-palace',
    name: "Sultana Zahra's Palace",
    biome: 'mirage-desert',
    kit: 'desert-sandstone',
    // A great dome, and two slender minarets at the back.
    kitShape: {
      roof: 'flat',
      dome: { finial: true },
      towers: [
        { corner: 'back-left', size: 0.9, above: 2.4, round: true, top: 'cone' },
        { corner: 'back-right', size: 0.9, above: 2.4, round: true, top: 'cone' },
      ],
    },
    references: ['desert-ruin'],
    exterior:
      'a twilight desert sovereign palace of burnt umber-sandstone and faceted black obsidian: a pointed horseshoe arch with scorched-cedar and bronze doors, ' +
      'tarnished-gold and abyssal-turquoise domes, slender watch-minarets, oxblood and saffron silk awnings, and a dark obsidian reflecting pool',
    floor: 'faceted black obsidian and burnt-ochre sandstone floor slabs inlaid with turquoise star-tiles',
    wall: 'the top of a burnt-sandstone palace wall crowned with pale desert-limestone coping (`L >= 135`) and turquoise soul-tiles',
    door: 'a dark obsidian and tarnished-brass threshold inlaid with turquoise geometric stars',
    furniture: {
      'golden-throne': { name: 'golden throne', look: 'a carved black-obsidian and tarnished-gold sovereign throne draped in oxblood and saffron silk', width: 2 },
      carpet: { name: 'carpet', look: 'a richly woven twilight court carpet in deep oxblood, indigo, and tarnished gold', width: 4 },
      cushions: { name: 'cushions', look: 'faceted silk floor cushions in burnt saffron, oxblood, and deep turquoise', width: 2 },
      'palace-fountain': { name: 'palace fountain', look: 'an octagonal black-obsidian and turquoise star-tiled basin spilling luminous oasis water', width: 2 },
      'palm-pot': { name: 'potted palm', look: 'a night-blooming desert palm in a faceted dark turquoise-and-brass vessel', width: 1 },
    },
  },
  'desert-tomb': {
    id: 'desert-tomb',
    name: 'Tomb of the Sun King',
    biome: 'mirage-desert',
    references: ['desert-ruin'],
    exterior:
      'a monumental rock-cut tomb in a burnt-umber sandstone cliff: a black-obsidian pylon doorway flanked by twin seated jackal-headed colossi, ' +
      'a tarnished eclipse-sun disc above the lintel, and drifting twilight sand',
    floor: 'dark basalt and dusty burnt-sandstone tomb slabs etched with faded eclipse-sun glyphs',
    wall: 'the top of a cyclopean sandstone-and-obsidian tomb wall with pale bone-stone coping (`L >= 135`)',
    door: 'a black-obsidian tomb sill dusted with burnt-ochre sand',
    furniture: {
      sarcophagus: { name: 'sarcophagus', look: 'a faceted black-obsidian and tarnished-gold jackal-king sarcophagus resting on a carved stone bier', width: 2 },
      'canopic-jar-falcon-front-left': { name: 'falcon canopic jar (towards us, left)', look: 'a single carved basalt and alabaster funerary jar crowned with a falcon-headed lid, red-and-gold nemes collar, and turquoise seal, facing diagonally toward the lower-left corner', width: 1 },
      'canopic-jar-falcon-front-right': { name: 'falcon canopic jar (towards us, right)', look: 'a single carved basalt and alabaster funerary jar crowned with a falcon-headed lid, red-and-gold nemes collar, and turquoise seal, facing diagonally toward the lower-right corner', width: 1 },
      'canopic-jar-falcon-back-left': { name: 'falcon canopic jar (away, left)', look: 'a single carved basalt and alabaster funerary jar crowned with a falcon-headed lid and striped red-and-gold nemes headdress seen from behind, facing diagonally away toward the upper-left corner', width: 1 },
      'canopic-jar-falcon-back-right': { name: 'falcon canopic jar (away, right)', look: 'a single carved basalt and alabaster funerary jar crowned with a falcon-headed lid and striped red-and-gold nemes headdress seen from behind, facing diagonally away toward the upper-right corner', width: 1 },
      'canopic-jar-jackal-front-left': { name: 'jackal canopic jar (towards us, left)', look: 'a single carved basalt and alabaster funerary jar crowned with a tall-eared jackal-headed lid, red-and-gold nemes collar, and turquoise seal, facing diagonally toward the lower-left corner', width: 1 },
      'canopic-jar-jackal-front-right': { name: 'jackal canopic jar (towards us, right)', look: 'a single carved basalt and alabaster funerary jar crowned with a tall-eared jackal-headed lid, red-and-gold nemes collar, and turquoise seal, facing diagonally toward the lower-right corner', width: 1 },
      'canopic-jar-jackal-back-left': { name: 'jackal canopic jar (away, left)', look: 'a single carved basalt and alabaster funerary jar crowned with a tall-eared jackal-headed lid and striped red-and-gold nemes headdress seen from behind, facing diagonally away toward the upper-left corner', width: 1 },
      'canopic-jar-jackal-back-right': { name: 'jackal canopic jar (away, right)', look: 'a single carved basalt and alabaster funerary jar crowned with a tall-eared jackal-headed lid and striped red-and-gold nemes headdress seen from behind, facing diagonally away toward the upper-right corner', width: 1 },
      'canopic-jar-cat-front-left': { name: 'cat canopic jar (towards us, left)', look: 'a single carved basalt and alabaster funerary jar crowned with a feline-headed lid, gold ear-discs and nemes collar, and turquoise seal, facing diagonally toward the lower-left corner', width: 1 },
      'canopic-jar-cat-front-right': { name: 'cat canopic jar (towards us, right)', look: 'a single carved basalt and alabaster funerary jar crowned with a feline-headed lid, gold ear-discs and nemes collar, and turquoise seal, facing diagonally toward the lower-right corner', width: 1 },
      'canopic-jar-cat-back-left': { name: 'cat canopic jar (away, left)', look: 'a single carved basalt and alabaster funerary jar crowned with a feline-headed lid, gold ear-discs, and gold-and-red nemes headdress seen from behind, facing diagonally away toward the upper-left corner', width: 1 },
      'canopic-jar-cat-back-right': { name: 'cat canopic jar (away, right)', look: 'a single carved basalt and alabaster funerary jar crowned with a feline-headed lid, gold ear-discs, and gold-and-red nemes headdress seen from behind, facing diagonally away toward the upper-right corner', width: 1 },
      'canopic-jar-hound-front-left': { name: 'hound canopic jar (towards us, left)', look: 'a single carved basalt and alabaster funerary jar crowned with a slender hound-headed lid, gold ear-discs, red-and-gold nemes collar, and turquoise seal, facing diagonally toward the lower-left corner', width: 1 },
      'canopic-jar-hound-front-right': { name: 'hound canopic jar (towards us, right)', look: 'a single carved basalt and alabaster funerary jar crowned with a slender hound-headed lid, gold ear-discs, red-and-gold nemes collar, and turquoise seal, facing diagonally toward the lower-right corner', width: 1 },
      'canopic-jar-hound-back-left': { name: 'hound canopic jar (away, left)', look: 'a single carved basalt and alabaster funerary jar crowned with a slender hound-headed lid, gold ear-discs, and striped red-and-gold nemes headdress seen from behind, facing diagonally away toward the upper-left corner', width: 1 },
      'canopic-jar-hound-back-right': { name: 'hound canopic jar (away, right)', look: 'a single carved basalt and alabaster funerary jar crowned with a slender hound-headed lid, gold ear-discs, and striped red-and-gold nemes headdress seen from behind, facing diagonally away toward the upper-right corner', width: 1 },
      'sun-statue': { name: 'sun statue', look: 'a carved black-obsidian jackal sentinel statue holding aloft a tarnished eclipse-gold disc', width: 1 },
    },
  },
  'frostpeak-eyrie': {
    id: 'frostpeak-eyrie',
    name: 'The Eyrie of the First Watch',
    biome: 'frostpeak',
    kit: 'zephyr-marble',
    kitShape: { roof: 'flat', numStoreys: 1 },
    references: ['zephyr-falcon'],
    exterior:
      'a storm-slate alpine redoubt carved into Mount Zephyr: dark storm-slate colonnades trimmed in pale rime-silver, cold-forged silver battlements, ' +
      'ceremonial stairs leading to arched silver-bound cedar doors, lancet windows glowing aurora-teal, and high falcon watch-roosts',
    floor: 'dressed dark storm-slate flagstones inlaid with rime-silver falcon-wing motifs and frost-veined seams',
    wall: 'the top of a cyclopean storm-slate redoubt wall crowned with pale rime-silver coping (`L >= 135`)',
    door: 'a double-width carved alpine granite threshold inlaid with cold-forged silver feather engravings',
    furniture: {
      'wind-throne': { name: 'wind throne', look: 'a carved low-poly storm-slate and rime-silver throne with falcon-wing backrests and deep indigo cushions', width: 2 },
      'silver-brazier': { name: 'silver brazier', look: 'a tall cold-forged silver tripod brazier burning with crisp aurora-cyan and amber mountain fire', width: 1 },
      'falcon-perch': { name: 'falcon roost perch', look: 'a carved dark cedar roosting post with forged iron crossbars and tarnished silver watch-bells', width: 1.5 },
      'astrolabe-pedestal': { name: 'wind astrolabe', look: 'a tarnished-brass and silver armillary sphere on a fluted storm-slate pedestal', width: 2 },
      'stone-balustrade': { name: 'stone balustrade', look: 'a low carved storm-slate parapet railing with falcon-feather balusters and pale rime-silver coping', width: 1 },
      'viaduct-arch': { name: 'viaduct arch', look: 'a cyclopean dark storm-slate and rime-limestone bridge arch standing on alpine rock', width: 2 },
      'tunnel-portal': { name: 'mountain tunnel portal', look: 'a carved storm-slate portal arch with geometric falcon reliefs and iron-banded cedar doors', width: 2 },
      'falcon-frieze': { name: 'carved falcon relief frieze', look: 'a dark storm-slate cliff relief carved with geometric outspread falcon wings and silver First Watch memory-runes', width: 2 },
      'ice-cascade': { name: 'frozen waterfall cascade', look: 'a faceted aurora-tinted glacier ice cascade descending rough dark storm-slate crags', width: 2 },
      'beacon-brazier': { name: 'mountain beacon brazier', look: 'a carved storm-slate and silver watch-beacon burning with warm amber and aurora-cyan flame', width: 1.5 },
    },
  },
  'frostpeak-whiteledge-house': {
    id: 'frostpeak-whiteledge-house',
    name: 'Whiteledge Terrace House',
    biome: 'frostpeak',
    kit: 'zephyr-marble',
    kitShape: { numStoreys: 1 },
    references: ['zephyr-falcon'],
    exterior:
      'a sturdy alpine terrace house of dressed storm-slate ashlar with pale rime-silver quoins, steep dark slate roof edged with frost, ' +
      'frost-seasoned cedar door bound in silver-iron straps, and warm amber hearth-lit windows',
    floor: 'dressed storm-slate flagstones warmed by thick oxblood and smoked-wool mountain runners',
    wall: 'the top of a dressed storm-slate terrace wall topped with bevelled pale rime-limestone coping (`L >= 135`)',
    door: 'a dark cedar threshold bound with a broad cold-forged silver-iron lip',
    furniture: {
      'mason-bench': { name: 'stonemason bench', look: 'a heavy carved oak workbench with forged iron rune-chisels, mallets, and storm-slate tablets', width: 2 },
      loom: { name: 'upright loom', look: 'a tall carved timber loom strung with rime-warding indigo and silver wool threads', width: 2.5 },
      'mountain-hearth': { name: 'mountain hearth', look: 'a carved storm-slate fireplace with a warm amber birch fire and forged iron kettle', width: 2 },
      'fur-bed': { name: 'fur-lined bed', look: 'a carved dark cedar bed piled with dark mountain-ram pelts and smoked-wool blankets', width: 2 },
      'cantilever-deck': { name: 'cantilevered timber deck', look: 'a cantilevered dark mountain-cedar lookout deck with diagonal struts and cold-forged silver-iron brackets', width: 2 },
    },
  },
  'frostpeak-sunken-drafts': {
    id: 'frostpeak-sunken-drafts',
    name: 'The Sunken Drafts',
    biome: 'frostpeak',
    kit: 'zephyr-marble',
    kitShape: { roof: 'flat', numStoreys: 1 },
    references: ['zephyr-falcon'],
    exterior:
      'a cavernous mine entrance carved into the sheer mountain bedrock: rough-hewn stone arches reinforced with heavy cedar timbers, ' +
      'iron rail tracks leading into the deep whistling subterranean darkness, and flickering oil lanterns',
    // Was painted tilted, blocks with sides (spread 11.3); repainted by the ground rules (docs/ground-and-water.md).
    groundFloor: true,
    floor: 'its mine floor. Most recognisable feature: dark slate bedrock worn flat and smooth, split by a few long thin frost cracks into large plates of very different sizes. ' +
      'Body and shape: perfectly flat, seen from straight above, deliberately low in detail and with nothing lying on it and no raised edges; large empty calm areas between the cracks. ' +
      'Colours: main dark cold slate (#3a4048), secondary a barely different damp slate (#40464f), cracks of frosted grey (#2f343b) only a shade darker; the whole picture stays within these three colours. ' +
      'Mood: cold, deep, buried, ancient',
    wall: 'the top of a rough-hewn subterranean wall of living mountain rock banded with raw silver ore and glacial ice',
    door: 'a low arched doorway framed by heavy squared timbers with iron reinforcement brackets',
    furniture: {
      'ore-cart': { name: 'mine cart', look: 'a rusted iron mine cart heaped with raw silver ore and glittering quartz crystals', width: 2 },
      'stalagmite-cluster': { name: 'ice stalagmites', look: 'a cluster of sharp glacial ice stalagmites rising from the frozen rock floor', width: 1.5 },
      'mining-rig': { name: 'spelunker rig', look: 'a wooden hoist rig with coiled hemp rope, iron pickaxes, and hanging miner lanterns', width: 2 },
      'relic-sarcophagus': { name: 'ancient watcher sarcophagus', look: 'a massive carved stone sarcophagus bearing the falcon crest of the First Watch', width: 2.5 },
      'mine-rail-crossing': { name: 'mine rail crossing', look: 'a section of rusted iron mine cart rail tracks with heavy cedar timber sleepers crossing a glowing pale blue permafrost fissure', width: 2 },
      'stalactite-watchpost': { name: 'stalactite watch-post', look: 'a massive hollowed natural stone stalactite column carved into an underground watch-post with an arched window and hanging bronze miner lantern', width: 2 },
      'marble-rubble': { name: 'carved marble rubble', look: 'a scatter of half-carved white marble blocks, rough grey slate flagstones, and mason chisels transitioning between refined masonry and raw mountain rock', width: 1.5 },
    },
  },
};
