import type { AssetDescription } from './style.ts';
import { HELD_ANCHORS } from './held-anchors.ts';
import { LAND_ANCHORS } from './land-anchors.ts';
import { HOME_LAND_ANCHORS } from './home-land-anchors.ts';
import { WILD_KIND_ANCHORS } from './wild-kind-anchors.ts';
import { CRAFT_TOOL_ANCHORS } from './craft-tool-anchors.ts';
import { TONIC_ANCHOR, TONIC_ANCHORS } from './tonic-anchors.ts';
import { GATHER_SPOT_ANCHORS } from './gather-spot-anchors.ts';
import { materialIconAnchors } from './material-icon-anchors.ts';
import { SKILL_ANCHORS, type TieredAsset } from './skill-anchors.ts';

/**
 * The first reference set (Style Bible, Open decisions): the Sanctum and the
 * three launch biomes, plus players and items. Once reviewed, these images are
 * sent as references with every generation so new assets match them.
 */
export const ANCHORS: (AssetDescription & { id: string; references?: string[]; tier?: TieredAsset['tier'] })[] = [
  // The Sanctum
  {
    id: 'sanctum-flagstones', name: 'Sanctum flagstones', kind: 'tile', biome: 'sanctum',
    silhouetteHook: 'weathered dark obsidian-slate flagstones of mixed irregular shapes with recessed mortar seams',
    body: 'flat square-on ground surface, chipped low-poly stone facets, dark pine-moss in thin crevices, low-value dark mineral palette',
    materials: ['obsidian slate', 'dark moss', 'tarnished bronze inlay'],
    colors: { main: 'deep charcoal obsidian-slate (#2b303d)', secondary: 'weathered dark pewter-slate (#3f4657)', accent: 'deep pine-moss green and tiny tarnished bronze flecks' },
    details: ['recessed dark mortar seams', 'subtle chipped stone bevels', 'sparse dark moss between slabs'], mood: 'solemn, sacred, ancient',
  },
  {
    id: 'sanctum-shrine', name: 'Shrine of the God', kind: 'set-piece', biome: 'sanctum',
    silhouetteHook: 'a luminous cyan-and-gold Wishstuff orb floating above a carved pale bone-ivory gothic shrine pedestal on dark obsidian-slate steps',
    body: 'octagonal stepped obsidian-slate base supporting a carved bone-ivory gothic reliquary pedestal with pointed lancet arches, twice a person\'s height',
    materials: ['obsidian slate', 'weathered bone-ivory stone', 'tarnished brass', 'wishstuff crystal'],
    colors: { main: 'weathered bone-ivory (#d6cbb5) and dark obsidian-slate (#2b303d)', secondary: 'tarnished brass and oxblood cloth trim', accent: 'vivid cyan-teal (#64f0df) and warm amber-gold (#ffd166) orb core' },
    details: ['warm amber votive candles in brass holders on the steps', 'dark ember-rose vines', 'crisp faceted Wishstuff orb'], mood: 'sacred, ancient, luminous',
  },
  {
    id: 'sanctum-pilgrim', name: 'Sister Amala', kind: 'npc', biome: 'sanctum',
    silhouetteHook: 'tall pointed dark-slate monastic hood framing a pale heart-shaped barn-owl facial disc and amber beak',
    body: 'Nocturne Strigid barn-owl beastfolk cleric, 3.5 heads tall, feathered hands folded over brass prayer beads, clawed talons below hem',
    materials: ['smoked slate cloth', 'weathered bone-linen', 'tarnished brass'],
    colors: { main: 'dark obsidian-slate (#323946)', secondary: 'weathered bone-ivory (#d8ceb8)', accent: 'tarnished brass trim and warm amber votive lantern (#ffb35c)' },
    details: ['brass prayer beads', 'small amber lantern hanging from her sash'],
    mood: 'solemn, watchful, sanctuary-warm', extra: { role: 'shrine keeper' },
  },
  {
    id: 'bramble-ursine', name: 'Bramble Ursine', kind: 'player', biome: 'sanctum',
    silhouetteHook: 'broad heavy-set torso, rounded furry bear ears atop a broad ursine skull, faceted bark pauldrons',
    body: 'sturdy beastfolk warrior, digitigrade paws, clawed hands', materials: ['petrified bark', 'fur', 'leather'],
    colors: { main: 'bark brown', secondary: 'peat', accent: 'burnt umber' }, details: ['thick shaggy pelt', 'living bark spine plates'],
    mood: 'steadfast, grounded', extra: { role: 'earth guardian' },
  },
  {
    id: 'tide-lutran', name: 'Tide Lutran', kind: 'player', biome: 'sanctum',
    silhouetteHook: 'small rounded otter ears, stiff whisker planes, faceted mother-of-pearl scaled vest, rudder-tail',
    body: 'sleek agile beastfolk scout, webbed clawed hands', materials: ['sea-mink pelt', 'mother-of-pearl scales'],
    colors: { main: 'sea-mink brown', secondary: 'kelp green', accent: 'coral salmon' }, details: ['whiskers', 'scaled vest', 'thick tail'],
    mood: 'curious, buoyant', extra: { role: 'coastal scout' },
  },
  {
    id: 'zephyr-falcon', name: 'Zephyr Falcon', kind: 'player', biome: 'sanctum',
    silhouetteHook: 'backward-swept feather crest, sharp aquiline beak-lip, layered flight pinions along forearms',
    body: 'lean raptor beastfolk ranger, digitigrade legs with scuted scales and talons', materials: ['feather pinions', 'scuted scales', 'silk'],
    colors: { main: 'slate blue-gray', secondary: 'desert ochre', accent: 'falcon yellow' }, details: ['feather crest', 'cream-barred chest', 'four-toed talons'],
    mood: 'vigilant, keen', extra: { role: 'wind ranger' },
  },
  {
    id: 'dune-scorpid', name: 'Dune Scorpid', kind: 'player', biome: 'sanctum',
    silhouetteHook: 'segmented brass-and-charcoal chitin pectoral plates, three-pronged pincer-hands, arched stinger tail',
    body: 'faceted arachnid beastfolk stalker, chitin-plated digitigrade legs', materials: ['basalt chitin', 'amber venom', 'desert cloth'],
    colors: { main: 'charcoal basalt', secondary: 'pale brass', accent: 'amber' }, details: ['arched stinger bulb', 'desert sash', 'pincer thumbs'],
    mood: 'patient, alert', extra: { role: 'sand stalker' },
  },
  {
    id: 'sylvan-cervid', name: 'Sylvan Cervid', kind: 'player', biome: 'sanctum',
    silhouetteHook: 'horizontal velvet deer ears, wide branching velvet bone antlers with sage-lichen facet patches',
    body: 'slender deer beastfolk shaman, digitigrade legs with cloven hooves', materials: ['velvet horn', 'willow bark', 'lichen'],
    colors: { main: 'autumn fawn', secondary: 'sage green', accent: 'pale jade' }, details: ['dappled fawn chest', 'lichen patches on antlers', 'cloven hooves'],
    mood: 'serene, mystical', extra: { role: 'mycelial seer' },
  },
  // Whispering Woods
  {
    id: 'woods-moss', name: 'Mossy forest floor', kind: 'tile', biome: 'whispering-woods',
    // Was pale and evenly speckled (lightness 71); repainted by the ground rules (docs/ground-and-water.md).
    silhouetteHook: 'a deep old carpet of dark forest moss lying in a few broad overlapping cushions of very different sizes, their crisp edges only a shade darker, under a dense canopy at dusk',
    body: 'flat mossy ground seen from high above, deliberately low in detail and with nothing lying on it: one flat dark moss colour shaped into only six to eight broad cushions across the whole picture; large empty calm areas inside each; no small shapes',
    materials: ['forest moss'], colors: { main: 'deep pine-teal moss (#24423b)', secondary: 'a barely different darker pine moss (#203c35), almost the same lightness' },
    details: ['very low contrast: the whole picture stays within the two colours given, so the cushions are only just visible', 'as plain and calm as a flat wet sand shore, but old and hushed'], mood: 'hushed, ancient, folkloric, a little ominous',
  },
  {
    id: 'woods-tree-house', name: 'Hollow tree house', kind: 'set-piece', biome: 'whispering-woods',
    silhouetteHook: 'a towering ancient charcoal-teal tree with an iron-bound root door and warm amber lantern windows',
    body: 'gnarled colossal trunk, spreading buttress roots, sculpted dark pine-teal canopy',
    materials: ['charcoal bark', 'smoked oak', 'foliage'], colors: { main: 'charcoal-umber bark (#332620)', secondary: 'deep pine-teal (#1e3b36)', accent: 'warm amber lantern windows (#ffb35c)' },
    details: ['carved root steps', 'hanging tarnished brass lantern', 'bioluminescent teal spore-caps at the roots'], mood: 'ancient, warded, sanctuary-warm',
  },
  {
    id: 'woods-mushroom', name: 'Walking Mushroom', kind: 'monster', biome: 'whispering-woods',
    silhouetteHook: 'big floppy red-brown cap crusted with glowing amber-and-teal forest spores that bounces as it stalks', body: 'compact faceted stalk body with gnarled root-legs and uncanny amber slit-eyes under the cap shadow',
    materials: ['weathered fungal cap', 'dark root-flesh', 'bioluminescent spores'], colors: { main: 'oxblood-russet (#7d2d28)', secondary: 'smoked bone-cream stalk (#b8ad98)', accent: 'warm amber-gold spore spots (#ffb35c)' },
    details: ['gnarled root toes', 'faint glowing spores drifting from the gills'], mood: 'uncanny, territorial, folkloric', extra: { threat: 'normal', movement: 'waddle' },
  },
  {
    id: 'woods-herbalist', name: 'Old Bramble', kind: 'npc', biome: 'whispering-woods',
    silhouetteHook: 'stooped hedgehog-folk elder with a moss-dusted mantle of dark bronze quills and an overflowing wicker herb pack',
    body: 'Moss-Quill Erinaceid beastfolk elder, 3.5 heads tall, pointed whiskered snout with round brass spectacles, clawed paws',
    materials: ['patched pine-teal cloth', 'wicker', 'hedgehog quills', 'brass'],
    colors: { main: 'deep pine-teal (#23423b)', secondary: 'charcoal-umber quills (#382a22)', accent: 'warm amber lantern (#ffb35c)' },
    details: ['amber lantern hanging from the wicker pack', 'gnarled root walking stick'], mood: 'wry, watchful, seasoned', extra: { role: 'herbalist' },
  },
  // Sunlit Shore
  {
    id: 'shore-sand', name: 'Volcanic basalt & pearl sand', kind: 'tile', biome: 'sunlit-shore',
    silhouetteHook: 'wet volcanic black-and-pearl basalt sand scattered with pale shell shards and faint cyan tidepool glints', body: 'flat low-value coastal ground with subtle wave ripples',
    materials: ['volcanic basalt sand', 'mother-of-pearl shells'], colors: { main: 'wet charcoal-basalt sand (#2d3442)', secondary: 'weathered pearl-taupe grit (#6e6a63)', accent: 'bioluminescent cyan tide specks (#5ef2e4)' },
    details: ['tiny pale nacre shells', 'wet dark sea-wrack flecks'], mood: 'nocturnal, oceanic, ancient',
  },
  {
    id: 'shore-lighthouse', name: 'Beacon tower of the Basalt Tide', kind: 'set-piece', biome: 'sunlit-shore',
    silhouetteHook: 'a weathered dark basalt and barnacled shipwreck-timber beacon tower crowned with a brass-caged amber and cyan sea-lantern',
    body: 'tall tapered coastal watchtower on volcanic rocks, iron-strapped driftwood ribs', materials: ['volcanic basalt', 'shipwreck timber', 'tarnished brass'],
    colors: { main: 'dark basalt stone (#283040)', secondary: 'smoked driftwood and pale barnacles', accent: 'warm amber beacon flame (#ffb35c) and cyan sea-glass' },
    details: ['barnacled base', 'iron chain railings'], mood: 'solemn, watchful, coastal',
  },
  {
    id: 'shore-crab-knight', name: 'Crab Knight', kind: 'monster', biome: 'sunlit-shore',
    silhouetteHook: 'one massive barnacle-crusted crimson-basalt shield-claw raised beside a rusted conquistador morion helm', body: 'armoured faceted reef-crab standing upright on rear chitin legs, wielding a sharpened whalebone lance',
    materials: ['abyssal carapace', 'rusted sea-iron', 'whalebone'], colors: { main: 'deep crimson-coral carapace (#8c2d38)', secondary: 'wet charcoal basalt (#2a3240)', accent: 'bioluminescent cyan crest-plume (#5ef2e4)' },
    details: ['pale barnacles on the shield-claw', 'notched whalebone lance'], mood: 'oath-bound, fierce, uncanny', extra: { threat: 'normal', movement: 'sideways scuttle' },
  },
  {
    id: 'shore-trader', name: 'Marina the Trader', kind: 'npc', biome: 'sunlit-shore',
    silhouetteHook: 'sleek sea-otter salvager in a shell-trimmed dark coastal hat and mother-of-pearl scaled coat',
    body: 'Tide Lutran beastfolk merchant, 3.5 heads tall, whiskered otter snout, webbed clawed paws, thick rudder tail',
    materials: ['sea-mink fur', 'mother-of-pearl scales', 'weathered leather', 'wicker'],
    colors: { main: 'deep kelp-teal (#224442)', secondary: 'sea-mink brown (#523f35)', accent: 'pearlescent nacre and cyan sea-glass (#5ef2e4)' },
    details: ['woven creel of pearls and sea glass', 'shell-studded tricorn hat'], mood: 'canny, salt-weathered, warm', extra: { role: 'merchant' },
  },
  // Mirage Desert
  {
    id: 'desert-dunes', name: 'Twilight umber dunes', kind: 'tile', biome: 'mirage-desert',
    silhouetteHook: 'wind-rippled burnt umber-ochre twilight sand flecked with black obsidian grit', body: 'flat low-value desert ground with small even wind ripples, no large shadows',
    materials: ['burnt umber sand', 'obsidian grit'], colors: { main: 'burnt umber-ochre (#6b442a)', secondary: 'deep scorched sienna (#4a2f24)', accent: 'tiny turquoise soul-stone flecks (#4de8d2)' },
    details: ['cracked dark clay seams', 'sparse obsidian and turquoise grains'], mood: 'ancient, starlit, solemn',
  },
  {
    id: 'desert-ruin', name: 'Sunken Sun-Court dome', kind: 'set-piece', biome: 'mirage-desert',
    silhouetteHook: 'a weathered burnt-sandstone and black-obsidian dome half buried in twilight sand beside a carved jackal-stone relief',
    body: 'faceted low-poly dome with pointed gothic-desert arch, drifting umber sand', materials: ['burnt sandstone', 'black obsidian', 'turquoise soul-tile'],
    colors: { main: 'burnt umber sandstone (#784d30)', secondary: 'faceted black obsidian (#28222e)', accent: 'luminous turquoise mosaic inlay (#4de8d2)' },
    details: ['chipped star-tile mosaic', 'tarnished gold frieze'], mood: 'ancient, haunted, monumental',
  },
  {
    id: 'desert-scarab', name: 'Sun Scarab', kind: 'monster', biome: 'mirage-desert',
    silhouetteHook: 'a faceted tarnished-bronze and black-obsidian carapace inlaid with a glowing turquoise-and-gold sun sigil', body: 'armoured tomb-beetle with serrated chitin legs and a curved obsidian horn',
    materials: ['obsidian chitin', 'tarnished bronze', 'turquoise soul-stone'], colors: { main: 'tarnished antique bronze (#9e7332)', secondary: 'faceted black obsidian (#26222e)', accent: 'luminous turquoise sun-inlay (#4de8d2)' },
    details: ['curved obsidian horn', 'engraved tomb-glyphs on the wing-cases'], mood: 'ancient, ward-bound, relentless', extra: { threat: 'normal', movement: 'scuttle and roll' },
  },
  {
    id: 'desert-cactus-folk', name: 'Cactus Elder', kind: 'npc', biome: 'mirage-desert', references: ['desert-sultana'],
    silhouetteHook: 'an ancient upright desert tortoise-folk elder with a tall domed low-poly shell on the back: big flat facets, a few dark plate grooves and a rim of chunky angular blocks, bare on top',
    body: 'Testudine desert-tortoise beastfolk, 3.5 heads tall, standing on only two thick scaled legs, a real tortoise head with a blunt beak, heavy wrinkled eyelids and amber eyes on a long creased neck, broad clawed forefeet as empty hands hanging at the sides; nothing growing on the shell; no human face, no human skin',
    materials: ['weathered faceted tortoise shell', 'creased desert hide', 'woven desert wool', 'green-bronze'],
    colors: { main: 'burnt umber and ochre shell plates (#7a5230)', secondary: 'oxblood and burnt-ochre woven mantle (#6e3228) over dusty olive hide', accent: 'amber eyes and green-bronze bells' },
    details: ['old green-bronze caravan bells on a cord round the neck'],
    mood: 'ancient, solemn, sanctuary-wise', extra: { role: 'elder' },
  },
  // A plain picture of each weapon and off-hand family, for held items.
  ...HELD_ANCHORS,
  // Core items and relics
  {
    id: 'item-bible', name: 'The Bible', kind: 'item', biome: 'any',
    silhouetteHook: 'thick tome with a glowing gold sigil of the shrine\'s orb on the cover',
    body: 'heavy book, slightly open, seen at three-quarter view', materials: ['worn leather', 'brass', 'parchment'],
    colors: { main: 'oxblood leather', secondary: 'cream pages', accent: 'gold glow' },
    details: ['brass corners', 'rose ribbon bookmark', 'painted vines on the page edges'], mood: 'ancient, welcoming',
    extra: { category: 'trinket', rarity: 'Legendary' },
  },
  // The Tonic, in Style Bible v4 (tonic-anchors.ts): every other item paint takes it as its reference.
  TONIC_ANCHOR,
  {
    id: 'item-goat-horn', name: 'Ember Goat Horn', kind: 'item', biome: 'any',
    silhouetteHook: 'a curling charcoal horn with a glowing orange tip',
    body: 'single spiral horn', materials: ['horn'], colors: { main: 'charcoal violet', secondary: 'rust orange', accent: 'lava gold glow' },
    details: ['soot marks', 'a tiny ember spark'], mood: 'warm, rugged', extra: { category: 'material', rarity: 'Common' },
  },
  // The Adventurer's kit: creature materials, gear and scrolls.
  {
    id: 'item-mushroom-cap', name: 'Mushroom cap', kind: 'item', biome: 'any', references: ['item-goat-horn', 'woods-mushroom'],
    silhouetteHook: 'a single round russet toadstool cap with cream spots, no stem',
    body: 'small domed cap, slightly squashed', materials: ['mushroom flesh'], colors: { main: 'russet red', secondary: 'cream spots', accent: 'moss green fleck' },
    details: ['soft gills under the rim', 'a bit of moss stuck to it'], mood: 'earthy, cosy', extra: { category: 'material', rarity: 'Common' },
  },
  {
    id: 'item-crab-shell', name: 'Crab shell plate', kind: 'item', biome: 'any', references: ['item-goat-horn', 'shore-crab-knight'],
    silhouetteHook: 'a curved coral-orange crab shell plate with a scalloped edge',
    body: 'one shell plate like a small shield', materials: ['shell'], colors: { main: 'coral orange', secondary: 'sandy cream underside', accent: 'turquoise glint' },
    details: ['tiny barnacle', 'ridged pattern'], mood: 'sunny, sturdy', extra: { category: 'material', rarity: 'Common' },
  },
  {
    id: 'item-scarab-shell', name: 'Scarab wing case', kind: 'item', biome: 'any', references: ['item-goat-horn', 'desert-scarab'],
    silhouetteHook: 'a glossy golden beetle wing case shaped like a teardrop',
    body: 'one curved wing case', materials: ['beetle shell'], colors: { main: 'burnished gold', secondary: 'amber', accent: 'teal iridescent sheen' },
    details: ['fine grooves', 'sand grains'], mood: 'precious, sun-warmed', extra: { category: 'material', rarity: 'Uncommon' },
  },
  {
    id: 'item-wooden-sword', name: 'Wooden practice sword', kind: 'item', biome: 'any', references: ['item-tonic', 'item-goat-horn'],
    silhouetteHook: 'a short carved wooden sword with a twine-wrapped hilt',
    body: 'simple short blade, round crossguard', materials: ['pale wood', 'twine'], colors: { main: 'honey wood', secondary: 'brown twine', accent: 'leaf green paint' },
    details: ['small painted leaf on the guard', 'wood grain'], mood: 'humble, friendly', extra: { category: 'weapon', rarity: 'Common' },
  },
  {
    id: 'item-crab-lance', name: 'Crab-shell lance', kind: 'item', biome: 'any', references: ['item-tonic', 'shore-crab-knight'],
    silhouetteHook: 'a long slender lance tipped with a pointed coral-orange shell',
    body: 'thin spear shown diagonally', materials: ['driftwood', 'shell', 'rope'], colors: { main: 'coral orange', secondary: 'driftwood grey', accent: 'turquoise ribbon' },
    details: ['a small plume', 'rope binding'], mood: 'bold, seaside', extra: { category: 'weapon', rarity: 'Uncommon' },
  },
  {
    id: 'item-mushroom-hat', name: 'Toadstool hat', kind: 'item', biome: 'any', references: ['item-tonic', 'woods-mushroom'],
    silhouetteHook: 'a floppy wide-brimmed hat made from a red spotted toadstool cap',
    body: 'hat with a droopy brim', materials: ['mushroom', 'leaves'], colors: { main: 'russet red', secondary: 'cream spots', accent: 'leaf green band' },
    details: ['a leaf hatband', 'a tiny sprout on top'], mood: 'whimsical, cosy', extra: { category: 'headgear', rarity: 'Common' },
  },
  {
    id: 'item-traveller-coat', name: "Traveller's coat", kind: 'item', biome: 'any', references: ['item-tonic', 'item-goat-horn'],
    silhouetteHook: 'a folded hooded travelling coat with big brass buttons',
    body: 'coat laid flat, hood on top', materials: ['wool', 'leather', 'brass'], colors: { main: 'dusty teal', secondary: 'warm brown leather', accent: 'brass' },
    details: ['patched elbow', 'a pocket'], mood: 'warm, practical', extra: { category: 'armour', rarity: 'Common' },
  },
  {
    id: 'item-shell-mail', name: 'Shell mail', kind: 'item', biome: 'any', references: ['item-tonic', 'shore-crab-knight'],
    silhouetteHook: 'a vest of overlapping coral-orange shell scales like fish scales',
    body: 'sleeveless armour vest', materials: ['shell', 'leather'], colors: { main: 'coral orange', secondary: 'sandy leather', accent: 'turquoise trim' },
    details: ['leather straps', 'one shiny pearl button'], mood: 'sturdy, seaside', extra: { category: 'armour', rarity: 'Uncommon' },
  },
  {
    id: 'item-scarab-charm', name: 'Scarab charm', kind: 'item', biome: 'any', references: ['item-tonic', 'desert-scarab'],
    silhouetteHook: 'a golden scarab amulet with spread wings on a braided cord',
    body: 'small pendant with its cord looped around it', materials: ['gold shell', 'cord', 'amber'], colors: { main: 'burnished gold', secondary: 'amber', accent: 'teal gem glow' },
    details: ['a tiny horn bead', 'sun glint'], mood: 'lucky, mystic', extra: { category: 'charm', rarity: 'Rare' },
  },
  {
    id: 'item-scroll', name: 'Spell scroll', kind: 'item', biome: 'any', references: ['item-tonic', 'item-bible'],
    silhouetteHook: 'a rolled parchment scroll tied with a ribbon and a glowing wax seal',
    body: 'scroll half unrolled, blank inside', materials: ['parchment', 'ribbon', 'wax'], colors: { main: 'cream parchment', secondary: 'rose ribbon', accent: 'gold glowing seal' },
    details: ['curled edges', 'a few light motes'], mood: 'magical, inviting', extra: { category: 'scroll', rarity: 'Uncommon' },
  },
  {
    id: 'item-firebolt', name: 'Firebolt spark', kind: 'item', biome: 'any', references: ['item-tonic', 'item-goat-horn'],
    silhouetteHook: 'a round glowing ball of warm orange fire with a short swirling flame tail',
    body: 'small fireball flying to the right', materials: ['magic fire'], colors: { main: 'amber orange', secondary: 'pale gold core', accent: 'rose sparks' },
    details: ['a few tiny embers trailing behind'], mood: 'bright, magical', extra: { category: 'spell effect' },
  },
  ...LAND_ANCHORS,
  // Frostpeak's and Mushroom Hollow's creatures and people, painted the first time from the Art tab.
  ...HOME_LAND_ANCHORS,
  // The Woods', Shore's and Desert's nine more monsters.
  ...WILD_KIND_ANCHORS,
  ...CRAFT_TOOL_ANCHORS,
  ...GATHER_SPOT_ANCHORS,
  ...materialIconAnchors(),
  // Holy Water, Pilgrim Bread, Warding Incense and the belt's tonics.
  ...TONIC_ANCHORS,
  // Skill effects, status icons, and the creatures skills bring.
  ...SKILL_ANCHORS,
];
