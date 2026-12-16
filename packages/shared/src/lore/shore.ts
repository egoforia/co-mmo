// What the people of the Sunlit Shore tell (lore/types.ts).
import type { NpcLore } from './types.ts';

export const SHORE_LORE: Record<string, NpcLore> = {
  marina: {
    role: 'Tide-otter salvager and trader',
    home: 'The Beach Stall, Sunlit Shore',
    topics: [
      {
        id: 'self',
        ask: 'How did you start trading wreck-salvage?',
        says: 'I was born in the shallows and I swim better than I walk. The sea gives up a little of every wreck each tide. Somebody has to pick it up before the crabs do. I keep a lantern on the stall so the drowned know where their things went.',
      },
      {
        id: 'fleets',
        ask: 'Why is the shore so full of wrecks?',
        tale: 'drowned-fleets',
        says: 'Because the admiral’s crabs will not let anyone land. Every hull out there was somebody trying. The galleon is the newest: the crew drowned and kept their posts, and they guard the captain’s chests still. I have looked through the portholes. I have not gone in. You might.',
      },
      {
        id: 'hint',
        ask: 'What should I look for in the sand?',
        says: 'Crab shells from the knights; armourers want them. Gull feathers, for fletchers. Pearls, if you are lucky or brave. And never pick up anything that hums. Hums mean wishstuff, and wishstuff out here usually belongs to someone who is not done with it.',
      },
    ],
  },
  'queen-nerissa': {
    role: 'Coral-leviathan queen, keeper of the Wishweavers',
    home: 'The Coral Halls, Sunlit Shore',
    topics: [
      {
        id: 'self',
        ask: 'What do you rule, beneath the waves?',
        says: 'The place where half-granted wishes sink. They settle in the deep and harden into memory-pearls. My halls keep them, sorted and sung over, so they are not lost. A queen of the forgotten, if you like. I prefer keeper.',
      },
      {
        id: 'pearls',
        ask: 'What is inside a memory-pearl?',
        after: 'self',
        says: 'A wish, and the one who made it, for as long as the pearl is held. Warm one in your paw and you may feel someone hoping for rain, or a child, or a ship home. Wishweavers trade them for secrets. We never trade the ones that still cry.',
      },
      {
        id: 'fleets',
        ask: 'What did the admiral wish for?',
        tale: 'drowned-fleets',
        opens: { quest: 'gull-raiders' },
        says: 'I have his pearl. ‘Let none take this shore from me.’ He meant his enemies. The Listener heard no exceptions. His own reinforcements broke on the reef the next morning, and he watched. Then he walked into the sea. His crabs are still holding the line for him.',
      },
    ],
  },
};
