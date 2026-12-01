import { SPOTS, SPOT_STATES, spotStateArt, type SpotState } from '@co-mmo/shared';
import type { TieredAsset } from './skill-anchors.ts';

// The gathering spots' pictures (gather and craft plan, step 5), described
// for the painter: a bush, a vein or a pile standing on one tile, painted
// beside the kit's rocks and trees so it sits in the land. None ships with
// the game: each is painted the first time from the Art tab (home-land-art.ts
// says at what size), and until then the game shows its material's icon.

/** How each spot looks, by spot kind: what is gathered from it, what is left once it is, its shape, what it is made of, and its colours. */
const LOOKS: Record<string, { gathered: string; left: string; hook: string; materials: string[]; colors: [main: string, secondary: string, accent: string] }> = {
  'sanctum-sage': { gathered: 'the sage leaves and amber-gold blossoms', left: 'bare woody sage stems', hook: 'a low sculpted bush of silver-slate sanctuary sage with tiny amber-gold blossoms', materials: ['sage leaves', 'blossoms'], colors: ['silver-slate green (#5a7068)', 'dark pine-moss (#2c3d38)', 'warm amber-gold (#ffd166)'] },
  'sanctum-copper': { gathered: 'the gleaming copper ore', left: 'the plain dark slate boulder with chipped, empty hollows where the ore was', hook: 'a knee-high dark obsidian-slate boulder streaked with verdigris and gleaming copper ore', materials: ['obsidian slate', 'copper ore'], colors: ['charcoal slate (#2e3545)', 'verdigris patina (#3d7a6b)', 'burnished copper (#f29b52)'] },
  'sanctum-branch': { gathered: 'the oak bough and its acorns', left: 'a flattened patch of dark moss with a few loose twigs', hook: 'a fallen smoked-oak bough lying in dark moss with tarnished-gold acorns', materials: ['smoked oak', 'leaves'], colors: ['smoked walnut (#543d2f)', 'deep pine-green (#294738)', 'tarnished-gold acorns (#d9a441)'] },
  'sanctum-flax': { gathered: 'the tall flax stems and their cyan-blue petals', left: 'short cut stubble of flax stalks', hook: 'a cluster of tall twilight flax stems crowned with luminous cyan-blue petals', materials: ['flax stems', 'blossoms'], colors: ['muted forest green (#4f6e48)', 'luminous cyan-blue (#64f0df)', 'smoked bone (#d4cab8)'] },
  'woods-mushrooms': { gathered: 'the oxblood-russet mushrooms', left: 'an empty ring of dark moss with a few torn stem stubs', hook: 'a folkloric ring of oxblood-russet mushrooms with glowing amber spores in dark moss', materials: ['mushrooms', 'pine moss'], colors: ['oxblood russet (#9e343e)', 'deep pine-teal (#203832)', 'glowing amber spores (#ffb35c)'] },
  'woods-stump': { gathered: 'the bark and the oxblood heartwood', left: 'a low hacked-down stump of pale split wood with chips around it', hook: 'an ancient broad charred-oak stump exposing a deep oxblood heartwood core', materials: ['charred oak', 'bark'], colors: ['charcoal bark (#30241e)', 'deep oxblood heartwood (#8c353a)', 'pine-teal moss (#2e5948)'] },
  'woods-iron': { gathered: 'the rust-red iron ore', left: 'the plain moss-slate boulder with chipped, empty hollows where the ore was', hook: 'a moss-clad dark slate boulder split open to reveal scorched rust-red iron ore', materials: ['dark slate', 'iron ore'], colors: ['charcoal moss-slate (#3e4d52)', 'scorched rust-iron (#964236)', 'deep pine-moss (#36634f)'] },
  'woods-moss': { gathered: 'the glowing moss', left: 'the dark bare roots, scraped clean', hook: 'a thick cushion of bioluminescent pine-teal moss blanketing dark roots', materials: ['bioluminescent moss', 'roots'], colors: ['deep pine-teal (#1f4d42)', 'luminous cyan-green (#64f0df)', 'charcoal root (#2b221d)'] },
  'shore-driftwood': { gathered: 'the driftwood', left: 'a few strands of dark kelp on wet basalt sand', hook: 'a heap of salt-darkened shipwreck driftwood entangled with dark kelp', materials: ['driftwood', 'kelp'], colors: ['weathered ash-umber (#544a42)', 'wet basalt sand (#28303d)', 'abyssal kelp (#2d5c54)'] },
  'shore-tide-pool': { gathered: 'the pearl shell and the glowing tide-water', left: 'a dry, dull basalt rock pool, empty', hook: 'a wet volcanic-basalt rock pool holding glowing cyan tide-water and a half-open pearl shell', materials: ['volcanic basalt', 'tide water', 'nacre shell'], colors: ['wet charcoal basalt (#262f3d)', 'bioluminescent cyan water (#5ef2e4)', 'smoked pearl (#e6e0d4)'] },
  'shore-cotton': { gathered: 'the sea-cotton bolls', left: 'the storm-bent sedge, bare stems with empty husks', hook: 'a storm-bent coastal sedge crowned with weathered bone-pale sea-cotton bolls', materials: ['coastal sedge', 'sea cotton'], colors: ['deep kelp-green (#38594f)', 'wet basalt (#283838)', 'bone-pale cotton (#f0ece1)'] },
  'shore-shells': { gathered: 'the crimson-coral shells', left: 'wet black basalt sand with shell-shaped dents and a few broken fragments', hook: 'a cluster of crimson-coral carapace shells half-sunk in wet black basalt sand', materials: ['abyssal shells', 'basalt sand'], colors: ['deep crimson-coral (#b5434a)', 'wet basalt sand (#262e3b)', 'bioluminescent cyan (#5ef2e4)'] },
  'desert-cotton': { gathered: 'the smoked-ivory cotton puffs', left: 'the thorny scrub, bare', hook: 'a thorny twilight desert scrub bearing puffs of smoked-ivory cotton', materials: ['thorny scrub', 'cotton'], colors: ['olive-umber (#4f543a)', 'burnt ochre (#634531)', 'smoked-ivory cotton (#ebe4d5)'] },
  'desert-amber': { gathered: 'the glowing amber drops', left: 'the plain burnt-sandstone ledge with dull empty pits', hook: 'a burnt-sandstone ledge weeping glowing drops of molten fossil amber', materials: ['burnt sandstone', 'amber'], colors: ['burnt umber-ochre (#784f35)', 'molten amber (#ff9d3b)', 'pale gold core (#ffd166)'] },
  'desert-gold': { gathered: 'the tarnished gold veins', left: 'the plain dark sandstone outcrop with chipped, empty grooves', hook: 'a wind-sheared dark sandstone outcrop veined with antique tarnished gold', materials: ['burnt sandstone', 'gold'], colors: ['scorched umber (#4f3829)', 'tarnished gold (#e0b24c)', 'obsidian shadow (#28222c)'] },
  'desert-acacia': { gathered: 'the acacia shrub and its branches', left: 'a short cut ironwood stump with a few thorns', hook: 'a twisted scorched-ironwood acacia shrub with pale bone thorns', materials: ['ironwood', 'thorns'], colors: ['scorched ironwood (#59483b)', 'burnt umber (#4a3528)', 'muted sage (#495e42)'] },
  'frostpeak-pine': { gathered: 'the young spruce and its bough', left: 'a short cut spruce stump in the frost', hook: 'a rime-frosted young alpine spruce with a resin-glinting fallen bough', materials: ['alpine spruce', 'rime'], colors: ['deep slate-pine (#223d38)', 'rime-silver (#b8cce0)', 'amber resin (#ffb35c)'] },
  'frostpeak-ice': { gathered: 'the glacier crystal shards', left: 'broken crystal stubs in dark crag frost, no glow', hook: 'jutting shards of dark glacier crystal veined with aurora-cyan light', materials: ['glacier ice', 'storm slate'], colors: ['glacier slate-blue (#386182)', 'aurora-cyan (#6ef0d6)', 'rime-silver (#d8fff7)'] },
  'frostpeak-silver': { gathered: 'the rime-silver ore', left: 'the plain storm-slate crag with chipped, empty grooves', hook: 'a jagged storm-slate crag streaked with gleaming rime-silver ore veins', materials: ['storm slate', 'silver ore'], colors: ['charcoal storm-slate (#2b3545)', 'gleaming rime-silver (#d4e2f2)', 'aurora-cyan glint (#6ef0d6)'] },
  'frostpeak-snowbell': { gathered: 'the bell blossoms', left: 'bare green stalks in dark crag frost', hook: 'pale rime-silver and aurora-cyan bell blossoms emerging from dark crag frost', materials: ['blossoms', 'rime'], colors: ['rime-silver (#d8e6f5)', 'deep pine-slate (#365952)', 'aurora-cyan (#6ef0d6)'] },
  'hollow-mycelium': { gathered: 'the glowing mycelium web', left: 'the bare dark cavern log', hook: 'a luminous silver-cyan mycelium web woven across a dark cavern log', materials: ['mycelium', 'cavern wood'], colors: ['smoked bone hyphae (#bab2a6)', 'velvet-indigo soil (#24243b)', 'luminous cyan (#5cf2e8)'] },
  'hollow-shelf': { gathered: 'the shelf fungi', left: 'the bare dark stump with pale scars where the fungi were cut off', hook: 'a dark cavern stump stepped with tiered amber-umber and cyan-rimmed shelf fungi', materials: ['shelf fungus', 'cavern wood'], colors: ['amber-umber fungus (#a36e4c)', 'deep indigo (#28263d)', 'bioluminescent cyan (#5cf2e8)'] },
  'hollow-amethyst': { gathered: 'the indigo-cyan crystals', left: 'the split geode, empty inside, only rough grey rock', hook: 'a split dark cavern geode bristling with deep indigo-cyan crystals', materials: ['cavern slate', 'amethyst crystal'], colors: ['velvet-indigo (#232438)', 'crystalline indigo (#5c66ad)', 'luminous cyan (#5cf2e8)'] },
  'hollow-truffle': { gathered: 'the truffles', left: 'an empty dug hollow of indigo soil', hook: 'a dug velvet-indigo soil hollow cradling dark knobby cavern truffles with spore glints', materials: ['mycelium soil', 'truffles'], colors: ['velvet-indigo soil (#242238)', 'charcoal truffle (#292424)', 'cyan spore glint (#5cf2e8)'] },
};

/**
 * How each state other than Ready changes the Ready picture, for the painter.
 * Told only "the very same spot, picked", image models sent the Ready picture
 * copied it almost unchanged, so each state names what is gone or back, what
 * is left, and that it must look clearly different.
 */
const STATE_WORDS: Record<Exclude<SpotState, 'ready'>, { name: string; change: (gathered: string, left: string) => string; mood: string }> = {
  picked: {
    name: 'picked',
    change: (gathered, left) => `just gathered: all of ${gathered} gone, none left at all; only ${left} remains`,
    mood: 'quiet, spent, clearly nothing left to take yet',
  },
  growing: {
    name: 'growing back',
    change: (gathered, left) => `growing back: ${left}, with only a few small young sprouts or buds of ${gathered} returning, far fewer and smaller than in the reference`,
    mood: 'hopeful, coming back, not ready yet',
  },
};

const lookOf = (kind: string, name: string) =>
  LOOKS[kind] ?? { gathered: `what is gathered from the ${name.toLowerCase()}`, left: 'the bare ground it grew on', hook: name.toLowerCase(), materials: [], colors: ['', '', ''] as [string, string, string] };

/** One picture per kind of spot (`spot-<kind>`), then its Picked and Growing pictures (`spot-<kind>-picked`, `-growing`). */
export const GATHER_SPOT_ANCHORS: TieredAsset[] = Object.entries(SPOTS).flatMap(([kind, def]): TieredAsset[] => {
  const look = lookOf(kind, def.name);
  const ready: TieredAsset = {
    id: def.art, name: def.name, kind: 'prop', biome: def.biome, references: ['woods-mushroom'],
    silhouetteHook: look.hook,
    body: 'a small thing standing on one ground tile, about knee high, seen from the isometric camera', materials: look.materials,
    colors: { main: look.colors[0], secondary: look.colors[1], accent: look.colors[2] },
    details: ['sits on the ground with a soft shadow'], mood: 'inviting, worth a closer look', extra: { category: 'gathering spot' },
  };
  const states = SPOT_STATES.map(({ id }): TieredAsset => {
    const words = STATE_WORDS[id as Exclude<SpotState, 'ready'>];
    return {
      ...ready,
      id: spotStateArt(kind, id)!,
      name: `${def.name}, ${words.name}`,
      // Painted from its Ready picture, so it is the very same spot.
      references: [def.art],
      silhouetteHook: `the very same ${look.hook} as in the reference picture, ${words.change(look.gathered, look.left)}`,
      details: [
        'the same ground, size, camera and place on the tile as the reference picture',
        'it must look clearly different from the reference at a glance: do not copy it unchanged',
        'sits on the ground with a soft shadow',
      ],
      mood: words.mood,
      extra: { category: 'gathering spot state' },
    };
  });
  return [ready, ...states];
});

/** The Ready picture a spot state's picture is painted from, when `id` is one. */
export function readyOfState(id: string): string | undefined {
  return /^(spot-.+)-(?:picked|growing)$/.exec(id)?.[1];
}
