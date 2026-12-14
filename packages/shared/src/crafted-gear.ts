import type { CraftId } from './crafts.ts';
import { RECIPES, type RecipeDef } from './kit.ts';
import type { Bonus, Rarity } from './rpg/character.ts';
import { ITEMS, type ItemDef } from './rpg.ts';
import { shieldBlock, type OffhandFamily, type WeaponFamily } from './weapons.ts';

// Crafted gear that opens every craft and arms every Calling (crafting
// progression review, 2026-12-14, first batch). Before it, nobody could
// practise Fletching, only the Ursine could start Leatherwork, and no staff,
// wand, bell, censer, tome or orb existed for Wishweavers and Bellkeepers.
// Every recipe here is level 9 or below, so anyone can work up to it without
// a mastery; the masters' recipes come later.

interface Gear {
  name: string;
  craft: CraftId;
  level: number;
  materials: [string, number][];
  rarity: Rarity;
  bonus: Bonus;
  value: number;
  description: string;
  weapon?: WeaponFamily;
  offhand?: OffhandFamily;
  charm?: true;
}

const GEAR: Record<string, Gear> = {
  // Fletching: bows and javelins for the Ranger, from level 1.
  'oak-shortbow': {
    name: 'Oak Shortbow', craft: 'fletching', level: 1, materials: [['oak-branch', 2], ['flax', 1]], weapon: 'bow',
    rarity: 'common', bonus: { attack: 2 }, value: 15,
    description: 'A short bow of bent oak strung with twisted flax. Every fletcher starts with one.',
  },
  'gull-javelins': {
    name: 'Gull-Fletched Javelins', craft: 'fletching', level: 3, materials: [['driftwood', 3], ['gull-feather', 2]], weapon: 'javelins',
    rarity: 'common', bonus: { attack: 3 }, value: 20,
    description: 'A bundle of driftwood javelins with grey gull feathers at the tail. They fly true in the sea wind.',
  },
  'pine-longbow': {
    name: 'Frost Pine Longbow', craft: 'fletching', level: 5, materials: [['frost-pine', 3], ['mountain-wool', 1]], weapon: 'bow',
    rarity: 'uncommon', bonus: { attack: 4, agility: 1 }, value: 35,
    description: 'A tall bow of resin-sweet pine with a string spun from mountain wool. It does not stiffen in the cold.',
  },
  'acacia-recurve': {
    name: 'Acacia Recurve', craft: 'fletching', level: 7, materials: [['acacia-wood', 3], ['jackal-fang', 1], ['goat-horn', 1]], weapon: 'bow',
    rarity: 'uncommon', bonus: { attack: 5, agility: 1 }, value: 45,
    description: 'A short curled bow of hard acacia, tipped with horn, with a jackal fang set in the grip.',
  },
  'gullwing-longbow': {
    name: 'Gullwing Longbow', craft: 'fletching', level: 9, materials: [['heartwood', 2], ['gull-feather', 3], ['silver-ore', 1]], weapon: 'bow',
    rarity: 'rare', bonus: { attack: 7, agility: 2 }, value: 75,
    description: 'A longbow of golem heartwood with silver nocks and white wing feathers bound along its back.',
  },
  // Leatherwork: from level 1, a sling for the Ranger, a shield and a tome.
  'hide-sling': {
    name: 'Hide Sling', craft: 'leatherwork', level: 1, materials: [['wolf-pelt', 1], ['oak-branch', 1]], weapon: 'sling',
    rarity: 'common', bonus: { attack: 2 }, value: 12,
    description: 'A pouch of wolf hide on two long thongs. A stone from it stings more than you would think.',
  },
  'pelt-buckler': {
    name: 'Pelt-Covered Buckler', craft: 'leatherwork', level: 6, materials: [['wolf-pelt', 2], ['heartwood', 1], ['iron-ore', 1]], offhand: 'shield',
    rarity: 'common', bonus: { armor: 2 }, value: 25,
    description: 'A round heartwood shield covered in thorn wolf hide and rimmed with iron.',
  },
  'vellum-tome': {
    name: 'Hare-Vellum Tome', craft: 'leatherwork', level: 7, materials: [['snow-hare-fur', 2], ['ice-crystal', 1]], offhand: 'tome',
    rarity: 'uncommon', bonus: { wit: 2 }, value: 35,
    description: 'A small book of white hare vellum with an ice crystal set in its clasp. The pages stay cool to the touch.',
  },
  // Woodcarving: staffs and wands for the Wishweaver, twin blades for the Duelist.
  'oak-staff': {
    name: 'Oak Staff', craft: 'woodcarving', level: 2, materials: [['oak-branch', 4]], weapon: 'staff',
    rarity: 'common', bonus: { attack: 2 }, value: 15,
    description: 'A straight staff of Sanctum oak, worn smooth at the grip.',
  },
  'ossuary-wand': {
    name: 'Ossuary Wand', craft: 'woodcarving', level: 4, materials: [['ancient-bone', 2], ['moth-dust', 1]], weapon: 'wand',
    rarity: 'common', bonus: { attack: 2, wit: 1 }, value: 20,
    description: 'A wand carved from crypt bone and dusted with moth glow. It hums when it points at the dead.',
  },
  'fang-blades': {
    name: 'Fang-Hilt Twin Blades', craft: 'woodcarving', level: 6, materials: [['jackal-fang', 2], ['acacia-wood', 2]], weapon: 'twin-blades',
    rarity: 'uncommon', bonus: { attack: 4, agility: 1 }, value: 40,
    description: 'A pair of curved jackal fangs set in acacia hilts. Quick, light and very sharp.',
  },
  'hollowcap-staff': {
    name: 'Hollowcap Staff', craft: 'woodcarving', level: 9, materials: [['shelf-fungus', 3], ['hollow-amethyst', 1]], weapon: 'staff',
    rarity: 'uncommon', bonus: { attack: 5, wit: 1 }, value: 45,
    description: 'A staff of hard shelf fungus crowned with a violet amethyst that glows in the dark.',
  },
  // Smithing: a bell, censer and bell-mace for the Bellkeeper; axe, sword and shield for the rest.
  'copper-hand-bell': {
    name: 'Copper Hand Bell', craft: 'smithing', level: 2, materials: [['copper-ore', 3]], weapon: 'hand-bell',
    rarity: 'common', bonus: { attack: 2 }, value: 15,
    description: 'A small green-gold bell on a wooden handle. Its chime carries further than it should.',
  },
  'copper-hatchet': {
    name: 'Copper Hatchet', craft: 'smithing', level: 3, materials: [['copper-ore', 2], ['oak-branch', 2]], weapon: 'axe',
    rarity: 'common', bonus: { attack: 3 }, value: 18,
    description: 'A copper axe head on an oak haft. Good for wood, better for wolves.',
  },
  'iron-sword': {
    name: 'Iron Sword', craft: 'smithing', level: 5, materials: [['iron-ore', 3], ['oak-branch', 1]], weapon: 'sword',
    rarity: 'uncommon', bonus: { attack: 4, might: 1 }, value: 35,
    description: 'A plain iron sword with an oak grip. Honest work, and it holds an edge.',
  },
  'iron-bell-mace': {
    name: 'Iron Bell-Mace', craft: 'smithing', level: 6, materials: [['iron-ore', 3], ['oak-branch', 1]], weapon: 'bell-mace',
    rarity: 'uncommon', bonus: { attack: 4, spirit: 1 }, value: 38,
    description: 'An iron mace whose head is a hollow bell. Every blow rings, and those nearby take heart.',
  },
  'silver-censer': {
    name: 'Silver Censer', craft: 'smithing', level: 7, materials: [['silver-ore', 2], ['temple-sage', 2]], weapon: 'censer',
    rarity: 'uncommon', bonus: { attack: 5, spirit: 1 }, value: 45,
    description: 'A silver censer on a long chain, packed with burning sage. Its smoke stings whatever it touches.',
  },
  'iron-kite-shield': {
    name: 'Iron Kite Shield', craft: 'smithing', level: 8, materials: [['iron-ore', 4], ['oak-branch', 2]], offhand: 'shield',
    rarity: 'uncommon', bonus: { armor: 3 }, value: 40,
    description: 'A tall iron shield on an oak frame, pointed at the foot to plant in the ground.',
  },
  // Jewellery: from level 1, a charm and an orb for the Wishweaver.
  'amber-bead-charm': {
    name: 'Amber Bead Charm', craft: 'jewellery', level: 1, materials: [['amber', 2], ['copper-ore', 1]], charm: true,
    rarity: 'common', bonus: { spirit: 1 }, value: 12,
    description: 'Two amber beads on a copper wire. Something tiny sleeps inside each.',
  },
  'amber-orb': {
    name: 'Amber Orb', craft: 'jewellery', level: 3, materials: [['amber', 3], ['copper-ore', 1]], offhand: 'orb',
    rarity: 'common', bonus: { ward: 1, spirit: 1 }, value: 20,
    description: 'A ball of polished amber in a copper cradle. Light pools inside it and never quite leaves.',
  },
};

/** The picture a piece shows until its own is painted: its family's held picture, or a charm like it. */
function standInOf(g: Gear): string {
  return g.weapon ? `held-${g.weapon}` : g.offhand ? `held-${g.offhand}` : 'item-scarab-charm';
}

/** The gear these recipes make, by id. */
export const CRAFTED_GEAR: Record<string, ItemDef> = Object.fromEntries(Object.entries(GEAR).map(([id, g]): [string, ItemDef] => [id, {
  name: g.name,
  kind: 'equipment',
  art: `item-${id}`,
  standIn: standInOf(g),
  description: g.description,
  slot: g.weapon ? 'weapon' : g.offhand ? 'offhand' : 'charm',
  ...(g.weapon ? { weapon: g.weapon } : {}),
  ...(g.offhand ? { offhand: g.offhand } : {}),
  ...(g.offhand === 'shield' ? shieldBlock(g.rarity) : {}),
  rarity: g.rarity,
  bonus: g.bonus,
  value: g.value,
}]));

/** One recipe for each piece, under the piece's own id. */
export const CRAFTED_GEAR_RECIPES: Record<string, RecipeDef> = Object.fromEntries(Object.entries(GEAR).map(([id, g]): [string, RecipeDef] => [id, {
  craft: g.craft,
  level: g.level,
  materials: g.materials.map(([item, qty]) => ({ item, qty })),
  result: { item: id, qty: 1 },
}]));

Object.assign(ITEMS, CRAFTED_GEAR);
Object.assign(RECIPES, CRAFTED_GEAR_RECIPES);
