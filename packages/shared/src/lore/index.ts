// Lore talk (docs/dialogue.md): what people tell when asked, which questions
// are open to whom, and which tellings of a tale a player has heard.
import { dayPart } from '../sky.ts';
import type { Character } from '../rpg/character.ts';
import { DESERT_LORE } from './desert.ts';
import { FROSTPEAK_LORE } from './frostpeak.ts';
import { HOLLOW_LORE } from './hollow.ts';
import { SANCTUM_LORE } from './sanctum.ts';
import { SHORE_LORE } from './shore.ts';
import { TALES } from './tales.ts';
import { WOODS_LORE } from './woods.ts';
import type { LoreTopic, NpcLore } from './types.ts';

export * from './types.ts';
export * from './stories.ts';
export { TALES } from './tales.ts';

/** What every person in the launch world can tell, by NPC id. Wished and editor people carry their own. */
export const LORE: Record<string, NpcLore> = {
  ...SANCTUM_LORE,
  ...WOODS_LORE,
  ...SHORE_LORE,
  ...DESERT_LORE,
  ...FROSTPEAK_LORE,
  ...HOLLOW_LORE,
};

/** Most passages a character keeps as heard; old ones fall off first. */
export const MAX_HEARD = 2000;

/** The key a heard passage is kept under: `npc:topic`. */
export function loreKey(npc: string, topic: string): string {
  return `${npc}:${topic}`;
}

/** Whether this character has heard this person's answer. */
export function heardLore(c: Character, npc: string, topic: string): boolean {
  return !!c.heard?.includes(loreKey(npc, topic));
}

/** Whether a question shows to this character now (`phase` is the day's, 0-1, sky.ts). */
export function topicOpen(c: Character, npc: string, topic: LoreTopic, phase: number): boolean {
  if (topic.after && !heardLore(c, npc, topic.after)) return false;
  const o = topic.opens;
  if (!o) return true;
  if (o.quest && !c.quests.some((q) => q.id === o.quest && q.done)) return false;
  if (o.level !== undefined && c.level < o.level) return false;
  if (o.calling && c.calling !== o.calling) return false;
  if (o.parts && !o.parts.includes(dayPart(phase))) return false;
  if (o.visited && !c.discovered.includes(o.visited)) return false;
  if (o.heard && !c.heard?.includes(o.heard)) return false;
  return true;
}

/** Writes a passage down as heard; true the first time. */
export function hearLore(c: Character, npc: string, topic: string): boolean {
  const key = loreKey(npc, topic);
  const heard = (c.heard ??= []);
  if (heard.includes(key)) return false;
  heard.push(key);
  if (heard.length > MAX_HEARD) heard.splice(0, heard.length - MAX_HEARD);
  return true;
}

/** Every telling of a tale across the launch world, as `npc:topic` keys. */
export function tellingsOf(tale: string, lore: Record<string, NpcLore> = LORE): string[] {
  return Object.entries(lore).flatMap(([npc, l]) => l.topics.filter((t) => t.tale === tale).map((t) => loreKey(npc, t.id)));
}

/** How many tellings of a tale this character has heard, of how many there are. */
export function taleProgress(c: Character, tale: string): { heard: number; of: number } {
  const all = tellingsOf(tale);
  return { heard: all.filter((k) => c.heard?.includes(k)).length, of: all.length };
}

/** A tale's title, or the id when it is not known. */
export function taleTitle(tale: string): string {
  return TALES[tale]?.title ?? tale;
}

/** Gives a wished person their stories (content.ts), or takes them away with none. */
export function setWishedLore(id: string, stories: LoreTopic[] | undefined, wisher?: string): void {
  if (stories?.length) LORE[id] = { role: wisher ? `Wished into the world by ${wisher}` : 'Wished into the world', home: '', topics: stories };
  else delete LORE[id];
}
