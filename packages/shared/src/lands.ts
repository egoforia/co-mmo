import { FLAME_LIGHT } from './light.ts';
import { levelStats } from './creature-tune.ts';
import { CREATURES, ITEMS, NPC_GREETINGS, NPC_NAMES, QUESTS, type CreatureDef, type ItemDef, type QuestDef } from './rpg.ts';
import { RECIPES, SHOPS, type RecipeDef, type ShopDef } from './kit.ts';
import { creatureDefence } from './weapons.ts';
import { toolOffers } from './crafts.ts';
import type { CallingId } from './classes.ts';

// What lives in the great places of the bigger lands (places.ts): their
// creatures, the people who keep them, what can be found there and the
// quests that send players out to them. Added to the shared tables when the
// game loads, in the same shapes as the first content and as wishes.

/**
 * Stats from a level, the way wished creatures get theirs, with a little more
 * for the hardiest. Armor is the level and Ward half of it; tough creatures
 * wear more armour and less ward, and the undead the other way round.
 */
export function levelledCreature(def: Omit<CreatureDef, 'hp' | 'damage' | 'cooldown' | 'xp' | 'gold' | 'respawnSeconds'> & { tough?: number; undead?: boolean }): CreatureDef {
  const l = def.level;
  const tough = def.tough ?? 1;
  const { tough: _t, undead, ...rest } = def;
  return {
    ...creatureDefence(l, undead ? 'undead' : tough > 1 ? 'tough' : undefined),
    ...rest,
    ...levelStats(l, tough),
    cooldown: 1.3,
    respawnSeconds: 30,
  };
}

/** The bigger lands' creatures. */
export const LAND_CREATURES: Record<string, CreatureDef> = {
  'lantern-moth': levelledCreature({
    name: 'Lantern Moth', art: 'sanctum-lantern-moth', size: 'tiny', description: 'A soft moth as big as a cat whose belly glows like a paper lantern. It flutters away from anyone who comes close.',
    behavior: 'timid', active: 'night', level: 1, speed: 3, notice: 3.5, drops: [{ item: 'moth-dust', chance: 0.7 }],
  }),
  'thorn-wolf': levelledCreature({
    name: 'Thorn Wolf', art: 'woods-thorn-wolf', size: 'medium', description: 'A lean wolf with a mane of bramble thorns. Thorn wolves hunt the woods by night, always together.',
    behavior: 'pack', active: 'night', level: 2, speed: 3, notice: 4.5, drops: [{ item: 'wolf-pelt', chance: 0.5 }, { item: 'tonic', chance: 0.15 }],
  }),
  'bark-golem': levelledCreature({
    name: 'Bark Golem', art: 'woods-bark-golem', size: 'high', description: 'A hulking figure of living bark and moss that guards the road to Mossgate Castle.',
    behavior: 'guard', level: 3, speed: 1.8, notice: 3, tough: 1.6, drops: [{ item: 'heartwood', chance: 0.6 }, { item: 'golem-club', chance: 0.08 }],
  }),
  'gull-raider': levelledCreature({
    name: 'Gull Raider', art: 'shore-gull-raider', size: 'small', description: 'A big grey gull in a pirate bandana that swoops in with its flock to steal from travellers.',
    behavior: 'pack', active: 'day', level: 2, speed: 3.2, notice: 4, drops: [{ item: 'gull-feather', chance: 0.6 }, { item: 'pearl', chance: 0.08 }],
  }),
  'hermit-crab': levelledCreature({
    name: 'Hermit Crab', art: 'shore-hermit-crab', size: 'small', description: 'A shy crab in a shell far too big for it. It scuttles off sideways at the first footstep.',
    behavior: 'timid', level: 1, speed: 2.8, notice: 3, drops: [{ item: 'crab-shell', chance: 0.4 }, { item: 'pearl', chance: 0.15 }],
  }),
  'drowned-deckhand': levelledCreature({
    name: 'Brine-Corsair', art: 'shore-drowned-deckhand', size: 'medium', description: 'A brine-soaked anglerfish corsair bound in rotting kelp and tarred rope, still pacing the watch of a galleon swallowed by the abyss.',
    behavior: 'patrol', active: 'night', level: 4, speed: 2.2, notice: 3.5, undead: true, drops: [{ item: 'pearl', chance: 0.35 }, { item: 'coral-spear', chance: 0.08 }],
  }),
  'dune-jackal': levelledCreature({
    name: 'Dune Jackal', art: 'desert-dune-jackal', size: 'small', description: 'A lean ochre jackal wearing a cracked soul-stone collar. Packs prowl out of the twilight dunes when the cold stars rise.',
    behavior: 'pack', active: 'night', level: 3, speed: 3.1, notice: 4.5, drops: [{ item: 'jackal-fang', chance: 0.5 }, { item: 'tonic', chance: 0.15 }],
  }),
  'mummy-guard': levelledCreature({
    name: 'Jackal Sentinel', art: 'desert-mummy-guard', size: 'high', description: 'A tall mummified jackal-sentinel in spiced linen and a tarnished gold war-mask, bound by an undying oath to a forgotten pharaoh.',
    behavior: 'patrol', active: 'night', level: 4, speed: 2, notice: 3.5, tough: 1.3, undead: true, drops: [{ item: 'ancient-linen', chance: 0.6 }, { item: 'sunstone-amulet', chance: 0.05 }],
  }),
  'sand-wyrm': levelledCreature({
    name: 'Sand Wyrm', art: 'desert-sand-wyrm', size: 'colossal', description: 'A great bronze-scaled wyrm slumbering beneath bleached leviathan ribs, rising in blind fury when footsteps tremble the sand.',
    behavior: 'guard', level: 5, speed: 2.4, notice: 4, tough: 2.5, drops: [{ item: 'wyrm-scale', chance: 0.8 }, { item: 'sunstone-amulet', chance: 0.15 }],
  }),
  'crypt-skeleton': levelledCreature({
    name: 'Ossuary Antler-Warden', art: 'sanctum-antler-warden', size: 'medium', description: 'The antlered bones of a beastfolk cathedral warden, wired with tarnished silver and still keeping watch over the cold ossuary vaults beneath the High Cathedral.',
    behavior: 'patrol', level: 3, speed: 2.1, notice: 3.5, undead: true, drops: [{ item: 'ancient-bone', chance: 0.6 }, { item: 'holy-water', chance: 0.2 }],
  }),
  'chained-demon': levelledCreature({
    name: 'Chained Demon', art: 'desert-sand-wyrm', size: 'colossal', description: 'An ancient terror imprisoned in the subterranean depths by celestial runes and heavy iron chains.',
    behavior: 'guard', level: 6, speed: 1.5, notice: 4, tough: 3.0, drops: [{ item: 'demon-horn', chance: 0.8 }, { item: 'sanctum-relic', chance: 0.35 }],
  }),
};

/** What can be found in the bigger lands. */
export const LAND_ITEMS: Record<string, ItemDef> = {
  'moth-dust': { name: 'Moth Dust', kind: 'material', art: 'item-moth-dust', description: 'A pinch of softly glowing powder shaken from a lantern moth\'s wings.', value: 6, material: { family: 'wishstuff', homes: ['sanctum'], source: 'creature', tier: 1, traits: ['shimmering'] } },
  'temple-lantern': {
    name: 'Temple Lantern', kind: 'equipment', art: 'item-temple-lantern', slot: 'offhand', offhand: 'lantern', rarity: 'common', bonus: { armor: 1, spirit: 1 },
    description: 'A brass lantern from the Temple of the Hundred Bells. Carry it at night and creatures will see you coming, but so will you.', value: 20,
    light: { ...FLAME_LIGHT, color: '#ffd27a' },
  },
  'wolf-pelt': { name: 'Thorn Wolf Pelt', kind: 'material', art: 'item-wolf-pelt', description: 'A grey pelt still prickly with little thorns. Warm, once you pick them out.', value: 10, material: { family: 'hide', homes: ['woods'], source: 'creature', tier: 1, traits: ['warm'] } },
  heartwood: { name: 'Golem Heartwood', kind: 'material', art: 'item-heartwood', description: 'A knot of glowing amber wood from a bark golem\'s chest. It hums faintly.', value: 14, material: { family: 'wood', homes: ['woods'], source: 'creature', tier: 2, traits: ['sturdy'] } },
  'golem-club': {
    name: 'Golem Club', kind: 'equipment', art: 'item-golem-club', slot: 'weapon', weapon: 'hammer', rarity: 'rare', bonus: { attack: 8, might: 2 },
    description: 'A heavy club of mossy bark that still puts out a leaf now and then.', value: 70,
  },
  'gull-feather': { name: 'Gull Feather', kind: 'material', art: 'item-gull-feather', description: 'A long grey and white feather. Fletchers and hat makers want it.', value: 5, material: { family: 'feather', homes: ['shore'], source: 'creature', tier: 1, traits: ['light'] } },
  pearl: { name: 'Pearl', kind: 'material', art: 'item-pearl', description: 'A round pearl with a pink shimmer. Traders pay well for it.', value: 30, material: { family: 'gem', homes: ['shore'], source: 'creature', tier: 2, traits: ['warding'] } },
  'coral-spear': {
    name: 'Coral Spear', kind: 'equipment', art: 'item-coral-spear', slot: 'weapon', weapon: 'spear', rarity: 'rare', bonus: { attack: 7, agility: 2 },
    description: 'A spear of pink coral with a pearl set where the shaft meets the point.', value: 75,
  },
  'jackal-fang': { name: 'Jackal Fang', kind: 'material', art: 'item-jackal-fang', description: 'A long curved fang on a scrap of turquoise cord.', value: 9, material: { family: 'bone', homes: ['desert'], source: 'creature', tier: 1, traits: [] } },
  'ancient-linen': { name: 'Ancient Linen', kind: 'material', art: 'item-ancient-linen', description: 'A roll of old linen wrapping, faintly golden and smelling of spice.', value: 12, material: { family: 'fibre', homes: ['desert'], source: 'creature', tier: 2, traits: ['warding'] } },
  'wyrm-scale': { name: 'Wyrm Scale', kind: 'material', art: 'item-wyrm-scale', description: 'A sand wyrm\'s scale as big as a hand, hard as bronze.', value: 25, material: { family: 'plate', homes: ['desert'], source: 'creature', tier: 2, traits: ['sturdy'] } },
  'sunstone-amulet': {
    name: 'Sunstone Amulet', kind: 'equipment', art: 'item-sunstone-amulet', slot: 'charm', rarity: 'rare', bonus: { spirit: 3, wit: 2 },
    description: 'A warm orange stone in a gold sun-shaped setting, from the tomb of the Sun King.', value: 90,
  },
  'pelt-cloak': {
    name: 'Thorn Pelt Cloak', kind: 'equipment', art: 'item-pelt-cloak', slot: 'cloak', rarity: 'uncommon', bonus: { armor: 4, agility: 1 },
    description: 'A hooded cloak of thorn wolf pelts, thorns picked out. It keeps the night chill off.', value: 40,
  },
  'holy-water': {
    name: 'Holy Water', kind: 'consumable', art: 'item-holy-water', standIn: 'item-tonic', rarity: 'uncommon', heal: 35,
    description: 'A crystal vial of consecrated water blessed at the cathedral font. Restores 35 health.', value: 15,
  },
  'warding-incense': {
    name: 'Warding Incense', kind: 'consumable', art: 'item-warding-incense', standIn: 'item-tonic', rarity: 'uncommon',
    drink: { status: 'hallowed', seconds: 4, verb: 'burn' },
    description: 'A stick of fragrant temple incense blessed by High Priest Cassian. While it burns, no new ailment takes hold for 4 seconds.', value: 20,
  },
  'pilgrim-bread': {
    name: 'Pilgrim Bread', kind: 'consumable', art: 'item-pilgrim-bread', standIn: 'item-goat-horn', rarity: 'common', heal: 20, drink: { verb: 'eat' },
    description: 'A crusty, hearty loaf baked by Mother Elena at the Pilgrim\'s Haven. Restores 20 health.', value: 5,
  },
  'ancient-bone': {
    name: 'Ancient Bone', kind: 'material', art: 'item-ancient-bone', standIn: 'item-goat-horn', description: 'A bleached bone from the forgotten crypts below the cathedral.', value: 10,
    material: { family: 'bone', homes: ['sanctum'], source: 'creature', tier: 1, traits: [] },
  },
  'demon-horn': {
    name: 'Demon Horn', kind: 'material', art: 'item-demon-horn', standIn: 'item-goat-horn', rarity: 'rare',
    description: 'A twisted obsidian horn radiating dark abyssal heat.', value: 50,
    material: { family: 'bone', homes: ['sanctum'], source: 'boss', tier: 3, traits: ['warding'] },
  },
  'sanctum-relic': {
    name: 'Sanctum Relic', kind: 'equipment', art: 'item-sunstone-amulet', slot: 'charm', rarity: 'rare', bonus: { attack: 7, spirit: 5 },
    description: 'An ancient holy relic infused with celestial warding light.', value: 120,
  },
};

/** New ways to make things from the bigger lands' finds. */
export const LAND_RECIPES: Record<string, RecipeDef> = {
  'pelt-cloak': { materials: [{ item: 'wolf-pelt', qty: 4 }], result: { item: 'pelt-cloak', qty: 1 }, craft: 'leatherwork', level: 3 },
  'temple-lantern': { materials: [{ item: 'moth-dust', qty: 3 }, { item: 'crab-shell', qty: 1 }], result: { item: 'temple-lantern', qty: 1 }, craft: 'smithing', level: 2 },
};

/**
 * The people of the great places. A `pathMentor` ends that Calling's trial
 * and lets its players choose a Path (rpg/paths.ts PATH_MENTORS, trials.ts).
 */
export const LAND_PEOPLE: Record<string, { name: string; greeting: string; shop?: ShopDef; pathMentor?: CallingId }> = {
  'brother-tolle': {
    name: 'Brother Tolle',
    pathMentor: 'bellkeeper',
    greeting: 'My claws know every crack in these bronze bells. Each chime holds a wish back from the Hush—listen closely, and you will hear what survived.',
    shop: { sells: [{ item: 'temple-lantern', price: 25 }, { item: 'tonic', price: 40 }, ...toolOffers('smithing')], teaches: [], buys: true, masters: ['smithing'] },
  },
  'sir-alder': { name: 'Sir Alder', pathMentor: 'warden', greeting: 'My muzzle has gone grey since Mossgate fell, yet an Iron-Hound does not abandon his post. Someone must hold the broken gate against what forgot us.' },
  'queen-nerissa': {
    name: 'Queen Nerissa',
    pathMentor: 'wishweaver',
    greeting: 'Step lightly upon the black nacre, dry-lander. Beneath the gloaming tide we trade luminous pearls for remembered names—that is the covenant of the deep.',
    shop: { sells: [{ item: 'tonic', price: 45 }, { item: 'gloam-cordial', price: 60 }], teaches: [], buys: true },
  },
  'sultana-zahra': {
    name: 'Sultana Zahra',
    pathMentor: 'duelist',
    greeting: 'My ears catch every whisper across the obsidian dunes, stranger. Share our lamp-warmth and speak true—the Mirage Palace endures only because we refuse to forget it.',
    shop: { sells: [{ item: 'tonic', price: 60 }, { item: 'ember-draught', price: 50 }, { item: 'scroll-firebolt', price: 45 }, ...toolOffers('jewellery')], teaches: [], buys: true, masters: ['jewellery'] },
  },
  'high-priest-cassian': {
    name: 'High Priest Cassian',
    greeting: 'May the Great Bell steady your spirit, pilgrim. Below these flagstones the iron seals strain—walk with a lit heart, lest the dark below remember its hunger.',
    shop: { sells: [{ item: 'holy-water', price: 75 }, { item: 'warding-incense', price: 100 }], teaches: [], buys: true },
  },
  'brother-paul': {
    name: 'Brother Paul',
    greeting: 'Lower your voice among the vellum stacks. Every name my quill copies into ink is one less memory the Hush can drink.',
    shop: { sells: [{ item: 'scroll-firebolt', price: 40 }], teaches: [], buys: true },
  },
  'mother-elena': {
    name: 'Mother Elena',
    greeting: 'Bolt the latch behind you and warm your paws by the hearth, child. Hot broth and dark rye keep the night mist out of your bones.',
    shop: { sells: [{ item: 'pilgrim-bread', price: 25 }, { item: 'tonic', price: 40 }, ...toolOffers('tailoring')], teaches: [], buys: true, masters: ['tailoring'] },
  },
  'gravedigger-joshua': {
    name: 'Gravedigger Joshua',
    greeting: 'Keep your lantern low by the headstones... My snout smells cold iron rising from the crypts, and the dead down there do not sleep flat.',
  },
};

/** Quests that send players out to the great places. */
export const LAND_QUESTS: Record<string, QuestDef> = {
  'bell-moths': {
    title: 'Moths in the Bell Tower',
    giver: 'brother-tolle',
    offer: 'Lantern moths roost inside the cracked belfry and among the standing stones, drinking the last warmth from our warding-lamps. They stir only in the deep dark and bolt from heavy paws. Gather dust from four of them so my sanctuary lanterns do not gutter out.',
    waiting: 'Watch for their pale belly-glow in the dark around the ruined belfry. Four lantern moths.',
    thanks: 'Bless your swift paws. With fresh moth-dust the sanctuary lamps will hold back the mist. Carry this brass lantern—the gloaming respects a keeper of flame.',
    goal: { kind: 'defeat', creature: 'lantern-moth', count: 4 },
    reward: { xp: 40, gold: 15, items: [{ item: 'temple-lantern', qty: 1 }] },
  },
  'mossgate-golems': {
    title: 'The Gate of Mossgate',
    giver: 'sir-alder',
    offer: 'We wished those bark golems into life to shield Mossgate forever, and in the Hush they forgot every oath save violence. My old fangs ache to see them shamble blind before the ruin. Grant three of my fallen sentries clean rest.',
    waiting: 'They still pace the root-choked gatehouse south of the keep. Three bark golems.',
    thanks: 'Their amber hearts are still at last. You stood like a true Warden of old Mossgate.',
    goal: { kind: 'defeat', creature: 'bark-golem', count: 3 },
    reward: { xp: 90, gold: 40, items: [{ item: 'tonic', qty: 3 }] },
  },
  'gull-raiders': {
    title: 'The Gull Raiders',
    giver: 'queen-nerissa',
    offer: 'Carrion gull-raiders roost upon the broken galleon ribs during the pale hours, diving to tear sacred pearls from my tide-singers\' nets. Drive five of those scavengers from the wreck.',
    waiting: 'They wheel over the shipwreck ribs during the pale hours. Scatter five gull raiders.',
    thanks: 'The tide-singers chant your name beneath the reef. Accept these abyssal pearls from my own crown-vault.',
    goal: { kind: 'defeat', creature: 'gull-raider', count: 5 },
    reward: { xp: 80, gold: 30, items: [{ item: 'pearl', qty: 2 }] },
  },
  'sun-king-tomb': {
    title: 'The Sun King\'s Guards',
    giver: 'sultana-zahra',
    offer: 'When the cold stars crest the dunes, the jackal-masked sentinels march out of the Sun King\'s sunken tomb, enforcing the edicts of a throne turned to dust. No caravan dares cross the basalt waste. Lay four of them to rest.',
    waiting: 'They march only under the night stars between the sunken tomb and the black-gold pyramid. Four jackal sentinels.',
    thanks: 'The caravan bells ring across the waste once more. The Mirage Palace remembers its debt to you.',
    goal: { kind: 'defeat', creature: 'mummy-guard', count: 4 },
    reward: { xp: 120, gold: 50, items: [{ item: 'tonic', qty: 3 }] },
  },
};

Object.assign(CREATURES, LAND_CREATURES);
Object.assign(ITEMS, LAND_ITEMS);
Object.assign(RECIPES, LAND_RECIPES);
Object.assign(QUESTS, LAND_QUESTS);
for (const [id, p] of Object.entries(LAND_PEOPLE)) {
  NPC_NAMES[id] = p.name;
  NPC_GREETINGS[id] = p.greeting;
  if (p.shop) SHOPS[id] = p.shop;
}
