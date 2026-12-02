import { describe, expect, it } from 'vitest';
import { BIOMES, BUILDING_STYLES, type BiomeId } from '@co-mmo/shared';
import { ANCHORS } from '../src/assets/anchors.ts';
import { buildingArtJobs } from '../src/assets/building-art.ts';
import { DARKNESS_SLACK, codeLightness, colourCode, darknessReason, darknessWords } from '../src/assets/ground-darkness.ts';
import { kitPieces } from '../src/assets/sea-cave-kit.ts';
import { buildPrompt } from '../src/assets/style.ts';
import { wildKit } from '../src/assets/wild-kit.ts';

// The image model follows a colour code's hue but not its darkness
// (docs/ground-and-water.md), so every ground names its colours as codes,
// says its darkness in words, and is painted again when it drifts.

/** Every plain ground the game paints: kit and anchor tiles that are not water and have no framing of their own. */
const grounds = () => {
  const all = [...ANCHORS, ...kitPieces(), ...(Object.keys(BIOMES) as BiomeId[]).flatMap((b) => wildKit(b))];
  const seen = new Set<string>();
  return all.filter((a) => a.kind === 'tile' && !a.water && !a.framing && !seen.has(a.id) && seen.add(a.id));
};

describe('ground darkness', () => {
  it('reads a colour code and its lightness', () => {
    expect(colourCode('dark oak (#2e3532) and more #ffffff')).toBe('#2e3532');
    expect(colourCode('sandy brown')).toBeUndefined();
    expect(codeLightness('#000000')).toBe(0);
    expect(Math.round(codeLightness('#ffffff'))).toBe(255);
  });

  it('says a dark colour is dark, in words and as a share of the way to white', () => {
    const words = darknessWords('dark drowned oak (#2e3532)')!;
    expect(words).toContain('a dark ground');
    expect(words).toContain('#2e3532');
    expect(words).toMatch(/about \d+% of the way from black to white/);
    expect(darknessWords('sandy brown')).toBeUndefined();
  });

  it('asks for another painting only when it drifts past the slack, saying which way', () => {
    const target = codeLightness('#2e3532');
    expect(darknessReason(target + DARKNESS_SLACK, '#2e3532')).toBeUndefined();
    expect(darknessReason(target + DARKNESS_SLACK + 1, '#2e3532')).toContain('too light');
    expect(darknessReason(target - DARKNESS_SLACK - 1, '#2e3532')).toContain('too dark');
  });

  it('every ground names its main and second colours as codes', () => {
    const missing = grounds().filter((a) => !colourCode(a.colors.main) || !colourCode(a.colors.secondary)).map((a) => a.id);
    expect(missing).toEqual([]);
  });

  it("every ground's prompt says its darkness and keeps it from the biome's light", () => {
    for (const a of grounds()) {
      const prompt = buildPrompt(a);
      expect(prompt, a.id).toContain('Darkness: ');
      expect(prompt, a.id).not.toContain('light tint');
    }
  });

  it('every building floor painted by the ground rules names a colour code and says its darkness', () => {
    for (const style of Object.values(BUILDING_STYLES).filter((s) => s.groundFloor)) {
      expect(colourCode(style.floor), style.id).toBeDefined();
      const floor = buildingArtJobs(style).find((j) => j.id.endsWith('-floor'))!;
      expect(floor.prompt, style.id).toContain('Darkness: ');
      expect(floor.groundColour, style.id).toBe(style.floor);
    }
  });
});
