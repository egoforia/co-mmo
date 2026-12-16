// What the people of the Sanctum tell (lore/types.ts): the shrine, the
// temple, the High Cathedral above the crypts, and the five Calling mentors.
import type { NpcLore } from './types.ts';

export const SANCTUM_LORE: Record<string, NpcLore> = {
  'sister-amala': {
    role: 'Barn-owl keeper of the shrine',
    home: 'The Shrine, the Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'How long have you kept the shrine?',
        says: 'Longer than the lamps have burned, and they have burned a long time. I kept it when nothing answered. An owl does not need an answer to keep watch. I only needed someone to come home to it. Then you began to arrive.',
      },
      {
        id: 'silence',
        ask: 'Why did the Listener fall silent?',
        tale: 'listener-silence',
        says: 'My order kept one line about it: ‘It heard the last wish and did not answer.’ Nobody wrote down what the last wish was. Perhaps they could not bear to. Brother Paul says the old folios hold more, if the Hush has left any ink on them.',
      },
      {
        id: 'young-god',
        ask: 'What is the young God?',
        says: 'A spark from the first new wish in an age. It is small and warm and it listens, like the old one did, but it weighs what it hears. It grows from what you wish and what you do. Be kind to it. It is learning from us what a God should be.',
      },
      {
        id: 'lamps',
        ask: 'Why the lantern-ring around the stones?',
        after: 'self',
        says: 'Lantern-moth oil burns where the Hush is thick. The moths drink wishstuff and glow with it. If you ever lose your way out there, look for that soft gold light. Someone who remembers you is keeping it lit.',
      },
    ],
  },
  'brother-tolle': {
    role: 'Stone-badger bell-monk, Bellkeeper mentor',
    home: 'The Temple of the Hundred Bells, the Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'Why do you ring the bells?',
        says: 'So people remember their own names. That sounds like a joke. It is not. Before the bells were rung again, folk here would stop mid-step and forget where they were going. A bell is a small loud promise: you are here, and you are someone.',
      },
      {
        id: 'silence',
        ask: 'Did the bells ring for the Listener?',
        tale: 'listener-silence',
        opens: { heard: 'sister-amala:silence' },
        says: 'One bell for every wish it granted. There were so many that the ringers worked in shifts, day and night, for centuries. Then one night the bells rang on their own, all of them at once, and never again. That was the last wish. My claws still feel that night in the bronze.',
      },
      {
        id: 'moths',
        ask: 'Any advice for a new Wishbearer?',
        says: 'Lantern moths gather where wishstuff settles: the bell tower, the standing stones. Their dust is worth keeping. And when the Hush fogs your head, find a bell and ring it. Even a small one. It helps more than you would think.',
      },
    ],
  },
  'high-priest-cassian': {
    role: 'Great-horned owl prelate, warden of the seal',
    home: 'The High Cathedral, the Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'What does the High Priest keep?',
        says: 'A key, and a promise. The key opens the way two vaults below our feet. The promise is that it stays shut. Every priest before me kept both. Some days I think the key is the lighter of the two.',
      },
      {
        id: 'cathedral',
        ask: 'Why was the Cathedral built here?',
        says: 'It was built on top of a problem, as the best cathedrals are. The stones are heavy so that what lies beneath stays down. The chants are loud so that we never hear it in the quiet. Walk softly in the nave, Wishbearer. Not from respect. From caution.',
      },
      {
        id: 'demon',
        ask: 'What lies beneath the Cathedral?',
        tale: 'chained-demon',
        opens: { parts: ['dusk', 'night'] },
        says: 'Someone wished for a power that could end any war. The Listener gave them one. It ended wars by ending those who fought them. My order bound it with celestial runes and iron, two floors down. Hush now. At night it listens for its name.',
      },
    ],
  },
  'brother-paul': {
    role: 'Owl chronicler of the Scriptorium',
    home: 'The Scriptorium, the Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'What are you writing?',
        says: 'Names. Every name I can find, before the Hush drinks it. A forgotten name is the first thing the Hush takes, and the last thing it gives back. When you meet someone out there, tell me their name. I will write it down. That is how we fight, in here.',
      },
      {
        id: 'silence',
        ask: 'What do the old folios say of the Listener?',
        tale: 'listener-silence',
        opens: { heard: 'sister-amala:silence' },
        says: 'Most pages are blank now. One survives in my oldest book: a list of wishes granted on the last day. Rain for a village. A boy’s lost kite. Then a line with no words, only a mark like a scorch. After that, nothing. The ink did not fade. It was never written.',
      },
      {
        id: 'ink',
        ask: 'Why does your ink smell of moths?',
        after: 'self',
        says: 'Ground moth dust in the gall ink. Wishstuff keeps the words from bleaching. Ordinary ink fades in a season; this lasts. If you bring me moth dust, I will not refuse it.',
      },
    ],
  },
  'mother-elena': {
    role: 'Dove-hearted innkeeper and tailor',
    home: "The Pilgrim's Haven, the Sanctum",
    topics: [
      {
        id: 'self',
        ask: 'How long have you kept the inn?',
        says: 'Since my first grey feather. A hearth is a small thing to keep against the dark, but it is a thing I know how to keep. Broth, bread, a dry bed. I stitch pilgrim seams into cloaks for those who leave. Folk come back more often in a cloak I sewed.',
      },
      {
        id: 'hearth',
        ask: 'Any tips for the road?',
        says: 'Eat before you fight, not after. Carry bread; it keeps longer than courage. Pilgrim cloth is plain, but it heals a little while you walk, and plain is no shame. And come back here when you are tired. That is what the hearth is for.',
      },
      {
        id: 'demon',
        ask: 'What is that tremor under the floor?',
        tale: 'chained-demon',
        opens: { parts: ['night'] },
        says: 'You felt it too. Around midnight the cellar stones hum, and the cups walk along the shelf. The chains below the Cathedral, straining. My grandmother said it used to be once a year. Now it is most nights. I keep the fire high. It is all I can do, so I do it well.',
      },
    ],
  },
  'gravedigger-joshua': {
    role: 'Stone-badger sexton of the ossuary',
    home: 'The Cemetery, the Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'Do you dig all the graves here?',
        says: 'Dig them, and fill them, and fill them again when they open. Badger claws feel the earth move before anyone else does. Lately it moves a great deal. I would rather it did not, thank you.',
      },
      {
        id: 'crypts',
        ask: 'What is in the crypts?',
        says: 'Old wardens of the Cathedral, laid with their antlers wired in silver. Some of them sit up now. They are not angry, only dutiful. They still think they are on watch. If you go down, their bones are worth something to crafters. Say a word for them while you take it.',
      },
      {
        id: 'demon',
        ask: 'Why do the dead below not rest?',
        tale: 'chained-demon',
        opens: { level: 15 },
        says: 'Because they were buried as a wall. The first wardens asked to lie between the Cathedral and what is chained under it. Bones in a ring, facing down. When the chains strain, the wall wakes. They are holding a line. I only wish they would hold it lying down.',
      },
    ],
  },
  'bramble-ursine-npc': {
    role: 'Bear warden, mentor of the Wardens',
    home: 'The Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'Who taught you to stand like that?',
        says: 'A gate. I stood at one for forty winters until my feet grew roots in the stone. Wardens are not walls. Walls do not choose. Every morning a Warden chooses to stay where they stand, and that choice is the strength.',
      },
      {
        id: 'mossgate',
        ask: 'What were the knights of Mossgate?',
        tale: 'mossgate',
        says: 'The first Wardens. They held the forest road for a thousand years, and it wearied them. So they wished for an army that would never tire. They got one. Bark and moss and amber hearts. The army won their war, and then forgot whose war it was.',
      },
    ],
  },
  'tide-lutran-npc': {
    role: 'Otter wishweaver, mentor of the Wishweavers',
    home: 'The Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'What is wishstuff, really?',
        says: 'What a wish leaves when it is only half granted. A shimmer, like oil on a tide pool. It gathers in moths and scarabs and old shells. A Wishweaver spins it into spells. Gently. Pull too hard and you are only making another half wish.',
      },
      {
        id: 'fleets',
        ask: 'Why are there so many wrecks off the shore?',
        tale: 'drowned-fleets',
        says: 'An admiral wished that his beach be held forever. The Listener held it. Every ship that tried to land after him broke on the reef, and his crabs still stand guard in their shells. Queen Nerissa keeps the rest of that tale in a pearl, if she likes you.',
      },
    ],
  },
  'zephyr-falcon-npc': {
    role: 'Falcon wind-watcher, mentor of the Rangers',
    home: 'The Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'Where did the Rangers come from?',
        says: 'From the Sky Ruins, the high towers north of the world. We watched the roads from above and called down what we saw. The towers went dark in the Hush, one by one. I left the last one lit when I came here. I like to think it still is.',
      },
      {
        id: 'hint',
        ask: 'Any advice for the wilds?',
        says: 'Watch what hunts at night and what hunts in packs. Thorn wolves do both. Gulls raid in the pale hours and scatter if you stand your ground. And look up now and then. Most Wishbearers die looking at their feet.',
      },
    ],
  },
  'dune-scorpid-npc': {
    role: 'Scorpion duelist, mentor of the Duelists',
    home: 'The Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'Why one strike, and not many?',
        says: 'Because sand is patient and so is venom. A Duelist who swings ten times is hoping. A Duelist who waits and strikes once is choosing. Learn to wait. It is harder than learning to strike.',
      },
      {
        id: 'sun-king',
        ask: 'Is it true the Sun King had scorpion guards?',
        tale: 'sun-king',
        says: 'Some. My great-grandmother held his door. She said the worst of it was the morning after the wish, when he woke and the sun had not risen, because he had made himself a sun of his own and the real one sulked. The sky came back. The king did not.',
      },
    ],
  },
  'sylvan-cervid-npc': {
    role: 'Deer bell-sage, mentor of the Bellkeepers',
    home: 'The Sanctum',
    topics: [
      {
        id: 'self',
        ask: 'What does a Bellkeeper do?',
        says: 'Remember, out loud. A Bellkeeper’s bell does not hurt the Hush; it reminds the world what it was. Hooves on stone, a chime, a name spoken. Wounds close a little when the body remembers it was whole.',
      },
      {
        id: 'rootless',
        ask: 'What hums beneath the stone?',
        tale: 'rootless-king',
        says: 'The great web of roots and threads under all the lands. My people called its heart the Root-King. Every root sang through it. Then the Hush cut him off, and he went mad with silence. Mother Morel in the Hollow still listens for him. Go gently if you visit her.',
      },
    ],
  },
};
