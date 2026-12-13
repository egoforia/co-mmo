import { BELT_KEYS, BELT_SIZE, CRAFTS, DEATH_DROP_CHANCE, ITEMS, ITEM_USE_MS, MAX_STACK, POISONED_HEALING, RECIPES, STATUSES, isTonic, type ItemDef } from '@co-mmo/shared';
import type { Chapter } from '../bible.ts';

// The in-game edition of docs/inventory.md's Tonics and Belt sections. The
// table comes from the shared items and recipes, so the book agrees with the game.

/** What one tonic does, in a few plain words. */
export function tonicWords(def: ItemDef): string {
  const d = def.drink ?? {};
  const parts: string[] = [];
  if (def.heal) parts.push(`heals ${def.heal}`);
  if (d.energy) parts.push(`gives ${d.energy} energy`);
  if (d.cleanse) parts.push('clears every ailment');
  if (d.status) {
    const s = STATUSES[d.status];
    const strength = d.status === 'shielded' && d.amount ? ` for ${d.amount}` : d.status === 'graced' && d.amount ? `, healing ${d.amount} a second` : '';
    parts.push(`${s.name}${strength} for ${d.seconds ?? s.seconds} seconds`);
  }
  return parts.join(', ') || 'nothing yet';
}

/** Who can make it: "Herbalism 5", or empty when nobody can. */
function madeBy(id: string): string {
  return Object.values(RECIPES)
    .filter((r) => r.result.item === id && r.craft)
    .map((r) => `${CRAFTS[r.craft!].name} ${r.level}`)
    .join(', ');
}

/** Every tonic in the game, the plainest first. */
function tonicIds(): string[] {
  return Object.keys(ITEMS).filter((id) => isTonic(ITEMS[id]!)).sort((a, b) => (ITEMS[a]!.value ?? 0) - (ITEMS[b]!.value ?? 0));
}

export const TONICS_CHAPTER: Chapter = {
  id: 'tonics',
  title: 'Tonics and the Belt',
  html: () => `
    <h2>Tonics and the Belt</h2>
    <p>A tonic is anything you drink, eat or burn for a quick help in a fight. Some heal, some give energy, some lend you a blessing for a few seconds, and one clears what ails you.</p>
    <table>
      <tr><th>Tonic</th><th>What it does</th><th>Made by</th></tr>
      ${tonicIds().map((id) => `<tr><td>${ITEMS[id]!.name}</td><td>${tonicWords(ITEMS[id]!)}</td><td>${madeBy(id) || 'found or bought'}</td></tr>`).join('')}
    </table>
    <ul>
      <li><b>Taking one</b> is instant, but no more than ${Math.round(1000 / ITEM_USE_MS)} a second, from the bag or the belt alike.</li>
      <li><b>Nothing wasted:</b> a tonic that would do nothing (full health, full energy, nothing to clear, a blessing already longer and stronger) stays in your bag.</li>
      <li><b>Poison</b> spoils healing: a heal does ${Math.round(POISONED_HEALING * 100)}% while you are Poisoned.</li>
      <li><b>Stunned</b> means you cannot act, so you cannot drink your way out of it.</li>
      <li><b>For a friend:</b> pick another player and a tonic used from your bag goes to them if they stand close. From the belt, hold <b>Shift</b> with the key.</li>
      <li>The Ashwort Purge does not lift the weakness of a fall: that is the price of dying.</li>
    </ul>
    <h3>The belt</h3>
    <p>Your belt is a pouch of ${BELT_SIZE} pockets outside your bag, on the keys <b>${BELT_KEYS.join('</b>, <b>')}</b>. Anything you use can go on it: tonics, scrolls and tools, but not gear or materials. Each pocket holds one stack of up to ${MAX_STACK}.</p>
    <ul>
      <li><b>Filling it:</b> drag a stack from your bag onto a pocket, or pick it in the bag and press its key, or choose "Put on belt key" from its menu. The same thing tops the pocket up; something else swaps places with it.</li>
      <li><b>Using it:</b> press the key or click the pocket. Right-click a pocket to put it back in your bag.</li>
      <li><b>When you fall:</b> the belt has its own ${Math.round(DEATH_DROP_CHANCE * 100)}% chance to be dropped with your body, all three pockets at once, apart from the bag's.</li>
    </ul>`,
};
