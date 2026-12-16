// What the people of Frostpeak tell (lore/types.ts).
import type { NpcLore } from './types.ts';

export const FROSTPEAK_LORE: Record<string, NpcLore> = {
  ysolde: {
    role: 'Falcon elder and leatherworker',
    home: 'The storm-road fire, Frostpeak',
    topics: [
      {
        id: 'self',
        ask: 'Why do you keep a fire out here?',
        says: 'Because the road needs one. Climbers come up half frozen and too proud to say so. I tan hides, I mend boots, and I watch who reaches the top. The ones who share the fire live. The ones who walk past it usually come back down another way.',
      },
      {
        id: 'watch',
        ask: 'Who were the First Watch?',
        tale: 'first-watch',
        says: 'Falcons who kept the beacons of Mount Zephyr. When the Listener still answered, they lit a fire for every wish they saw rise, so the whole world knew it had been heard. Then the beacons went out, one by one. My grandmother lit the last. Nobody lit it again.',
      },
      {
        id: 'wisps',
        ask: 'Where do the ice wisps come from?',
        says: 'Up from the drafts under the mountain, where the cold has nowhere else to go. They like warmth and they hate it. A wisp near a nest is curious; a wisp in a nest is a frozen egg. Strike them fast. They shatter rather than flee.',
      },
    ],
  },
  kaen: {
    role: 'Talon-mason of Mount Zephyr',
    home: 'The mason’s yard, Frostpeak',
    topics: [
      {
        id: 'self',
        ask: 'Why carve names so deep?',
        says: 'Because the Hush wears things smooth. Faces, songs, names. A name cut a thumb deep in slate-marble lasts longer than the one who wore it. I carve for the dead, mostly. Sometimes for the living who are afraid they will be forgotten. I charge them more.',
      },
      {
        id: 'watch',
        ask: 'Are any of the First Watch carved here?',
        tale: 'first-watch',
        says: 'All of them, on the beacon stair. Three hundred names. The last line is unfinished: a name begun and never ended, the chisel marks still sharp. My master said that was the night the Roc stopped answering the horn. Nobody knows whose name it was meant to be.',
      },
      {
        id: 'hint',
        ask: 'Is there anything worth finding up here?',
        after: 'watch',
        says: 'Silver. The Watch wore it, harnessed it, and buried their dead in it. Most went down into the Sunken Drafts when the vaults flooded with cold. Kip goes down there. Ask him what he has seen glinting, and do not let him tell you it was only ice.',
      },
    ],
  },
  kip: {
    role: 'Spelunker of the Sunken Drafts',
    home: 'The western descent, Frostpeak',
    topics: [
      {
        id: 'self',
        ask: 'Why go down when everyone else climbs?',
        says: 'Because nobody else does! Up top is all wind and pride. Down here the mountain breathes, and the breath smells of things nobody has touched in a hundred years. I have a rope, a lamp, and very good spikes. That is the whole of my wisdom.',
      },
      {
        id: 'vaults',
        ask: 'What are the vaults below?',
        tale: 'first-watch',
        says: 'Where the Watch slept, and where they kept the Roc’s silver. When the beacons failed, the cold came up through the floors and froze everything as it was. Cups on tables. Harness on hooks. A horn half-raised. Whatever happened, it happened fast, and nobody came back for it.',
      },
      {
        id: 'roots',
        ask: 'What is under the drafts?',
        after: 'vaults',
        tale: 'rootless-king',
        opens: { level: 6 },
        says: 'Roots. Not tree roots: grey threads thick as rope, coming up through the rock from the south. They used to hum, the old maps say. Now they twitch when you touch them, like something asleep and dreaming badly. I stopped touching them.',
      },
    ],
  },
  sula: {
    role: 'Feather-weaver of the Loom-Terraces',
    home: 'The Loom-Terraces, Frostpeak',
    topics: [
      {
        id: 'self',
        ask: 'What do you weave?',
        says: 'Oaths, mostly. A Falcon cloak is a promise you wear: whose you are, what you keep. Wool for warmth, plume for flight, silver thread for the promise. The thread is the hard part. Nobody spins it any more, so I unpick the old ones and spin them again.',
      },
      {
        id: 'mantles',
        ask: 'Who wore the old mantles?',
        tale: 'first-watch',
        opens: { quest: 'frostpeak-sunken-drafts' },
        says: 'The Watch, when they stood the beacons. The Roc knew them by their mantles more than their faces, they say: the scent of frost-pine and silver. When the mantles went into the vaults, she had nothing to know them by. I think that is all a guardian forgetting is.',
      },
    ],
  },
  aurius: {
    role: 'Falcon elder, keeper of the astrolabe',
    home: 'The Eyrie, Frostpeak',
    topics: [
      {
        id: 'self',
        ask: 'What does your astrolabe measure?',
        says: 'Beacons. Not stars. In the Listener’s age every wish rose like a spark and the Watch charted them all. Mine still turns toward the few that burn: here, the Sanctum, a faint one far south. I log them each night. Someone should know which hopes are still awake.',
      },
      {
        id: 'roc',
        ask: 'What was the Roc to the Watch?',
        tale: 'first-watch',
        says: 'Their answer. A Falcon who saw a wish rise blew the horn, and the Roc carried word of it across the peaks faster than wind. She was wished into being for that, by the first Watcher. When the wishes stopped, she had no word to carry. Imagine waking every day to no purpose.',
      },
      {
        id: 'south',
        ask: 'What is the faint beacon in the south?',
        after: 'self',
        opens: { level: 10 },
        says: 'It burns beneath the sand, not on it. The Watch’s charts mark the Mirage Desert with a crown and a closed eye. Whatever wish still burns down there has been burning a long time, and it does not want to be found. Which is usually why someone should find it.',
      },
    ],
  },
  vail: {
    role: 'Watcher on the Crown of the Wind',
    home: 'The Crown of the Wind, Frostpeak',
    topics: [
      {
        id: 'self',
        ask: 'How long have you kept watch?',
        says: 'Since I was a fledgling with frost on my first feathers. I was told to watch for the Roc, so I watch. Most days I see weather. Some dusks I see a white shape on the northern crag, and I raise my wing, and she does not raise hers.',
      },
      {
        id: 'horn',
        ask: 'What happened to the Watch’s horn?',
        tale: 'first-watch',
        opens: { level: 8 },
        says: 'It was blown the night the beacons failed, and the Roc came, and there was no wish to carry. The Watcher who blew it had wished for one thing only: that she would never leave us. The Listener heard. She has never left. She simply forgot why she stayed.',
      },
    ],
  },
};
