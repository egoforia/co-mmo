import { describe, expect, it } from 'vitest';
import { BIOME_CAMPS, CREATURES, newCharacter } from '@co-mmo/shared';
import { MONSTERS_CHAPTER, monsterWords } from '../src/bible/monsters.ts';

describe('the Bible on monsters', () => {
  const html = MONSTERS_CHAPTER.html(newCharacter());

  it('lists every kind that lives in a camp', () => {
    for (const land of Object.values(BIOME_CAMPS)) {
      for (const r of land!.recipes) for (const m of r.members) expect(html).toContain(CREATURES[m.kind]!.name);
    }
  });

  it('says how each fights in plain words', () => {
    expect(monsterWords(CREATURES['ice-wisp']!)).toBe('keeps its distance and shoots; sleeps by day');
    expect(monsterWords(CREATURES['hermit-crab']!)).toBe('runs from you');
    expect(monsterWords({ role: 'mender', behavior: 'guard' })).toBe('stays back and heals the others');
  });

  it('tells of Elders and camp leaders with the real numbers', () => {
    expect(html).toContain('one monster in 20');
    expect(html).toContain('hits 50% harder');
    expect(html).toContain('the rest hit 20% harder');
  });
});
