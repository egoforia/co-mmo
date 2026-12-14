import { describe, expect, it } from 'vitest';
import { CALLINGS, type CallingId } from '@co-mmo/shared';
import { balanceProblems, balanceTable, DAMAGE_CALLINGS, fight } from '../src/balance.ts';

// The balance test (docs/combat.md step 7): real fights on tiles. These are
// the floors no change should break; the full table (npm run balance,
// docs/balance.md) is for reading, and for deciding a balance pass.

const callings = Object.keys(CALLINGS) as CallingId[];

describe('balance on tiles', () => {
  // One test per level and scene, so each stays well inside its time limit
  // on a busy machine (the whole table at once ran past a minute in CI).
  it.each(['solo', 'pair'] as const)('every Calling beats one creature of its level alone, and two beat a tough one (%s)', { timeout: 60_000 }, (scene) => {
    const results = balanceTable([1, 10, 20], [scene]);
    for (const r of results) expect(r.won, `${r.calling} at ${r.level}, ${r.scene}`).toBe(true);
  });

  it('a Warden comes out of a fight with less hurt than a Duelist', { timeout: 60_000 }, () => {
    for (const level of [10, 20]) {
      const warden = fight('warden', level, 'solo');
      const duelist = fight('duelist', level, 'solo');
      expect(warden.hpLost).toBeLessThan(duelist.hpLost);
    }
  });

  it.each([10, 20])('keeps the damage Callings within 15% of each other at level %i', { timeout: 60_000 }, (level) => {
    // Only the damage Callings are held to each other, so only they fight here.
    expect(balanceProblems(DAMAGE_CALLINGS.map((calling) => fight(calling, level, 'steady')))).toEqual([]);
  });

  it.each([10, 20])('keeps a crowd of three deadly to every Calling at level %i', { timeout: 60_000 }, (level) => {
    const results = balanceTable([level], ['crowd']);
    expect(results).toHaveLength(callings.length);
    expect(balanceProblems(results)).toEqual([]);
  });

  it('says when the damage Callings drift apart', () => {
    const at = (calling: CallingId, dps: number) => ({ calling, level: 10, scene: 'steady' as const, won: true, seconds: 30, hpLost: 0, dps });
    expect(balanceProblems([at('duelist', 30), at('ranger', 31), at('wishweaver', 40)])[0]).toContain('Wishweaver deals 33% more');
    expect(balanceProblems([at('duelist', 30), at('ranger', 31), at('wishweaver', 34)])).toEqual([]);
  });

  it('fights the same way every time', () => {
    expect(fight('ranger', 10, 'crowd')).toEqual(fight('ranger', 10, 'crowd'));
    expect(callings).toHaveLength(5);
  });
});
