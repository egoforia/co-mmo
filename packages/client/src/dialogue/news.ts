// Whether someone has something the player has not heard yet, for the
// diamond before their name over their head (world-scene/npc-look.ts).
// Worked out in the browser from the shared lore and the player's own
// character, the same rules the server answers by (lore/index.ts).
import { LORE, heardLore, topicOpen, type Character } from '@co-mmo/shared';

/** True when one of this person's open questions has not been heard. */
export function hasNews(c: Character | null, npc: string, phase: number): boolean {
  const lore = LORE[npc];
  if (!c || !lore) return false;
  return lore.topics.some((t) => !heardLore(c, npc, t.id) && topicOpen(c, npc, t, phase));
}
