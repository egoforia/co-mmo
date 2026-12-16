// What the people of the Whispering Woods tell (lore/types.ts).
import type { NpcLore } from './types.ts';

export const WOODS_LORE: Record<string, NpcLore> = {
  'old-bramble': {
    role: 'Moss-quill hedge-apothecary',
    home: 'The Hollow Tree, Whispering Woods',
    topics: [
      {
        id: 'self',
        ask: 'What do you brew, Bramble?',
        says: 'Memory tonics, mostly. Night-spore, bitter root, a pinch of moth dust. Travellers on overgrown trails start forgetting their own names by the third day. One sip and they remember they have somewhere to be. My quills bristle when the spores are bad; they are bristling now.',
      },
      {
        id: 'woods',
        ask: 'Why do the trees whisper?',
        says: 'They are trying to remember who planted them. Half this forest grew in one night, on a wish, and a wish-grown tree never quite knows why it is here. Talk back to them if you like. It cannot hurt. Mind the black roots, though. Those ones have given up.',
      },
      {
        id: 'mossgate',
        ask: 'Did you know the knights of Mossgate?',
        tale: 'mossgate',
        says: 'I patched them up. Every one of them came through my door at some point, bleeding sap or blood. When the golems turned, the knights who were left came to me too, and I had nothing for that kind of wound. Only Alder stayed by the gate after. Stubborn hound.',
      },
      {
        id: 'hint',
        ask: 'Anything worth knowing out there?',
        says: 'Thorn wolves hunt at night, together, never alone. Walking mushrooms stamp on my herb beds by day. And a bark golem’s chest holds heartwood that hums. Carvers pay well for it, if you can bear to take it from something that was once loyal.',
      },
    ],
  },
  'sir-alder': {
    role: 'Iron-hound knight, last Warden of Mossgate',
    home: 'Mossgate Castle, Whispering Woods',
    topics: [
      {
        id: 'self',
        ask: 'Why do you still guard the gate?',
        says: 'Because I swore to. The keep is lost, the lords are dust, but an oath does not care. My shield had six crests on it once, one for each knight of my hall. The Hush took their names off it. My nose still knows their scent on the old stones.',
      },
      {
        id: 'mossgate',
        ask: 'What happened at Mossgate?',
        tale: 'mossgate',
        says: 'We were tired. That is the whole shame of it. We wished for soldiers who never tire, and the Listener grew them out of the forest itself. For one summer they were glorious. Then they forgot our banners, then our faces, then that we were not the enemy.',
      },
      {
        id: 'golems',
        ask: 'What became of the golems?',
        tale: 'mossgate',
        opens: { quest: 'mossgate-golems' },
        says: 'You saw. They still walk the gatehouse in a circle, as we drilled them. Each one carries the oath we carved into its heart. You did not destroy them, Wishbearer. You let them stop. I think, at the end, a few of them remembered me.',
      },
    ],
  },
};
