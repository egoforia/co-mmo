import { TILE_MARKER_ART, HALLOWED_ART, MARK_ART, ECHO_ART, BELL_ART, SAND_DOUBLE_ART, SPIRIT_HAWK_ART, STATUSES, THREAD_ART, TRAP_ART, statusArt, type CreatureSizeTier, type StatusId } from '@co-mmo/shared';
import type { KitAsset } from './kit.ts';

// What skills show (build plan step 10): a burst for each Wishweaver thread
// and the Bellkeeper's bell, what skills leave in the world, an icon per
// status, and the two creatures skills bring, styled in Style Bible v4
// ("Twilight Mythic").

/** An anchor that walks or flies beside players, fitted to its height tier (docs/art-pipeline.md). */
export type TieredAsset = KitAsset & { tier?: CreatureSizeTier };

type Words = Pick<KitAsset, 'silhouetteHook' | 'body' | 'colors' | 'mood'>;

function effect(id: string, name: string, w: Words): KitAsset {
  return { id, name, kind: 'effect', biome: 'any', references: ['fx-slash', 'item-firebolt'], ...w };
}

const EFFECTS: KitAsset[] = [
  effect(THREAD_ART.ember, 'Ember burst', { silhouetteHook: 'a faceted burst of molten amber-gold and oxblood-crimson flame shards opening outwards', body: 'crisp low-poly splash of dark-mythic ember fire with flying sparks, nothing else', colors: { main: 'molten amber-orange (#ff9d3b)', secondary: 'luminous gold core (#ffd166)', accent: 'oxblood-crimson ember shards (#9e2b3e)' }, mood: 'fierce, arcane, luminous' }),
  effect(THREAD_ART.tide, 'Tide burst', { silhouetteHook: 'a sculpted ring of abyssal teal water curling into a bioluminescent cyan wave crest', body: 'faceted crown of dark sea droplets and one curling cyan crest, nothing else', colors: { main: 'deep abyssal teal (#1f4e5c)', secondary: 'bioluminescent cyan (#5ef2e4)', accent: 'pale rime-silver spray (#dce8f5)' }, mood: 'nocturnal, surging, luminous' }),
  effect(THREAD_ART.gale, 'Gale burst', { silhouetteHook: 'three razor-crisp storm-slate and aurora-silver wind ribbons spiralling together', body: 'sculpted low-poly wind arcs with dark pine needles caught in the vortex, nothing else', colors: { main: 'rime-silver (#c8d8eb)', secondary: 'storm-slate (#425268)', accent: 'aurora-cyan glint (#6ef0d6)' }, mood: 'swift, cutting, alpine' }),
  effect(BELL_ART, 'Bell ring', { silhouetteHook: 'a tarnished sanctum bronze bell silhouette ringed by two faceted cyan-gold resonance waves', body: 'spectral patinated bronze bell with crisp concentric shockwave rings, nothing else', colors: { main: 'tarnished antique bronze (#b88b3c)', secondary: 'verdigris-cyan resonance (#5ef2e4)', accent: 'warm amber-gold core (#ffd166)' }, mood: 'solemn, resonant, sacred' }),
  effect(ECHO_ART, 'Echo', { silhouetteHook: 'a hovering faceted halo of tarnished gold and cyan Wishstuff light framing a tiny sanctum bell glyph', body: 'thin isometric-tilted reliquary halo, mostly open in the middle, nothing else', colors: { main: 'warm Wishstuff gold (#ffd166)', secondary: 'cyan rune shimmer (#64f0df)', accent: 'tarnished bronze glyph (#b88b3c)' }, mood: 'hushed, sacred, waiting' }),
  effect(TRAP_ART, 'Trap', { silhouetteHook: 'a ring of charred ironwood stakes and cold-forged iron jaws coiled on a dark cord snare', body: 'low flat hunter trap seen from the isometric angle, spanning one tile', colors: { main: 'smoked oak wood (#3d2e24)', secondary: 'cold-forged dark iron (#2f3746)', accent: 'burnt-ochre cord (#9e6b32)' }, mood: 'warded, lethal, hidden' }),
  effect(MARK_ART, 'Hunter\'s mark', { silhouetteHook: 'a sharp hovering diamond raptor-talon sigil of tarnished gold tipped with a storm feather', body: 'flat faceted hunting rune that floats above a target, nothing else', colors: { main: 'luminous falcon-amber (#ffb35c)', secondary: 'oxblood crimson (#8c2633)', accent: 'rime-silver pinion (#d4e0ed)' }, mood: 'keen, inexorable, warning' }),
  effect(TILE_MARKER_ART, 'Tile marker', { silhouetteHook: 'one crisp 2:1 isometric diamond floor rune of tarnished gold and cyan Wishstuff light, its bevelled edges glowing brighter than its open centre', body: 'single thin faceted rune outline lying flat on one ground tile, mostly transparent inside, nothing else', colors: { main: 'warm Wishstuff gold (#ffd166)', secondary: 'luminous cyan-teal (#64f0df)', accent: 'obsidian-slate inner bevel (#2b3342)' }, mood: 'clear, warded, warning' }),
  effect(HALLOWED_ART, 'Hallowed ground', { silhouetteHook: 'a wide sacred sanctum ward-circle of tarnished gold and cyan bell-glyphs lying flat at the isometric angle', body: 'faceted gothic rune ring lying flat on the ground, three tiles across, mostly open inside', colors: { main: 'warm sanctuary gold (#ffd166)', secondary: 'cyan Wishstuff runes (#64f0df)', accent: 'weathered bone-ivory (#d6cbb5)' }, mood: 'solemn, consecrated, safe' }),
];

/** What each status icon shows: one crisp low-poly symbol on a dark-mythic reliquary roundel. */
const STATUS_SYMBOLS: Record<StatusId, { symbol: string; color: string }> = {
  slowed: { symbol: 'a barnacled spiral shell bound in frost', color: 'storm-slate blue (#5c7ca3)' },
  rooted: { symbol: 'charred blackthorn roots gripping a talon', color: 'deep pine-teal (#326e58)' },
  stunned: { symbol: 'three faceted astral shards circling', color: 'luminous amber-gold (#ffd166)' },
  silenced: { symbol: 'a sealed bronze bell bound with an oxblood cord', color: 'muted indigo-slate (#6e7594)' },
  burning: { symbol: 'a jagged ember-gold flame', color: 'molten amber-orange (#ff9d3b)' },
  bleeding: { symbol: 'a faceted crimson-oxblood droplet', color: 'deep oxblood crimson (#b82d3e)' },
  poisoned: { symbol: 'a glowing venom-green vial drop', color: 'witchlight venom-green (#7ad952)' },
  marked: { symbol: 'a sharp amber diamond raptor sigil', color: 'luminous falcon-amber (#ffb35c)' },
  taunted: { symbol: 'a blazing slit-pupilled beast eye', color: 'scorched crimson-amber (#d94e34)' },
  shielded: { symbol: 'an iron-rimmed sanctuary buckler', color: 'aurora cyan-silver (#6ef0d6)' },
  guarded: { symbol: 'dressed obsidian-slate bastion blocks', color: 'pewter storm-slate (#6e7c91)' },
  evasive: { symbol: 'a swept silver-cyan falcon pinion', color: 'rime-silver (#b8d4eb)' },
  poised: { symbol: 'crossed cold-forged steel blades', color: 'gleaming silver-steel (#c8d4e3)' },
  hallowed: { symbol: 'a tarnished bronze sanctum bell in a gold halo', color: 'sanctuary gold (#ffd166)' },
  hidden: { symbol: 'a hooded owl-eye behind a twilight veil', color: 'abyssal indigo-teal (#3e5c78)' },
  unyielding: { symbol: 'an armored ursine claw gripping an oak leaf', color: 'tarnished bronze-oak (#b88642)' },
  graced: { symbol: 'a luminous Wishstuff bell above an ember heart', color: 'warm ember-gold (#f5a642)' },
  knelled: { symbol: 'a cracked obsidian-bronze bell', color: 'charcoal pewter (#586070)' },
  weakened: { symbol: 'a shattered rusted iron blade', color: 'corroded rust-slate (#7a6860)' },
};

const ICONS: KitAsset[] = (Object.keys(STATUS_SYMBOLS) as StatusId[]).map((id) => {
  const { symbol, color } = STATUS_SYMBOLS[id];
  return {
    id: statusArt(id), name: `${STATUSES[id].name} icon`, kind: 'effect', biome: 'any', references: ['item-scarab-charm', 'item-tonic'],
    silhouetteHook: `${symbol} on afaceted dark-mythic reliquary roundel`, body: 'crisp low-poly status medallion, bold single symbol readable when tiny, seen straight on',
    colors: { main: color, secondary: STATUSES[id].harmful ? 'dark oxblood-iron rim (#3b2229)' : 'tarnished antique brass rim (#9e7b38)', accent: 'obsidian-slate backing (#242936)' },
    mood: STATUSES[id].harmful ? 'ominous, clear' : 'warded, resolute',
  };
});

const CREATURES: TieredAsset[] = [
  {
    id: SPIRIT_HAWK_ART, name: 'Spirit hawk', kind: 'monster', biome: 'any', tier: 'small', references: ['zephyr-falcon', 'woods-mushroom'],
    silhouetteHook: 'a spectral raptor of faceted cyan-and-gold Wishstuff light with wide swept-back wings, mid-glide',
    body: 'compact astral hawk with hooked beak, piercing amber eyes, and fanned tail of crisp crystal pinions',
    materials: ['wishstuff spirit light', 'astral pinions'], colors: { main: 'luminous cyan-teal (#64f0df)', secondary: 'deep astral slate (#28425c)', accent: 'warm amber-gold eyes and wing-tips (#ffd166)' },
    details: ['crisp faceted light-feathers'], mood: 'vigilant, sacred, fierce', extra: { threat: 'friendly companion', movement: 'glides beside its friend' },
  },
  {
    id: SAND_DOUBLE_ART, name: 'Sandstorm double', kind: 'monster', biome: 'any', tier: 'medium', references: ['dune-scorpid', 'desert-scarab'],
    silhouetteHook: 'a Dune Scorpid beastfolk duelist sculpted of burnt-umber twilight sand and obsidian grit, frozen mid-stance with scimitar raised',
    body: 'person-sized non-human arachnid-beastfolk sand decoy, faceless angular sand-mask, streaming sand shards at its hem',
    materials: ['burnt umber sand', 'obsidian grit'], colors: { main: 'burnt umber-ochre sand (#8c5832)', secondary: 'faceted black obsidian grit (#28242e)', accent: 'tarnished gold sun-glints (#d9a441)' },
    details: ['streaming sand shards', 'faceless carved chitin mask'], mood: 'uncanny, ephemeral, warded', extra: { threat: 'harmless decoy', movement: 'stands still, then crumbles' },
  },
];

/** Every picture skills show: effects, status icons, and the spirit hawk and Sandstorm double. */
export const SKILL_ANCHORS: TieredAsset[] = [...EFFECTS, ...ICONS, ...CREATURES];
