// What kit buildings look like, as words the image model paints from. A look
// names every texture a building's faces use; the style (flat, square-on,
// unlit) comes from the server's style profile, so a look only says what each
// surface is.

/** Every texture a kit building is painted with, by the names its faces use. */
export const KIT_TEXTURES = ['panel', 'inside', 'door', 'window', 'plaster', 'floor', 'roof', 'stone', 'timber'] as const;
export type KitTexture = (typeof KIT_TEXTURES)[number];

/** A look for kit buildings: what each texture shows, in words the image model reads. */
export interface KitLook {
  id: string;
  /** Shown to the Owner. */
  name: string;
  words: Record<KitTexture, string>;
}

/** Weathered dark-timber and smoked-plaster sanctuary cottage (Style Bible v4). */
export const TIMBER_COTTAGE: KitLook = {
  id: 'timber-cottage',
  name: 'Smoked-oak cottage',
  words: {
    panel: 'one outside wall section of a timber-framed sanctuary cottage, between two posts: weathered smoked-taupe lime plaster with one slim charred-oak timber brace running diagonally from its lower left corner to its upper right corner.',
    inside: 'the same wall seen from inside the room: warm smoked-parchment plaster on the upper two thirds, and upright dark smoked-oak wainscoting boards on the lower third.',
    door: 'a front door made of heavy upright dark oak planks filling the whole arch, bound with two forged black-iron straps across it and a tarnished brass ring handle on the right.',
    window: 'a leaded window: four panes of glass, each one flat even twilight slate-blue with no reflections, glints or streaks, divided by a slim dark-oak cross that reaches all four edges; no outer frame.',
    plaster: 'plain weathered smoked-taupe lime plaster with a few very faint flat facets, nothing else.',
    floor: 'aged smoked-oak floor boards running from left to right, dark walnut-umber, six boards from top to bottom, each board split into planks of different lengths, with plank ends staggered from board to board.',
    roof: 'weathered slate and oxblood roof shingles in rows running from left to right, rectangular flat shingles in dark charcoal-slate and muted oxblood, six rows from top to bottom, each row overlapping the one below it, joints offset from row to row.',
    stone: 'a stone wall of dressed rectangular ashlar blocks in dark charcoal-slate and weathered pewter only (no other colours), four rows of blocks from top to bottom, five or six blocks in each row, with the joints offset from row to row; thin pale bone-mortar lines between the rows and between the blocks, all equally thick.',
    timber: 'one heavy timber beam: dark smoked oak wood with a long grain running from left to right along the strip.',
  },
};

/** The Temple of the Bell: dark obsidian-slate ashlar, pale bone-ivory trim, and verdigris bronze dome. */
export const TEMPLE_STONE: KitLook = {
  id: 'temple-stone',
  name: 'Obsidian & bone temple stone',
  words: {
    panel: 'one outside wall section of a gothic sanctuary temple, between two pilasters: dressed dark obsidian-slate stone blocks with one slim carved band of pale bone-ivory bell-and-leaf relief running across it at two thirds of its height.',
    inside: 'the same wall seen from inside the temple: weathered bone-limestone blocks on the upper two thirds, and dark obsidian-slate wainscoting with tarnished brass trim on the lower third.',
    door: 'a tall gothic double door of tarnished antique bronze filling the whole arch, divided down the middle, with recessed geometric coffers and two cast bronze sanctum ring handles.',
    window: 'a tall gothic stained-glass window: flat panes in deep amber, oxblood crimson and cyan wishstuff in a crisp lancet pattern, divided by slim dark bronze leadlines that reach all four edges; no outer frame.',
    plaster: 'plain dressed dark pewter-slate temple stone with a few very faint flat facets, nothing else.',
    floor: 'a temple floor of large square dark obsidian-slate and muted bone-grey flagstones in a solemn chequer, four rows from top to bottom, with thin tarnished brass joints.',
    roof: 'weathered verdigris bronze roofing: flat deep patina-teal and oxidized dark bronze sheets in rows running from left to right, five rows from top to bottom, with thin raised seams between them.',
    stone: 'a wall of large dressed dark obsidian-slate ashlar blocks, four rows from top to bottom, four or five blocks in each row, joints offset from row to row, thin pale bone-limestone mortar lines all equally thick.',
    timber: 'one long lintel beam of carved pale bone-ivory limestone (`L >= 135` coping contrast) with a fine straight chisel grain running from left to right along the strip.',
  },
};

/** The Sanctum's old bell tower: weathered obsidian-slate, bone-ivory quoins and creeping dark ivy (after its painted picture). */
export const BELL_TOWER_STONE: KitLook = {
  id: 'bell-tower-stone',
  name: 'Old bell tower stone',
  words: {
    panel: 'one outside wall section of an old gothic bell tower, between two corner quoins: weathered dark obsidian-slate blocks with a few strands of dark creeping ivy low down on the left and one slim pale bone-ivory string course running across it at two thirds of its height.',
    inside: 'the same wall seen from inside the tower: rough weathered obsidian-slate blocks with pale bone-ivory mortar, and a worn dark oak rail along the lower third.',
    door: 'a narrow pointed-arch door of dark weathered oak planks filling the whole arch, bound with two black iron straps, with a small tarnished brass ring handle.',
    window: 'an open lancet arch: flat even deep twilight indigo shadow inside it with no glass, no reflections and no frame, edged by a thin pale bone-ivory stone reveal that reaches all four edges.',
    plaster: 'plain weathered dark obsidian-slate stone with a few very faint flat facets, nothing else.',
    floor: 'worn square dark slate flagstones in muted charcoal and bone-grey, four rows from top to bottom, with thin pale mortar joints.',
    roof: 'weathered verdigris bronze roofing: flat patina-teal and oxidized dark bronze sheets in rows running from left to right, five rows from top to bottom, with thin raised seams between them.',
    stone: 'a wall of large dressed weathered obsidian-slate ashlar blocks, four rows from top to bottom, four or five blocks in each row, joints offset from row to row, thin pale bone-ivory mortar lines all equally thick.',
    timber: 'one long coping stone of carved pale bone-ivory limestone (`L >= 135` coping contrast) with a fine straight chisel grain running from left to right along the strip.',
  },
};

/** Mossgate Castle: deep pine-charcoal bastion stone, creeping dark moss, and storm-slate roofs. */
export const CASTLE_STONE: KitLook = {
  id: 'castle-stone',
  name: 'Mossgate bastion stone',
  words: {
    panel: 'one outside wall section of an ancient overgrown forest fortress, between two piers: rough dark charcoal-green stone blocks with patches of deep pine-teal moss low down.',
    inside: 'the same wall seen from inside the keep hall: dark moss-slate stone blocks on the upper two thirds, and smoked bog-oak panelling on the lower third.',
    door: 'a great fortress gate of iron-bound bog-oak planks filling the whole arch, crossed by broad cold-forged iron straps and heavy iron rivets.',
    window: 'a narrow fortress lancet window: four small panes of flat even nocturnal indigo-slate glass with no reflections, divided by a slim forged iron cross that reaches all four edges; no outer frame.',
    plaster: 'plain rough dark charcoal-green bastion stone with a few very faint flat facets, nothing else.',
    floor: 'a keep hall floor of large worn dark slate flagstones of varied sizes, four rows from top to bottom, with thin moss-darkened joints.',
    roof: 'heavy storm-slate roof tiles in rows running from left to right, flat rectangular slates in deep indigo-slate and charcoal blue-grey, six rows from top to bottom, each row overlapping the one below it, joints offset from row to row.',
    stone: 'a fortress wall of cyclopean dark grey-green stone blocks, four rows from top to bottom, four or five blocks in each row, joints offset from row to row, thin pale lichen-grey mortar lines all equally thick.',
    timber: 'one ancient bog-oak beam: deep charred umber wood with a long grain running from left to right along the strip.',
  },
};

/** The Coral Palace: abyssal basalt-coral, dark mother-of-pearl, and bioluminescent sea glass. */
export const CORAL_PALACE: KitLook = {
  id: 'coral-palace',
  name: 'Abyssal coral & pearl',
  words: {
    panel: 'one outside wall section of an abyssal sea-court palace, between two piers: sculpted dark indigo-crimson reef coral set with weathered barnacles and one faint cyan bioluminescent vein.',
    inside: 'the same wall seen from inside the coral hall: smoked iridescent mother-of-pearl on the upper two thirds, and deep abyssal teal stone tiles on the lower third.',
    door: 'a tall arched door of dark nacre mother-of-pearl filling the whole arch, built of broad curved iridescent slate-pearl bands with a tarnished brass-and-pearl ring handle.',
    window: 'a sea-glass lancet window: four flat panes of even deep bioluminescent teal-cyan, divided by a slim pale bone-coral cross that reaches all four edges; no outer frame.',
    plaster: 'plain sculpted dark plum-slate reef coral stone with a few very faint flat facets, nothing else.',
    floor: 'a palace floor of square tiles in deep abyssal teal and smoked mother-of-pearl in a solemn chequer, five rows from top to bottom, with thin dark basalt joints.',
    roof: 'overlapping abyssal shell-scales in rows running from left to right: rounded flat scales in deep burgundy-coral and dark slate-pearl, six rows from top to bottom, each row overlapping the one below it, joints offset from row to row.',
    stone: 'a wall of carved volcanic basalt and dark reef-coral blocks, four rows from top to bottom, five blocks in each row, joints offset from row to row, thin pale shell-lime mortar lines all equally thick.',
    timber: 'one structural rib of pale weathered whalebone-coral (`L >= 135`) with a faint long grain running from left to right along the strip.',
  },
};

/** The Desert Palace: burnt umber-ochre twilight sandstone, black obsidian, and turquoise soul-tile. */
export const DESERT_SANDSTONE: KitLook = {
  id: 'desert-sandstone',
  name: 'Obsidian & twilight sandstone',
  words: {
    panel: 'one outside wall section of a twilight desert court, between two piers: weathered burnt-ochre sandstone ashlar with one slim frieze of black obsidian, tarnished gold and turquoise soul-tiles at two thirds height.',
    inside: 'the same wall seen from inside the palace: muted ochre-umber lime plaster on the upper two thirds, and faceted black obsidian and deep turquoise star-tiles on the lower third.',
    door: 'a tall door of dark scorched cedar and bronze filling the whole arch, carved with raised geometric star panels and twin tarnished gold ring handles.',
    window: 'a mashrabiya lattice window: carved dark bronze-wood geometric star lattice over flat warm amber-ochre glass, reaching all four edges; no outer frame.',
    plaster: 'plain weathered burnt-ochre twilight sandstone plaster with a few very faint flat facets, nothing else.',
    floor: 'a palace floor of square tiles in dark obsidian-slate, burnt terracotta-umber and deep turquoise in a repeating star mosaic, five rows from top to bottom, with thin brass joints.',
    roof: 'a dome covering of flat glazed ceramic tiles in rows running from left to right, deep abyssal turquoise and tarnished antique gold, six rows from top to bottom, joints offset from row to row.',
    stone: 'a wall of dressed burnt umber-sandstone and dark basalt blocks, four rows from top to bottom, four or five blocks in each row, joints offset from row to row, thin pale desert-lime mortar lines all equally thick.',
    timber: 'one beam of dark scorched cedar inlaid with tarnished brass along a straight grain running from left to right along the strip.',
  },
};

/** Mount Zephyr and Whiteledge: storm-slate alpine stone, rime-silver trim, and aurora-tinted glass. */
export const ZEPHYR_MARBLE: KitLook = {
  id: 'zephyr-marble',
  name: 'Storm-slate & rime-silver',
  words: {
    panel: 'one outside wall section of a high storm-slate mountain redoubt, between two stone piers: dressed dark storm-slate ashlar veined with pale rime-silver, with a carved frieze of falcon wings along the upper edge.',
    inside: 'the same wall seen from inside the eyrie hall: cool rime-grey alpine stone on the upper two thirds, and dark fluted storm-slate wainscoting on the lower third.',
    door: 'a tall double door of dark frost-seasoned mountain cedar bound with cold-forged silver-iron straps, filling the whole arch, with twin silver falcon talons for handles.',
    window: 'a high lancet window of flat deep aurora-teal and ice-slate glass divided by a slim cold-forged silver mullion that reaches all four edges; no outer frame.',
    plaster: 'plain dressed cool storm-slate alpine stone with a few very faint flat facets, nothing else.',
    floor: 'an eyrie hall floor of diamond-cut dark storm-slate flagstones alternating with muted rime-grey stone, four rows from top to bottom, with thin silver-iron joints.',
    roof: 'heavy alpine storm-slate shingles in rows running from left to right, overlapping flat rectangular dark blue-grey slates edged with pale rime, six rows from top to bottom, joints offset from row to row.',
    stone: 'a thick bastion wall of cyclopean dark storm-slate blocks, four rows from top to bottom, four or five blocks in each row, joints offset from row to row, thin pale rime-lime mortar lines all equally thick.',
    timber: 'one long coping beam of pale rime-silver alpine limestone (`L >= 135`) with a straight grain and falcon-feather chevron running from left to right along the strip.',
  },
};

/** Every kit look the game ships with, by id. */
export const KIT_LOOKS: Record<string, KitLook> = Object.fromEntries(
  [TIMBER_COTTAGE, TEMPLE_STONE, CASTLE_STONE, CORAL_PALACE, DESERT_SANDSTONE, ZEPHYR_MARBLE, BELL_TOWER_STONE].map((l) => [l.id, l]),
);
