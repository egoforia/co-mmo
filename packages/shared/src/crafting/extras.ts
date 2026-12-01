// The Crafting book's extras (Crafting book v2, step 5): where a material
// comes from, the practice a recipe gives, and the quality range you can
// expect. All read from the game's own rules, so the book never guesses.
import { BIOMES } from '../biomes.ts';
import { craftLevel } from '../crafts.ts';
import { recipeCraft, craftPractice, craftQuality, RECIPES } from '../kit.ts';
import { SPOTS } from '../gathering.ts';
import { CREATURES, ITEMS, type Character } from '../rpg.ts';
import { WORLD_REGIONS } from '../world.ts';
import { EVERYWHERE_REGION } from '../material-traits.ts';

/** Where a material comes from, in plain parts the book puts into words. */
export interface MaterialSources {
  /** Gathering spots that give it, and the land they stand in. */
  spots: { name: string; land: string }[];
  /** Creatures that drop it (bosses among them). */
  creatures: string[];
  /** A quest gives it. */
  quest: boolean;
  /** The lands it counts as coming from; empty when it is everywhere's. */
  lands: string[];
}

/** Where `item` comes from: its spots, the creatures that drop it, and its home lands. */
export function materialSources(item: string): MaterialSources {
  const info = ITEMS[item]?.material;
  const spots = Object.values(SPOTS)
    .filter((s) => s.material === item)
    .map((s) => ({ name: s.name, land: BIOMES[s.biome]?.name ?? s.biome }));
  const creatures = [...new Set(Object.values(CREATURES).filter((c) => c.drops.some((d) => d.item === item)).map((c) => c.name))].sort();
  const lands = (info?.homes ?? [])
    .filter((h) => h !== EVERYWHERE_REGION)
    .map((h) => WORLD_REGIONS.find((r) => r.id === h)?.name ?? h);
  return { spots, creatures, quest: info?.source === 'quest', lands };
}

/** Where `item` comes from in one short sentence, or '' when the game doesn't say. */
export function materialSourceWords(item: string): string {
  const s = materialSources(item);
  const parts: string[] = [];
  // Several spots of one kind stand in a land; one name per land is enough.
  const spots = [...new Map(s.spots.map((x) => [`${x.name}|${x.land}`, x])).values()];
  if (spots.length) parts.push(`Gathered at ${spots.map((x) => `the ${x.name} in ${x.land}`).join(' or ')}`);
  // A creature's material says which lands it comes from, so the drop says where to hunt.
  if (s.creatures.length) parts.push(`${parts.length ? 'dropped' : 'Dropped'} by ${listWords(s.creatures)}${!spots.length && s.lands.length ? ` in ${listWords(s.lands)}` : ''}`);
  if (s.quest) parts.push(`${parts.length ? 'given' : 'Given'} by a quest`);
  if (!parts.length && s.lands.length) parts.push(`Found in ${listWords(s.lands)}`);
  return parts.length ? `${parts.join('; ')}.` : '';
}

function listWords(xs: string[]): string {
  return xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;
}

/** The practice one make of a recipe gives `c`: a quarter when it is 5 or more levels below them; 0 for bare-hand things. */
export function recipePractice(c: Character, id: string): number {
  const r = RECIPES[id];
  return r ? craftPractice(c, r) : 0;
}

/** True when the recipe gives `c` only a quarter of its practice (it is far below their level). */
export function practiceIsLow(c: Character, id: string): boolean {
  const r = RECIPES[id];
  const craft = r && recipeCraft(r);
  // The same rule craftPractice uses: five levels below yours gives a quarter.
  return !!craft && craftLevel(c, craft) - r.level >= 5;
}

/** The lowest and highest quality `c` could make it at now, from the server's own formula at its worst and best luck. */
export function qualityRange(c: Character, id: string): [number, number] | undefined {
  const r = RECIPES[id];
  if (!r) return undefined;
  return [craftQuality(c, r, () => 0), craftQuality(c, r, () => 0.9999)];
}
