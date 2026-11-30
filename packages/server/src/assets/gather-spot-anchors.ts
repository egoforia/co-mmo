import { SPOTS, SPOT_STATES, spotStateArt, type SpotState } from '@co-mmo/shared';
import type { TieredAsset } from './skill-anchors.ts';

// The gathering spots' pictures (gather and craft plan, step 5), described
// for the painter: a bush, a vein or a pile standing on one tile, painted
// beside the kit's rocks and trees so it sits in the land. None ships with
// the game: each is painted the first time from the Art tab (home-land-art.ts
// says at what size), and until then the game shows its material's icon.

/** How each spot looks, by spot kind: its shape, what it is made of, and its colours. */
const LOOKS: Record<string, { hook: string; materials: string[]; colors: [main: string, secondary: string, accent: string] }> = {
  'sanctum-sage': { hook: 'a low sculpted bush of silver-slate sanctuary sage with tiny amber-gold blossoms', materials: ['sage leaves', 'blossoms'], colors: ['silver-slate green (#5a7068)', 'dark pine-moss (#2c3d38)', 'warm amber-gold (#ffd166)'] },
  'sanctum-copper': { hook: 'a knee-high dark obsidian-slate boulder streaked with verdigris and gleaming copper ore', materials: ['obsidian slate', 'copper ore'], colors: ['charcoal slate (#2e3545)', 'verdigris patina (#3d7a6b)', 'burnished copper (#f29b52)'] },
  'sanctum-branch': { hook: 'a fallen smoked-oak bough lying in dark moss with tarnished-gold acorns', materials: ['smoked oak', 'leaves'], colors: ['smoked walnut (#543d2f)', 'deep pine-green (#294738)', 'tarnished-gold acorns (#d9a441)'] },
  'sanctum-flax': { hook: 'a cluster of tall twilight flax stems crowned with luminous cyan-blue petals', materials: ['flax stems', 'blossoms'], colors: ['muted forest green (#4f6e48)', 'luminous cyan-blue (#64f0df)', 'smoked bone (#d4cab8)'] },
  'woods-mushrooms': { hook: 'a folkloric ring of oxblood-russet mushrooms with glowing amber spores in dark moss', materials: ['mushrooms', 'pine moss'], colors: ['oxblood russet (#9e343e)', 'deep pine-teal (#203832)', 'glowing amber spores (#ffb35c)'] },
  'woods-stump': { hook: 'an ancient broad charred-oak stump exposing a deep oxblood heartwood core', materials: ['charred oak', 'bark'], colors: ['charcoal bark (#30241e)', 'deep oxblood heartwood (#8c353a)', 'pine-teal moss (#2e5948)'] },
  'woods-iron': { hook: 'a moss-clad dark slate boulder split open to reveal scorched rust-red iron ore', materials: ['dark slate', 'iron ore'], colors: ['charcoal moss-slate (#3e4d52)', 'scorched rust-iron (#964236)', 'deep pine-moss (#36634f)'] },
  'woods-moss': { hook: 'a thick cushion of bioluminescent pine-teal moss blanketing dark roots', materials: ['bioluminescent moss', 'roots'], colors: ['deep pine-teal (#1f4d42)', 'luminous cyan-green (#64f0df)', 'charcoal root (#2b221d)'] },
  'shore-driftwood': { hook: 'a heap of salt-darkened shipwreck driftwood entangled with dark kelp', materials: ['driftwood', 'kelp'], colors: ['weathered ash-umber (#544a42)', 'wet basalt sand (#28303d)', 'abyssal kelp (#2d5c54)'] },
  'shore-tide-pool': { hook: 'a wet volcanic-basalt rock pool holding glowing cyan tide-water and a half-open pearl shell', materials: ['volcanic basalt', 'tide water', 'nacre shell'], colors: ['wet charcoal basalt (#262f3d)', 'bioluminescent cyan water (#5ef2e4)', 'smoked pearl (#e6e0d4)'] },
  'shore-cotton': { hook: 'a storm-bent coastal sedge crowned with weathered bone-pale sea-cotton bolls', materials: ['coastal sedge', 'sea cotton'], colors: ['deep kelp-green (#38594f)', 'wet basalt (#283838)', 'bone-pale cotton (#f0ece1)'] },
  'shore-shells': { hook: 'a cluster of crimson-coral carapace shells half-sunk in wet black basalt sand', materials: ['abyssal shells', 'basalt sand'], colors: ['deep crimson-coral (#b5434a)', 'wet basalt sand (#262e3b)', 'bioluminescent cyan (#5ef2e4)'] },
  'desert-cotton': { hook: 'a thorny twilight desert scrub bearing puffs of smoked-ivory cotton', materials: ['thorny scrub', 'cotton'], colors: ['olive-umber (#4f543a)', 'burnt ochre (#634531)', 'smoked-ivory cotton (#ebe4d5)'] },
  'desert-amber': { hook: 'a burnt-sandstone ledge weeping glowing drops of molten fossil amber', materials: ['burnt sandstone', 'amber'], colors: ['burnt umber-ochre (#784f35)', 'molten amber (#ff9d3b)', 'pale gold core (#ffd166)'] },
  'desert-gold': { hook: 'a wind-sheared dark sandstone outcrop veined with antique tarnished gold', materials: ['burnt sandstone', 'gold'], colors: ['scorched umber (#4f3829)', 'tarnished gold (#e0b24c)', 'obsidian shadow (#28222c)'] },
  'desert-acacia': { hook: 'a twisted scorched-ironwood acacia shrub with pale bone thorns', materials: ['ironwood', 'thorns'], colors: ['scorched ironwood (#59483b)', 'burnt umber (#4a3528)', 'muted sage (#495e42)'] },
  'frostpeak-pine': { hook: 'a rime-frosted young alpine spruce with a resin-glinting fallen bough', materials: ['alpine spruce', 'rime'], colors: ['deep slate-pine (#223d38)', 'rime-silver (#b8cce0)', 'amber resin (#ffb35c)'] },
  'frostpeak-ice': { hook: 'jutting shards of dark glacier crystal veined with aurora-cyan light', materials: ['glacier ice', 'storm slate'], colors: ['glacier slate-blue (#386182)', 'aurora-cyan (#6ef0d6)', 'rime-silver (#d8fff7)'] },
  'frostpeak-silver': { hook: 'a jagged storm-slate crag streaked with gleaming rime-silver ore veins', materials: ['storm slate', 'silver ore'], colors: ['charcoal storm-slate (#2b3545)', 'gleaming rime-silver (#d4e2f2)', 'aurora-cyan glint (#6ef0d6)'] },
  'frostpeak-snowbell': { hook: 'pale rime-silver and aurora-cyan bell blossoms emerging from dark crag frost', materials: ['blossoms', 'rime'], colors: ['rime-silver (#d8e6f5)', 'deep pine-slate (#365952)', 'aurora-cyan (#6ef0d6)'] },
  'hollow-mycelium': { hook: 'a luminous silver-cyan mycelium web woven across a dark cavern log', materials: ['mycelium', 'cavern wood'], colors: ['smoked bone hyphae (#bab2a6)', 'velvet-indigo soil (#24243b)', 'luminous cyan (#5cf2e8)'] },
  'hollow-shelf': { hook: 'a dark cavern stump stepped with tiered amber-umber and cyan-rimmed shelf fungi', materials: ['shelf fungus', 'cavern wood'], colors: ['amber-umber fungus (#a36e4c)', 'deep indigo (#28263d)', 'bioluminescent cyan (#5cf2e8)'] },
  'hollow-amethyst': { hook: 'a split dark cavern geode bristling with deep indigo-cyan crystals', materials: ['cavern slate', 'amethyst crystal'], colors: ['velvet-indigo (#232438)', 'crystalline indigo (#5c66ad)', 'luminous cyan (#5cf2e8)'] },
  'hollow-truffle': { hook: 'a dug velvet-indigo soil hollow cradling dark knobby cavern truffles with spore glints', materials: ['mycelium soil', 'truffles'], colors: ['velvet-indigo soil (#242238)', 'charcoal truffle (#292424)', 'cyan spore glint (#5cf2e8)'] },
};

/** How each state other than Ready changes the Ready picture, for the painter. */
const STATE_WORDS: Record<Exclude<SpotState, 'ready'>, { name: string; change: string; mood: string }> = {
  picked: {
    name: 'picked',
    change: 'just gathered: picked over and bare, what was worth taking gone (leaves stripped, ore chipped away, wood carried off), only what is left behind remains',
    mood: 'quiet, spent, clearly nothing left to take yet',
  },
  growing: {
    name: 'growing back',
    change: 'growing back: about half of what was gathered has returned, small and fresh, not yet full',
    mood: 'hopeful, coming back, not ready yet',
  },
};

const lookOf = (kind: string, name: string) => LOOKS[kind] ?? { hook: name.toLowerCase(), materials: [], colors: ['', '', ''] as [string, string, string] };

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
      silhouetteHook: `the very same ${look.hook} as in the reference picture, ${words.change}`,
      details: ['exactly the same shape, size, ground, camera and place on the tile as the reference picture', 'sits on the ground with a soft shadow'],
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
