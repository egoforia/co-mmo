// Biomes from the Style Bible. Each owns five signatures no other biome
// shares (dominant hue, ground pattern, silhouette, ambient particle, light
// tint); its key colours are what generated art is colour-graded toward.
// The full 24-colour key palettes come with the anchor images.

export type BiomeId =
  | 'sanctum'
  | 'verdant-meadows'
  | 'whispering-woods'
  | 'mushroom-hollow'
  | 'sunlit-shore'
  | 'frostpeak'
  | 'ember-wastes'
  | 'mirage-desert'
  | 'murkmire-swamp'
  | 'sky-ruins';

export interface Biome {
  id: BiomeId;
  name: string;
  /** Available when the world launches (egoforia, 2026-10-14). */
  launch: boolean;
  /** Dominant hue first, accent last. */
  keyColors: number[];
  ground: string;
  silhouette: string;
  particle: string;
  /** Multiplied over the scene by the engine's lighting pass. */
  lightTint: number;
}

export const BIOMES: Record<BiomeId, Biome> = {
  sanctum: {
    id: 'sanctum', name: 'the Sanctum', launch: true,
    keyColors: [0x2b303d, 0xd6cbb5, 0x7a2834, 0x64f0df],
    ground: 'weathered obsidian-slate flagstones in concentric rings, dark moss, ember-rose bushes',
    silhouette: 'carved gothic arches, bone-ivory shrine with a floating cyan-gold wishstuff orb, oxblood banners',
    particle: 'drifting wishstuff motes', lightTint: 0xefe4d2,
  },
  'verdant-meadows': {
    id: 'verdant-meadows', name: 'Verdant Meadows', launch: false,
    keyColors: [0x3d5c3a, 0xc9a64b, 0x4f6d82, 0x283d2b],
    ground: 'twilight turf in dark mossy tufts, pale moon-daisies, damp clover',
    silhouette: 'low barrow hills, ancient gnarled oak, weathered dry-stone walls, timber mills',
    particle: 'drifting dusk-seed wisps', lightTint: 0xdfd8c4,
  },
  'whispering-woods': {
    id: 'whispering-woods', name: 'Whispering Woods', launch: true,
    keyColors: [0x1e3b36, 0x3b2c26, 0x4a6b53, 0xf5b841],
    ground: 'root-tangled pine-slate moss, dark ferns, damp fallen leaves',
    silhouette: 'towering charcoal-teal trees with lantern-lit root doors, thorn-choked Mossgate ruins',
    particle: 'warm forest fireflies', lightTint: 0xcadbd0,
  },
  'mushroom-hollow': {
    id: 'mushroom-hollow', name: 'Mushroom Hollow', launch: false,
    keyColors: [0x2d2240, 0x6e2b5c, 0x1c3842, 0x5cf2e8],
    ground: 'deep velvet-indigo mycelium mats, damp spore soil',
    silhouette: 'towering dark-capped mushrooms with glowing cyan and cerise gill-veins, spiral bridges',
    particle: 'bioluminescent spores', lightTint: 0xc6bde0,
  },
  'sunlit-shore': {
    id: 'sunlit-shore', name: 'Sunlit Shore', launch: true,
    keyColors: [0x1f4e5f, 0x8c8578, 0x283347, 0x5ef2e4],
    ground: 'wet volcanic basalt-and-pearl sand, bioluminescent tidepools, dark sea-wrack',
    silhouette: 'barnacled shipwreck piers, abyssal coral arches, brass-lit beacon tower',
    particle: 'bioluminescent sea-sparks', lightTint: 0xdce8f2,
  },
  frostpeak: {
    id: 'frostpeak', name: 'Frostpeak', launch: false,
    keyColors: [0x7d95b0, 0x2b3548, 0xd8e2f0, 0x6ef0d6],
    ground: 'storm-slate crags, rime-silver drifts, frosted dark pines',
    silhouette: 'wind-carved monoliths, glowing aurora ice fissures, fur-lined stone eyries',
    particle: 'aurora rime-crystals', lightTint: 0xd2def2,
  },
  'ember-wastes': {
    id: 'ember-wastes', name: 'Ember Wastes', launch: false,
    keyColors: [0x8f3d24, 0x261f2e, 0x4d2a28, 0xf29f3d],
    ground: 'cracked basalt, volcanic ash, glowing magma fissures',
    silhouette: 'hexagonal basalt columns, smoking vents, blackened citadel ruins',
    particle: 'drifting embers and ash', lightTint: 0xe6bfa8,
  },
  'mirage-desert': {
    id: 'mirage-desert', name: 'Mirage Desert', launch: true,
    keyColors: [0x8f5b38, 0x362a33, 0xc49245, 0x4de8d2],
    ground: 'burnt umber-ochre twilight dunes, cracked dark clay, night-blooming succulents',
    silhouette: 'faceted black obsidian obelisks, sunken Sun-Court domes, half-buried jackal colossi',
    particle: 'soul-lit desert dust', lightTint: 0xf0d5b8,
  },
  'murkmire-swamp': {
    id: 'murkmire-swamp', name: 'Murkmire Swamp', launch: false,
    keyColors: [0x384528, 0x1d3834, 0x2e261c, 0x9ce06c],
    ground: 'black peat mud, dark lily pads, skeletal reeds, drowned roots',
    silhouette: 'lantern-lit stilt shrines, crooked bog cypresses draped in moss',
    particle: 'marsh witchlight wisps', lightTint: 0xc2d1b8,
  },
  'sky-ruins': {
    id: 'sky-ruins', name: 'Sky Ruins', launch: false,
    keyColors: [0x5d6896, 0xd4cfc4, 0x3c4159, 0xe0b44c],
    ground: 'weathered astral stone islands, twilight cloud banks, dark ivy on bone-marble',
    silhouette: 'shattered colonnades, suspended limestone stairs, tarnished bronze sanctuary bells',
    particle: 'astral dust and feathers', lightTint: 0xd8dcf2,
  },
};

export const LAUNCH_BIOMES = Object.values(BIOMES).filter((b) => b.launch);

/** The art a biome's land is drawn with: its ground, path and water tiles, and its tree and rock sprites. */
export interface BiomeLook {
  ground: string;
  path: string;
  water: string;
  /** Trees, palms or cacti. */
  trees: string[];
  rocks: string[];
  /**
   * Small flat ground patches (worn earth, a moss clump, fallen petals) the
   * game scatters on the ground by seed, so a big area never reads as one
   * repeating picture (docs/ground-and-water.md). Missing ones are skipped.
   */
  patches?: string[];
}

/** The ids of a ground's `count` flat patches, cut from one painted sheet (`<ground>-patches`). */
export function patchIds(ground: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => `${ground}-patch-${i + 1}`);
}

/** The launch biomes' kits, painted with the approved anchors (packages/server/src/assets/kit.ts). */
const LAUNCH_LOOKS: Partial<Record<BiomeId, BiomeLook>> = {
  sanctum: { ground: 'sanctum-meadow', patches: patchIds('sanctum-meadow', 4), path: 'sanctum-flagstones', water: 'sanctum-pond', trees: ['sanctum-blossom-tree-a', 'sanctum-blossom-tree-b'], rocks: ['sanctum-rock'] },
  'whispering-woods': { ground: 'woods-moss', patches: patchIds('woods-moss', 4), path: 'woods-path', water: 'woods-pool', trees: ['woods-tree-a', 'woods-tree-b'], rocks: ['woods-rock'] },
  'sunlit-shore': { ground: 'shore-sand', patches: patchIds('shore-sand', 4), path: 'shore-sand', water: 'shore-sea', trees: ['shore-palm-a', 'shore-palm-b'], rocks: ['shore-rock'] },
  'mirage-desert': { ground: 'desert-dunes', patches: patchIds('desert-dunes', 4), path: 'desert-dunes', water: 'desert-oasis', trees: ['desert-cactus-a', 'desert-cactus-b'], rocks: ['desert-rock'] },
};

/**
 * The art a biome is drawn with. Biomes first reached by a wished region get
 * their kit painted by the server when the region is granted, under these ids.
 */
export function biomeLook(biome: BiomeId): BiomeLook {
  return LAUNCH_LOOKS[biome] ?? {
    ground: `${biome}-ground`,
    path: `${biome}-ground`,
    water: `${biome}-water`,
    trees: [`${biome}-tree-a`, `${biome}-tree-b`],
    rocks: [`${biome}-rock`],
  };
}

/** True when the biome's kit shipped with the game. */
export function hasShippedKit(biome: BiomeId): boolean {
  return Boolean(LAUNCH_LOOKS[biome]);
}
