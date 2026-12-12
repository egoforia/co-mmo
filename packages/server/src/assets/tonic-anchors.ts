import type { TieredAsset } from './skill-anchors.ts';

// The tonics' bag and belt pictures (quick-use belt plan, step 4), in Style
// Bible v4 ("Twilight Mythic"): lineless carved low-poly glass, clay and
// metal in dark twilight colours, with one crisp self-lit core (section 4.5A
// names potion flasks as emissives) and a different silhouette each, so they
// read at the belt's 36 px. Painted at launch-item size, the Tonic first:
// the others, and about 15 other item paints, take it as their reference.

const FROM_TONIC = ['item-tonic'];

/** The Tonic, repainted in v4; it stays the reference every item paint copies. */
export const TONIC_ANCHOR: TieredAsset = {
  id: 'item-tonic', name: 'Moonpetal Tonic', kind: 'item', biome: 'any',
  silhouetteHook: 'a teardrop flask of smoked glass with a carved petal-shaped glass stopper',
  body: 'one small potion flask standing upright, filling most of the square', materials: ['smoked glass', 'tarnished silver wire', 'cork'],
  colors: { main: 'smoked twilight glass (#2b3040)', secondary: 'tarnished silver wire (#8c8a80)', accent: 'self-lit moon-blue liquid (#64c8f0)' },
  details: ['one pale petal floating in the glowing liquid', 'silver wire wound round the neck'], mood: 'quiet, precious', extra: { category: 'potion', rarity: 'Common' },
};

/** The other eight: Holy Water, Pilgrim Bread, Warding Incense and the five tonics the belt brought. */
export const TONIC_ANCHORS: TieredAsset[] = [
  {
    id: 'item-holy-water', name: 'Holy Water', kind: 'item', biome: 'any', references: FROM_TONIC,
    silhouetteHook: 'a tall thin cruet of clear glass sealed with a bone-ivory cap carved with the shrine\'s orb',
    body: 'one tall narrow bottle standing upright, filling most of the square', materials: ['clear glass', 'bone ivory', 'wax'],
    colors: { main: 'clear cold glass (#3a4150)', secondary: 'bone ivory (#d6cbb5)', accent: 'self-lit pale gold water (#f2d27e)' },
    details: ['a drip of white wax down the neck'], mood: 'solemn, blessed', extra: { category: 'potion', rarity: 'Uncommon' },
  },
  {
    id: 'item-pilgrim-bread', name: 'Pilgrim Bread', kind: 'item', biome: 'any', references: FROM_TONIC,
    silhouetteHook: 'a round dark ash-rye loaf with a ward-sign scored across its crust',
    body: 'one round loaf seen from a little above, filling most of the square', materials: ['dark rye crust', 'ash flour'],
    colors: { main: 'dark rye crust (#4a3326)', secondary: 'ash-grey flour dusting (#8a857c)', accent: 'faint warm ember glow in the scored cut (#f5a642)' },
    details: ['a twist of twine round it'], mood: 'humble, warming', extra: { category: 'food', rarity: 'Common' },
  },
  {
    id: 'item-warding-incense', name: 'Warding Incense', kind: 'item', biome: 'any', references: FROM_TONIC,
    silhouetteHook: 'a short bundle of dark incense sticks bound with tarnished brass wire, one tip lit',
    body: 'a bundle of five sticks lying diagonally, filling most of the square', materials: ['charred oak', 'tarnished brass', 'resin'],
    colors: { main: 'charred oak (#3b2c26)', secondary: 'tarnished brass wire (#8f7242)', accent: 'self-lit cyan-gold ember and one thin smoke curl (#64f0df)' },
    details: ['a single thin curl of smoke above the lit tip'], mood: 'watchful, holy', extra: { category: 'incense', rarity: 'Uncommon' },
  },
  {
    id: 'item-memory-tonic', name: 'Memory Tonic', kind: 'item', biome: 'any', references: FROM_TONIC,
    silhouetteHook: 'a squat round flask sealed with oxblood wax, a small pearl charm hanging from its neck',
    body: 'one squat round flask standing upright, filling most of the square', materials: ['smoked glass', 'oxblood wax', 'pearl', 'cord'],
    colors: { main: 'smoked glass (#2d2240)', secondary: 'oxblood wax seal (#7a2834)', accent: 'self-lit cerise glowing spores drifting in the liquid (#f25ca8)' },
    details: ['the pearl charm on a short dark cord'], mood: 'rare, remembering', extra: { category: 'potion', rarity: 'Rare' },
  },
  {
    id: 'item-ember-draught', name: 'Ember Draught', kind: 'item', biome: 'any', references: FROM_TONIC,
    silhouetteHook: 'a flat hip-flask of hammered dark copper with its cap open',
    body: 'one flat flask standing upright, slightly turned, filling most of the square', materials: ['hammered copper', 'soot-dark leather'],
    colors: { main: 'dark hammered copper (#6b3b26)', secondary: 'soot-black leather band (#2a2220)', accent: 'self-lit orange ember glow at the open neck (#f58a3c)' },
    details: ['hammer facets on the copper', 'the hinged cap tipped open'], mood: 'fierce, warming', extra: { category: 'potion', rarity: 'Uncommon' },
  },
  {
    id: 'item-gloam-cordial', name: 'Gloam Cordial', kind: 'item', biome: 'any', references: FROM_TONIC,
    silhouetteHook: 'a slim twisted bottle of deep violet glass with a small carved bone moth on its stopper',
    body: 'one slim twisted bottle standing upright, filling most of the square', materials: ['violet glass', 'bone'],
    colors: { main: 'deep violet glass (#3a2650)', secondary: 'pale bone moth (#d6cbb5)', accent: 'self-lit soft amber liquid (#f5b841)' },
    details: ['a gentle spiral twist in the glass'], mood: 'slow, soothing', extra: { category: 'potion', rarity: 'Uncommon' },
  },
  {
    id: 'item-ashwort-purge', name: 'Ashwort Purge', kind: 'item', biome: 'any', references: FROM_TONIC,
    silhouetteHook: 'a small rough clay vial wrapped in grey ashwort leaves tied with string',
    body: 'one small clay vial standing upright, filling most of the square', materials: ['grey clay', 'dried leaves', 'string'],
    colors: { main: 'grey unglazed clay (#6e6a63)', secondary: 'ash-grey leaves (#8a8f80)', accent: 'self-lit bitter green glow at the open mouth (#9ef25c)' },
    details: ['a thumbprint pressed in the clay'], mood: 'bitter, cleansing', extra: { category: 'potion', rarity: 'Uncommon' },
  },
  {
    id: 'item-barkiron-philter', name: 'Barkiron Philter', kind: 'item', biome: 'any', references: FROM_TONIC,
    silhouetteHook: 'a square bottle of pine-slate glass caged in riveted iron straps',
    body: 'one square bottle standing upright, filling most of the square', materials: ['pine-slate glass', 'riveted iron', 'bark'],
    colors: { main: 'pine-slate glass (#1e3b36)', secondary: 'dark riveted iron (#363f4f)', accent: 'self-lit teal liquid (#5ef2e4)' },
    details: ['a curl of bark set in the stopper'], mood: 'stubborn, armoured', extra: { category: 'potion', rarity: 'Rare' },
  },
];
