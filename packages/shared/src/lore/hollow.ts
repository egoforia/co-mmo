// What the people of Mushroom Hollow tell (lore/types.ts).
import type { NpcLore } from './types.ts';

export const HOLLOW_LORE: Record<string, NpcLore> = {
  'mother-morel': {
    role: 'Cervid elder and woodcarver',
    home: 'The Great Cap, Mushroom Hollow',
    topics: [
      {
        id: 'self',
        ask: 'What do you hear through your antlers?',
        says: 'The ground, child. Every root and thread beneath us once carried news: rain three valleys off, a fawn born, a tree fallen. My antlers took it in like a bell takes wind. Now I hear only near things, faintly, and the silence where the rest should be.',
      },
      {
        id: 'king',
        ask: 'Who was the Rootless King?',
        tale: 'rootless-king',
        says: 'The heart of the web. Not a king who ruled. A king who listened, and passed on what he heard, so no root was ever alone. When the Hush came it cut him from the threads, all at once. He walks his ring now, shouting into a silence only he can hear.',
      },
      {
        id: 'crown',
        ask: 'Can he be healed?',
        after: 'king',
        tale: 'rootless-king',
        opens: { quest: 'hollow-stalkers' },
        says: 'Not healed. Rested. His heart still reaches for the ground. Carried home and set gently in the soil, it may yet grow threads again. Some carvers would rather wear it as a crown. I will not stop them. I will only ask them to listen, now and then, to what it whispers.',
      },
      {
        id: 'hint',
        ask: 'What should I know before walking the Hollow?',
        says: 'Beetles swarm after dark and glow so you can count them; count them. Spore puffs burst when struck. The tall stalkers walk the same rounds every day, so learn the rounds. And the pools are only still until you step in. Walk around.',
      },
    ],
  },
};
