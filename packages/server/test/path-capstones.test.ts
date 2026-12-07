import { describe, expect, it } from 'vitest';
import { maxHp } from '@co-mmo/shared';
import { hero, hp, notices, of, setup, statusIds } from './path-helpers.ts';

// The level-20 skill of each Path (docs/classes/*.md): what each one does
// beyond its data, in region/paths/*.ts. The level-10 skills are in
// paths.test.ts.

/** Starts a fight beside Mara (outside any safe area) and waits for the creature's first blow. */
function takeABlow({ region, foe, at, tick, me }: ReturnType<typeof setup>): void {
  region.map.safe = [];
  region.placeCreature(foe, at.x + 1, at.y);
  region.handle('a', { t: 'attack', target: foe });
  for (let i = 0; i < 40 && me().hp === maxHp(me()); i++) tick(0.1);
  expect(me().hp).toBeLessThan(maxHp(me()));
}

const hitsBy = (conn: Parameters<typeof of>[0], ability: string) => of(conn, 'hit').filter((h) => h.ability === ability);

describe('Path skills at level 20', () => {
  it('Last Knight: Unyielding for 8 seconds, then heals 30%', () => {
    const { region, conn, use, tick, me } = setup(hero('warden', 20, 'oakheart'));
    use('last-knight');
    expect(statusIds(region, 'a')).toContain('unyielding');
    me().hp = 10;
    tick(8.2);
    expect(statusIds(region, 'a')).not.toContain('unyielding');
    expect(me().hp).toBeGreaterThanOrEqual(10 + Math.round(maxHp(me()) * 0.3) - 1);
    expect(notices(conn)).toEqual(expect.arrayContaining([expect.stringMatching(/^Last Knight ends, and you recover \d+ health\.$/)]));
  });

  it('Sunfall Dance: Hidden while it strikes five times, sharing the blows between creatures', () => {
    const { region, conn, foe, others, at, use, tick } = setup(hero('duelist', 20, 'sunblade'));
    const second = others[0]!;
    region.placeCreature(foe, at.x + 1, at.y);
    region.placeCreature(second, at.x + 2, at.y);
    use('sunfall-dance', foe);
    expect(statusIds(region, 'a')).toContain('hidden');
    tick(2.5);
    const dance = hitsBy(conn, 'sunfall-dance');
    expect(dance.length).toBe(5);
    expect(new Set(dance.map((h) => h.target))).toEqual(new Set([foe, second]));
  });

  it('Dune Tempest: hits everything close every half second, and keeps Roots off', () => {
    const { region, conn, foe, others, at, use, tick } = setup(hero('duelist', 20, 'sandstorm'));
    const far = others[0]!;
    region.placeCreature(foe, at.x + 1, at.y);
    region.placeCreature(far, at.x + 6, at.y);
    region.afflict('a', 'rooted', 10);
    use('dune-tempest');
    expect(statusIds(region, 'a')).not.toContain('rooted');
    expect(region.afflict('a', 'rooted', 1)).toBe(false);
    const before = hp(region, far);
    tick(4.2);
    expect(hitsBy(conn, 'dune-tempest').filter((h) => h.target === foe).length).toBeGreaterThanOrEqual(7);
    expect(hp(region, far)).toBe(before);
  });

  it('Skyfall Arrow: lands after the draw, on the spot the creature stood', () => {
    const { region, conn, foe, at, use, tick } = setup(hero('ranger', 20, 'windeye'));
    region.placeCreature(foe, at.x + 4, at.y);
    region.afflict(foe, 'rooted', 10);
    const before = hp(region, foe);
    use('skyfall-arrow', foe);
    expect(notices(conn).at(-1)).toBe('You draw Skyfall Arrow...');
    tick(1);
    expect(hp(region, foe)).toBe(before);
    tick(1);
    expect(hp(region, foe)).toBeLessThan(before);
    expect(hitsBy(conn, 'skyfall-arrow').map((h) => h.target)).toEqual([foe]);
  });

  it('Stampede: runs down the line, knocks creatures back and Slows them', () => {
    const { region, foe, at, use } = setup(hero('ranger', 20, 'wildkin'));
    region.placeCreature(foe, at.x + 3, at.y);
    const before = hp(region, foe);
    use('stampede', foe);
    expect(hp(region, foe)).toBeLessThan(before);
    expect(statusIds(region, foe)).toContain('slowed');
    expect(region.creature(foe)!.x).toBeGreaterThan(at.x + 4.5);
  });

  it('Starfall: six Woven stars over 3 seconds, leaving 3 Weave', () => {
    const { region, conn, foe, at, use, tick } = setup(hero('wishweaver', 20, 'stormcaller'));
    region.placeCreature(foe, at.x + 4, at.y);
    region.afflict(foe, 'rooted', 10);
    use('starfall', foe);
    expect(region.gauge('a')).toMatchObject({ id: 'weave', pips: 3 });
    tick(3.2);
    expect(hitsBy(conn, 'starfall').length).toBe(6);
    expect(notices(conn)).toContain('Starfall: the stars fall, woven of all three threads.');
  });

  it('Rewrite: refused when there is nothing to undo', () => {
    const { region, conn, foe, at, use, me } = setup(hero('wishweaver', 20, 'threadbinder'));
    region.placeCreature(foe, at.x + 3, at.y);
    const energy = me().energy;
    use('rewrite', foe);
    expect(notices(conn).at(-1)).toMatch(/has dealt no damage in the last 3 seconds\.$/);
    use('rewrite');
    expect(notices(conn).at(-1)).toBe('There is nothing to undo from the last 3 seconds.');
    expect(me().energy).toBe(energy);
  });

  it('Rewrite: on yourself, heals what the last 3 seconds took', () => {
    const t = setup(hero('wishweaver', 20, 'threadbinder'));
    const { conn, use, me } = t;
    takeABlow(t);
    const hurt = me().hp;
    use('rewrite');
    expect(me().hp).toBeGreaterThan(hurt);
    expect(notices(conn).at(-1)).toMatch(/^Rewrite undoes the last 3 seconds: \+\d+ health\.$/);
  });

  it('Rewrite: on a creature, it takes back every blow it dealt', () => {
    const t = setup(hero('wishweaver', 20, 'threadbinder'));
    const { region, conn, foe, use } = t;
    takeABlow(t);
    const before = hp(region, foe);
    use('rewrite', foe);
    expect(hp(region, foe)).toBeLessThan(before);
    expect(hitsBy(conn, 'rewrite').at(-1)).toMatchObject({ target: foe });
    expect(notices(conn).at(-1)).toMatch(/takes back every blow it dealt\.$/);
  });

  it('Great Bell of Waking: heals you even when no one else is near', () => {
    const { conn, use, me } = setup(hero('bellkeeper', 20, 'dawnbell'));
    me().hp = 10;
    use('great-bell-of-waking');
    expect(me().hp).toBeGreaterThan(10);
    expect(notices(conn).at(-1)).toBe('Great Bell of Waking rings out: 1 healed.');
  });

  it('Final Knell: falls on every creature near the chosen one, stronger for each Echo rung', () => {
    const { region, conn, foe, others, at, use, tick, me } = setup(hero('bellkeeper', 20, 'dirgebell'));
    const [near, far] = others as [string, string];
    region.placeCreature(foe, at.x + 4, at.y);
    region.placeCreature(near, at.x + 5, at.y + 1);
    region.placeCreature(far, at.x + 4, at.y + 8);
    const farBefore = hp(region, far);
    use('final-knell', foe);
    const plain = hitsBy(conn, 'final-knell');
    expect(plain.map((h) => h.target).sort()).toEqual([foe, near].sort());
    expect(hp(region, far)).toBe(farBefore);
    // An Echo first (Bell Mend leaves one), then the knell again once it is ready.
    tick(61);
    me().hp = Math.round(maxHp(me()) / 2);
    use('bell-mend');
    expect(region.gauge('a')!.pips).toBeGreaterThanOrEqual(1);
    use('final-knell', foe);
    expect(notices(conn)).toContain('Final Knell rings one Echo before it falls.');
    const echoed = hitsBy(conn, 'final-knell').at(-1)!;
    expect(echoed.amount).toBeGreaterThan(plain.find((h) => h.target === foe)!.amount);
    // A minute of game time runs here (~3 s alone), past 5 s on a busy CI runner.
  }, 30_000);
});
