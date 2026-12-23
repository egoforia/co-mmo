import type { TieredAsset } from './skill-anchors.ts';

// The nine wild kinds' pictures (shared wild-kinds.ts), described in Style
// Bible v4 ("Twilight Mythic") and each painted beside an approved monster of
// its land, so it matches. Fitted by height tier (home-land-art.ts).

/** Every wild kind, three to a land. */
export const WILD_KIND_ANCHORS: TieredAsset[] = [
  // The Whispering Woods
  {
    id: 'woods-thornback-boar', name: 'Thornback Boar', kind: 'monster', biome: 'whispering-woods', tier: 'medium', references: ['woods-thorn-wolf', 'woods-bark-golem'],
    silhouetteHook: 'a barrel-chested wild boar with a tall hedge of blackthorn spines along its back and two long upcurved tusks, head lowered to charge',
    body: 'heavy shoulders, short sturdy cloven legs, blunt snout, small tail', materials: ['coarse umber bristle', 'blackthorn briars', 'old bone'],
    colors: { main: 'charred walnut-umber bristle (#3a2a22)', secondary: 'deep pine-briar spines (#1e382e)', accent: 'weathered bone tusks (#c8bda4) and amber eyes (#ffb35c)' },
    details: ['torn moss hanging from one tusk'], mood: 'stubborn, furious, wild', extra: { threat: 'charges from tiles away', movement: 'trot' },
  },
  {
    id: 'woods-moss-shaman', name: 'Moss Shaman', kind: 'monster', biome: 'whispering-woods', tier: 'small', references: ['woods-mushroom', 'woods-bark-golem'],
    silhouetteHook: 'a small hunched root-spirit under a drooping cloak of hanging moss, a crooked antler-twig crown on its bark mask',
    body: 'knotted root body with long thin twig arms held open in song, two stubby root feet', materials: ['hanging moss', 'gnarled root', 'carved bark'],
    colors: { main: 'deep pine-teal moss (#1e423a)', secondary: 'charred walnut root (#332620)', accent: 'self-lit cyan-teal glow in its cupped hands and eye-holes (#64f0df)' },
    details: ['three small bone charms on a cord at its neck'], mood: 'old, secretive, tender to its own', extra: { threat: 'heals the monsters near it', movement: 'shuffle' },
  },
  {
    id: 'woods-bramble-weaver', name: 'Bramble Weaver', kind: 'monster', biome: 'whispering-woods', tier: 'small', references: ['woods-thorn-wolf', 'woods-mushroom'],
    silhouetteHook: 'a low wide spider whose eight arched legs are thorny briar canes, spread like a snare',
    body: 'faceted dark seed-pod abdomen, small armoured head, eight long jointed thorn legs, all in view', materials: ['blackthorn cane', 'lacquered seed husk'],
    colors: { main: 'charcoal storm-slate husk (#2c323d)', secondary: 'deep briar green legs (#24452f)', accent: 'cluster of oxblood berry eyes (#a32c38)' },
    details: ['a single dead leaf stuck to its back'], mood: 'patient, uncanny, sharp', extra: { threat: 'hides, then snares', movement: 'skitter' },
  },
  // The Sunlit Shore
  {
    id: 'shore-reef-spitter', name: 'Reef Spitter', kind: 'monster', biome: 'sunlit-shore', tier: 'small', references: ['shore-crab-knight', 'shore-hermit-crab'],
    silhouetteHook: 'an upright sea slug with a fan of tall venom spines down its back and a pursed trumpet mouth',
    body: 'thick curling foot, raised front half, two stalked eyes, no legs', materials: ['wet faceted hide', 'coral spines'],
    colors: { main: 'deep abyssal teal (#1f4a55)', secondary: 'dark storm-slate belly (#3b4454)', accent: 'warning-bright coral orange spine tips (#ff7a4d)' },
    details: ['one bead of glowing brine at its mouth'], mood: 'venomous, sullen, bright as a warning', extra: { threat: 'spits from afar', movement: 'glide on its foot' },
  },
  {
    id: 'shore-barnacle-brute', name: 'Barnacle Brute', kind: 'monster', biome: 'sunlit-shore', tier: 'high', references: ['shore-drowned-deckhand', 'woods-bark-golem'],
    silhouetteHook: 'a hulking walker of broken ship timbers with one huge barnacle-crusted shoulder and an anchor-heavy fist',
    body: 'broad leaning torso of wreck planks, short pillar legs, one arm far bigger than the other, sunken faceless head', materials: ['black wreck timber', 'barnacle crust', 'rusted iron'],
    colors: { main: 'waterlogged smoked oak (#3b2f28)', secondary: 'bone-ash barnacle crust (#a8a294)', accent: 'cold sea-green glow between the ribs (#4fd0b4)' },
    details: ['a snapped length of tarred rope trailing from its wrist'], mood: 'slow, drowned, immovable', extra: { threat: 'very tough', movement: 'heavy sway' },
  },
  {
    id: 'shore-tide-siren', name: 'Tide Siren', kind: 'monster', biome: 'sunlit-shore', tier: 'medium', references: ['shore-drowned-deckhand', 'shore-crab-knight'],
    silhouetteHook: 'a deep-water eel-folk singer rising on a coiled finned tail, long ribbon fins spread like sleeves',
    body: 'eel head with a lantern lure, scaled torso fully covered in layered kelp and shell armour, webbed hands, one thick coiled tail and no legs', materials: ['dark scales', 'kelp', 'mother-of-pearl shell'],
    colors: { main: 'abyssal indigo scale (#232c4a)', secondary: 'pale pearl shell and fin edges (#c4ccd4)', accent: 'self-lit moon-blue lure and throat (#64c8f0)' },
    details: ['a cracked pearl circlet'], mood: 'mournful, luring, deep', extra: { threat: 'slows you with a song', movement: 'sway on its tail' },
  },
  // The Mirage Desert
  {
    id: 'desert-tomb-stinger', name: 'Tomb Stinger', kind: 'monster', biome: 'mirage-desert', tier: 'medium', references: ['desert-scarab', 'desert-dune-jackal'],
    silhouetteHook: 'a flat black-glass scorpion with a high arched tail ending in one glowing hooked sting',
    body: 'eight legs, two heavy pincers held open, overlapping plate back, all four-square on the ground', materials: ['black obsidian plate', 'tarnished gold inlay'],
    colors: { main: 'black obsidian (#26232c)', secondary: 'burnt ochre joints (#825432)', accent: 'luminous turquoise sting (#4de8d2)' },
    details: ['a worn gold tomb-glyph inlaid across its back'], mood: 'silent, ancient, deadly', extra: { threat: 'buried until it strikes', movement: 'scuttle' },
  },
  {
    id: 'desert-ash-vulture', name: 'Ash Vulture', kind: 'monster', biome: 'mirage-desert', tier: 'small', references: ['desert-dune-jackal', 'shore-gull-raider'],
    silhouetteHook: 'a hunched ragged vulture with a bare bent neck and soot-tattered wings half raised',
    body: 'two scaled legs with hooked talons, heavy hooked beak, thin body under loose feathers', materials: ['ash-grey feathers', 'scorched skin'],
    colors: { main: 'ash grey (#5a5756)', secondary: 'charcoal wing tips (#262228)', accent: 'ember-orange bare neck and eyes (#e8743b)' },
    details: ['a scrap of umber burial linen caught in one talon'], mood: 'hungry, shabby, mocking', extra: { threat: 'weak alone, comes in swarms', movement: 'hop and flap' },
  },
  {
    id: 'desert-mirage-djinn', name: 'Mirage Djinn', kind: 'monster', biome: 'mirage-desert', tier: 'high', references: ['desert-mummy-guard', 'desert-scarab'],
    silhouetteHook: 'a tall horned spirit of smoked glass whose body narrows into one twisting funnel of sand, arms folded',
    body: 'broad faceted glass torso and shoulders, long curled ram horns, mask-like face, no legs', materials: ['smoked glass', 'whirling sand', 'tarnished gold'],
    colors: { main: 'smoked umber glass (#4a3326)', secondary: 'twilight ochre sand (#8a6238)', accent: 'molten amber light inside the glass (#ffb35c) and turquoise eyes (#4de8d2)' },
    details: ['broken gold shackles on both wrists'], mood: 'proud, flickering, untouchable', extra: { threat: 'dangerous, vanishes when struck', movement: 'drift' },
  },
];
