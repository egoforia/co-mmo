import { levelledCreature } from './lands.ts';
import { CREATURES, QUESTS, type CreatureDef, type QuestDef } from './rpg.ts';

// Nine more kinds for the Woods, the Shore and the Desert, so each has
// monsters that fight in different ways (docs/combat.md, Monster roles):
// ones that charge, shoot, mend, lie in wait or come in swarms. They live in
// the land's camps (world/camps.ts), and leave what the land already gives.

/** The kinds, three to a land. */
export const WILD_KINDS: Record<string, CreatureDef> = {
  // The Whispering Woods
  'thornback-boar': levelledCreature({
    name: 'Thornback Boar', art: 'woods-thornback-boar', size: 'medium', description: 'A bristling boar with a hedge of thorns down its back. It lowers its tusks and charges from tiles away.',
    behavior: 'guard', level: 2, speed: 3, notice: 4, tough: 1.4, drops: [{ item: 'mushroom-cap', chance: 0.5 }, { item: 'tonic', chance: 0.2 }],
    skills: [{ name: 'Tusk Charge', effect: 'dash', power: 7, cooldown: 7, range: 4, status: 'slowed' }],
  }),
  'moss-shaman': levelledCreature({
    name: 'Moss Shaman', art: 'woods-moss-shaman', size: 'small', description: 'A hunched root-spirit in a cloak of moss. It stays behind the others and sings their wounds closed.',
    behavior: 'guard', role: 'mender', level: 3, speed: 2.4, notice: 4, drops: [{ item: 'woods-moss', chance: 0.6 }, { item: 'tonic', chance: 0.25 }],
    skills: [{ name: 'Moss Song', effect: 'heal', power: 14, cooldown: 6, range: 5 }],
  }),
  'bramble-weaver': levelledCreature({
    name: 'Bramble Weaver', art: 'woods-bramble-weaver', size: 'small', description: 'A spider with legs like briar canes. You will not see it until its web has you.',
    behavior: 'guard', role: 'ambusher', level: 3, speed: 2.8, notice: 3, drops: [{ item: 'woods-moss', chance: 0.4 }, { item: 'tonic', chance: 0.15 }],
    skills: [{ name: 'Briar Web', effect: 'trap', power: 4, cooldown: 11, range: 3, seconds: 2 }],
  }),
  // The Sunlit Shore
  'reef-spitter': levelledCreature({
    name: 'Reef Spitter', art: 'shore-reef-spitter', size: 'small', description: 'A spined sea slug as bright as a warning. It keeps its distance and spits stinging brine.',
    behavior: 'guard', role: 'shooter', level: 2, speed: 2.2, notice: 4.5, drops: [{ item: 'pearl', chance: 0.15 }, { item: 'tonic', chance: 0.15 }],
    skills: [{ name: 'Stinging Brine', effect: 'bolt', power: 5, cooldown: 7, range: 5, type: 'physical', status: 'poisoned' }],
  }),
  'barnacle-brute': levelledCreature({
    name: 'Barnacle Brute', art: 'shore-barnacle-brute', size: 'high', description: 'A drowned hulk of wreck timber and barnacles that walks like a slow wave. Few blows get through its crust.',
    behavior: 'guard', level: 3, speed: 1.8, notice: 3, tough: 1.8, drops: [{ item: 'crab-shell', qty: 2, chance: 0.6 }, { item: 'pearl', chance: 0.2 }],
    skills: [{ name: 'Harden', effect: 'stance', power: 40, cooldown: 14, range: 1 }],
  }),
  'tide-siren': levelledCreature({
    name: 'Tide Siren', art: 'shore-tide-siren', size: 'medium', description: 'A pale singer from the deep water. Her song makes your legs heavy, and then the tide comes for you.',
    behavior: 'patrol', role: 'shooter', active: 'night', level: 4, speed: 2.4, notice: 4.5, drops: [{ item: 'pearl', chance: 0.4 }, { item: 'coral-spear', chance: 0.04 }],
    skills: [
      { name: 'Drowning Song', effect: 'debuff', power: 4, cooldown: 9, range: 5, status: 'slowed' },
      { name: 'Riptide', effect: 'area', power: 9, cooldown: 11, range: 5, radius: 1, type: 'arcane' },
    ],
  }),
  // The Mirage Desert
  'tomb-stinger': levelledCreature({
    name: 'Tomb Stinger', art: 'desert-tomb-stinger', size: 'medium', description: 'A black-glass scorpion that buries itself under the sand and waits for footsteps.',
    behavior: 'guard', role: 'ambusher', level: 4, speed: 2.6, notice: 3, tough: 1.2, drops: [{ item: 'scarab-shell', chance: 0.4 }, { item: 'tonic', chance: 0.2 }],
    skills: [{ name: 'Venom Sting', effect: 'debuff', power: 5, cooldown: 9, range: 1, status: 'poisoned' }],
  }),
  'ash-vulture': levelledCreature({
    name: 'Ash Vulture', art: 'desert-ash-vulture', size: 'small', description: 'A ragged grey vulture, easy to bring down. It never comes alone.',
    behavior: 'pack', active: 'day', level: 3, speed: 3.3, notice: 4.5, tough: 0.5, drops: [{ item: 'ancient-linen', chance: 0.2 }],
  }),
  'mirage-djinn': levelledCreature({
    name: 'Mirage Djinn', art: 'desert-mirage-djinn', size: 'high', description: 'A spirit of heat and smoked glass. Strike at it, and it is already somewhere else.',
    behavior: 'guard', role: 'shooter', level: 5, speed: 2.4, notice: 4.5, tough: 1.2, drops: [{ item: 'sunstone-amulet', chance: 0.08 }, { item: 'tonic', chance: 0.3 }],
    skills: [
      { name: 'Step Between', effect: 'blink', power: 0, cooldown: 8, range: 3 },
      { name: 'Glass Fire', effect: 'bolt', power: 11, cooldown: 7, range: 5, status: 'burning' },
    ],
  }),
};

/** One hunt in each land, given by its first quest giver, that sends players to the new kinds. */
export const WILD_QUESTS: Record<string, QuestDef> = {
  'moss-shamans': {
    title: 'The Song in the Moss',
    giver: 'old-bramble',
    offer: 'Hear that humming under the roots? Moss shamans. While one sings, nothing near it stays hurt for long. Find three and quiet them, and the beasts they mend will fall like any other.',
    waiting: 'They hide behind the rest. Go for the singer first. Three moss shamans.',
    thanks: 'Listen. Only leaves now. You have learned what most hunters never do: it matters who you strike first.',
    goal: { kind: 'defeat', creature: 'moss-shaman', count: 3 },
    requires: 'mushroom-trouble',
    reward: { xp: 90, gold: 30, items: [{ item: 'tonic', qty: 2 }] },
  },
  'reef-spitters': {
    title: 'Brine and Spines',
    giver: 'marina',
    offer: 'Reef spitters have crawled up past the tide-line, and they sting my salvagers from four paces off. Clear out four of them. Do not stand still while they aim.',
    waiting: 'Bright spines, bad temper. Get close, or get behind a rock. Four reef spitters.',
    thanks: 'Not a sting on the whole crew today. Here, the sea owed you this.',
    goal: { kind: 'defeat', creature: 'reef-spitter', count: 4 },
    requires: 'crab-tolls',
    reward: { xp: 85, gold: 35, items: [{ item: 'pearl', qty: 1 }, { item: 'tonic', qty: 1 }] },
  },
  'tomb-stingers': {
    title: 'What Waits Under the Sand',
    giver: 'cactus-elder',
    offer: 'The sand has learned to bite. Tomb stingers lie buried on the old roads, and no traveller sees one until it strikes. Walk out there and wake three of them, on your terms.',
    waiting: 'You will not see them first. Keep a tonic ready and your feet moving. Three tomb stingers.',
    thanks: 'The road lies still again, and this time it is only sand. Drink, and rest.',
    goal: { kind: 'defeat', creature: 'tomb-stinger', count: 3 },
    requires: 'scarab-swarm',
    reward: { xp: 130, gold: 50, items: [{ item: 'tonic', qty: 3 }] },
  },
};

Object.assign(CREATURES, WILD_KINDS);
Object.assign(QUESTS, WILD_QUESTS);
