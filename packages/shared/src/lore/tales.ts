// The big stories of the launch world, each told in pieces by people in
// different places (docs/world.md), so hearing one whole takes a journey.
import type { TaleDef } from './types.ts';

/** Every tale, by id; a topic's `tale` names one. */
export const TALES: Record<string, TaleDef> = {
  'listener-silence': { title: "The Listener's Silence", about: 'How the old God granted every wish it heard, and why it stopped answering.' },
  'sun-king': { title: "The Sun King's Wish", about: 'How a desert king wished to rule forever, and what still keeps his reign.' },
  mossgate: { title: 'The Fall of Mossgate', about: 'How the knights of Mossgate wished for an army that never tires, and lost their keep to it.' },
  'chained-demon': { title: 'The Chained Demon', about: 'The wish for a power to end every war, and the chains beneath the High Cathedral.' },
  'drowned-fleets': { title: 'The Drowned Fleets', about: 'The admiral who wished his beach held forever, and the wrecks that still keep the shore.' },
  'first-watch': { title: 'The First Watch and the Roc', about: 'The Falcon wind-watchers of Frostpeak and the guardian that forgot them.' },
  'rootless-king': { title: 'The Rootless King', about: 'The great mycelium under Mushroom Hollow, and the king the Hush cut from it.' },
};
