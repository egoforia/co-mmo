import { POISONED_HEALING, STATUSES, cleanse, maxEnergy, maxHp, statusOf, type ItemDef } from '@co-mmo/shared';
import { afflictPlayer } from './statuses.ts';
import type { PlayerState, RegionState } from './state.ts';

// Taking a tonic (docs/inventory.md, Tonics): health, energy, a helpful
// status or a cleanse. The kit checks the bag and the use cap first; this
// only says whether it would help and then does it.

/**
 * Why `m` would get nothing from the tonic now, in words for `who` (their
 * name, or undefined when it is the drinker), or undefined when it helps.
 */
export function wouldWaste(s: RegionState, m: PlayerState, def: ItemDef, who?: string): string | undefined {
  const ch = m.character;
  const d = def.drink ?? {};
  const hurt = !!def.heal && ch.hp < maxHp(ch);
  const tired = !!d.energy && ch.energy < maxEnergy(ch);
  const ailing = !!d.cleanse && m.statuses.some((st) => STATUSES[st.id].harmful && st.until > s.now());
  const better = !!d.status && helpsMore(s, m, def);
  if (hurt || tired || ailing || better) return undefined;
  const are = who ? `${who} is` : 'You are';
  if (d.status) return `${are} already ${STATUSES[d.status].name} for longer.`;
  if (def.heal) return `${are} already at full health.`;
  if (d.energy) return `${are} already full of energy.`;
  return who ? `${who} has no ailment to clear.` : 'You have no ailment to clear.';
}

/** Whether the tonic's status would last longer or be stronger than the one `m` has now. */
function helpsMore(s: RegionState, m: PlayerState, def: ItemDef): boolean {
  const d = def.drink!;
  const now = s.now();
  const old = statusOf(m, d.status!, now);
  if (!old) return true;
  const seconds = d.seconds ?? STATUSES[d.status!].seconds;
  return old.until < now + seconds * 1000 || (d.amount ?? 0) > (old.amount ?? 0);
}

/**
 * Gives `m` everything the tonic does. Its status names no giver, so a
 * Bellkeeper's own Grace cast (and Overtone) stays theirs alone.
 */
export function takeTonic(s: RegionState, m: PlayerState, def: ItemDef): void {
  const ch = m.character;
  const d = def.drink ?? {};
  const now = s.now();
  if (def.heal) {
    // Poison spoils every heal, a tonic's too.
    const heal = Math.round(def.heal * (statusOf(m, 'poisoned', now) ? POISONED_HEALING : 1));
    ch.hp = Math.min(maxHp(ch), ch.hp + heal);
  }
  if (d.energy) ch.energy = Math.min(maxEnergy(ch), ch.energy + d.energy);
  if (d.cleanse) cleanse(m);
  if (d.status && afflictPlayer(s, m, d.status, d.seconds, d.amount !== undefined ? { amount: d.amount } : {})) {
    // A tonic that lengthens a Bellkeeper's Grace makes it nobody's: it no
    // longer blocks their next cast or rings as their Overtone.
    const st = statusOf(m, d.status, now);
    if (st) delete st.by;
  }
  m.dirty = true;
}
