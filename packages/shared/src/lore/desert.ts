// What the people of the Mirage Desert tell (lore/types.ts). Words follow
// docs/world.md and the Style Bible's lore pillars: beastfolk voices, the
// Hush as forgetting, warmth at the hearth, under 60 words a passage.
import type { NpcLore } from './types.ts';

export const DESERT_LORE: Record<string, NpcLore> = {
  'cactus-elder': {
    role: 'Tortoise sage of the oasis',
    home: 'The Oasis, Mirage Desert',
    topics: [
      {
        id: 'self',
        ask: 'Who are you, Elder?',
        says: 'A tortoise who would not stop listening. I have drunk from this water for three dynasties, and every caravan that rested in my shade left a little of its talk with me. I walk little, and mostly at night. The dunes forget by day; I prefer to remember in the dark.',
      },
      {
        id: 'oasis',
        ask: 'Tell me of this oasis.',
        says: 'It was a court garden once, with fountains and singing birds. The court is dust, but the water kept its promise. Drink, rest, go on. If you dig where the reeds grow thickest you find old caravan bells, green with age. The caravans that carried them never came back for them.',
      },
      {
        id: 'sun-king',
        ask: 'How did the Sun King fall?',
        tale: 'sun-king',
        says: 'I was a hatchling when he made his wish. ‘Let my reign never end,’ he said, and the Listener heard him. His reign did not end. He did. Now his jackals march out each night to guard a throne of dust, and none of them knows the throne is empty.',
      },
      {
        id: 'tomb',
        ask: 'Who lies in the tomb now?',
        after: 'sun-king',
        says: 'Only his crown, and a cold disc of gold that was meant to be his sun. The scarabs gnaw at the gold and shine with it. Bring me none of it. Whatever the Sun King touched still wants to be obeyed.',
      },
    ],
  },
  'sultana-zahra': {
    role: 'Oasis Caracal regent, keeper of the Duelist blades',
    home: 'The Mirage Palace, Mirage Desert',
    topics: [
      {
        id: 'self',
        ask: 'How did you come to rule here?',
        says: 'Nobody else stayed. When the jackals first marched, the old court fled with its silks and its scribes. My mother was a palace blade, nothing more. She stood at the gate with a lamp and a sword, and in the morning the gate was still ours. So was the palace.',
      },
      {
        id: 'palace',
        ask: 'What is the Mirage Palace?',
        says: 'The last living court in the dunes. We keep the caravan roads open, and the lamps lit, and the old names said aloud each dusk. My ears hear sand shift a mile off. When the pyramid doors grind open at night, I hear that too.',
      },
      {
        id: 'sun-king',
        ask: 'What do the palace records say of the Sun King?',
        tale: 'sun-king',
        opens: { quest: 'scarab-swarm' },
        says: 'That he was not cruel, only afraid. Afraid of dying, of being forgotten, of the next king. His wish was a frightened wish. The Listener granted the words and not the heart. His guards still keep his law at night: no caravan crosses the waste. We break that law every evening.',
      },
      {
        id: 'blades',
        ask: 'Who were the Sun-court blades?',
        after: 'sun-king',
        says: 'His own guard, the first Duelists. When his reign turned to a curse, half stayed in the tomb with him. The other half came here and taught their daughters. Every Duelist you meet is a grandchild of that choice. Choose as well, when your Path comes.',
      },
    ],
  },
};
