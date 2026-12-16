// The big stories of the launch world, each told in pieces by people in
// different places (docs/world.md), so hearing one whole takes a journey.
import type { TaleDef } from './types.ts';

/** Every tale, by id; a topic's `tale` names one. */
export const TALES: Record<string, TaleDef> = {
  'sun-king': { title: "The Sun King's Wish", about: 'How a desert king wished to rule forever, and what still keeps his reign.' },
};
