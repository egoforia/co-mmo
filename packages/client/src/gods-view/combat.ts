// The Combat tab (Owner): how fights play in every land, the Owner's choices
// rather than the code's (shared combat-rules.ts, docs/combat.md).

import { CHASE_LENGTH_RANGE, MONSTER_STRENGTH_RANGE, type CombatRules } from '@co-mmo/shared';
import { api, toast, type Handled, type Tab } from './core.ts';

async function combat(): Promise<string> {
  const { rules } = await api<{ rules: CombatRules }>('combat');
  return `
    <h2>Combat</h2>
    <p class="note">Everyone moves on tiles. Swords and claws reach the eight tiles around you, spears and greatswords two tiles straight ahead, and bows, wands and spells as far as they say, as long as nothing tall stands in the way.</p>
    <form id="combat-form" class="form">
      <label class="check"><input type="checkbox" name="bodiesBlockShots"${rules.bodiesBlockShots ? ' checked' : ''}> Bodies block arrows and spells: a shot stops at the first creature, player or person in its line, so a friend standing in front of a monster shields it</label>
      <label>Monster strength <input type="number" name="monsterStrength" step="0.05" min="${MONSTER_STRENGTH_RANGE[0]}" max="${MONSTER_STRENGTH_RANGE[1]}" value="${rules.monsterStrength}"></label>
      <p class="note">Every monster's health and blows, times this. 1 is each kind as it was made; 1.25 makes every fight a good deal harder.</p>
      <label>Chase length <input type="number" name="chaseLength" step="0.25" min="${CHASE_LENGTH_RANGE[0]}" max="${CHASE_LENGTH_RANGE[1]}" value="${rules.chaseLength}"></label>
      <p class="note">How long and how far monsters follow you, times this. 1 is 8 tiles from home and 20 seconds; 2 is 16 tiles and 40 seconds.</p>
      <button type="submit">Save</button>
    </form>`;
}

async function submit(form: HTMLFormElement, f: Record<string, string>): Promise<Handled> {
  if (form.id !== 'combat-form') return false;
  const { rules } = await api<{ rules: CombatRules }>('combat', 'PUT', { bodiesBlockShots: f.bodiesBlockShots === 'on', monsterStrength: Number(f.monsterStrength), chaseLength: Number(f.chaseLength) });
  toast(`Saved for every land. ${rules.bodiesBlockShots ? 'Bodies block arrows and spells' : 'Arrows and spells fly over everyone'}; monsters at ${rules.monsterStrength} times their strength, chasing ${rules.chaseLength} times as long.`);
  return true;
}

export const combatTab: Tab = { id: 'combat', label: 'Combat', ownerOnly: true, page: combat, submit };
