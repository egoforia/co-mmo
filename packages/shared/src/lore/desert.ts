// What the people of the Mirage Desert tell (lore/types.ts). Words follow
// docs/world.md and the Style Bible's lore pillars: beastfolk voices, the
// Hush as forgetting, warmth at the hearth, under 60 words a passage.
import type { NpcLore } from './types.ts';

export const DESERT_LORE: Record<string, NpcLore> = {
  'cactus-elder': {
    role: 'Night-blooming saguaro sage',
    home: 'The Oasis, Mirage Desert',
    topics: [
      {
        id: 'self',
        ask: 'Who are you, Elder?',
        says: 'A cactus that would not stop listening. My roots drink from water three dynasties old, and every caravan that rested in my shade left a little of its talk in me. I bloom only at night. The dunes forget by day; I prefer to remember in the dark.',
      },
      {
        id: 'sun-king',
        ask: 'How did the Sun King fall?',
        tale: 'sun-king',
        says: 'I was a seedling when he made his wish. ‘Let my reign never end,’ he said, and the Listener heard him. His reign did not end. He did. Now his jackals march out each night to guard a throne of dust, and none of them knows the throne is empty.',
      },
      {
        id: 'tomb',
        ask: 'Who lies in the tomb now?',
        after: 'sun-king',
        says: 'Only his crown, and a cold disc of gold that was meant to be his sun. The scarabs gnaw at the gold and shine with it. Bring me none of it. Whatever the Sun King touched still wants to be obeyed.',
      },
    ],
  },
};
