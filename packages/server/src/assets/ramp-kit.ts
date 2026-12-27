import { RAMP_ARTS } from '@co-mmo/shared';
import type { KitAsset } from './kit.ts';
import { SPRITE_FRAMING } from './style.ts';

// Ramp pictures (shared floors/ramps.ts): one per look (stone, wood, earth),
// length (1 to 3 tiles) and way (rising away from the camera or toward it; one
// tile long only away), 15 in all. The one-long ones are made from the two-long
// (ramp-shorten.ts). A ramp climbing west or east shows the same picture mirrored,
// as buildings may be. Each is painted standing on its tiles, 1 across and
// its length deep, so the game stands it on them like a set piece. A land
// may have its own (ramp-<biome>-<look>-<length>-<way>), which wins. Nothing
// is painted until the Owner asks in the Art tab, where each shows its
// prompt and price first; until then a ramp shows only its label.

type Look = Pick<KitAsset, 'silhouetteHook' | 'body' | 'materials' | 'colors' | 'details' | 'mood'>;

const LOOKS: Record<string, { name: string; look: Look }> = {
  stone: {
    name: 'Stone ramp',
    look: {
      silhouetteHook: 'a sloping ramp of dressed dark obsidian-slate slabs edged with high-contrast pale bone-limestone kerbs (`L >= 135`)',
      body: 'a straight solid 2:1 isometric ramp one tile wide, its sides walled in dark ashlar stone down to the ground',
      materials: ['obsidian slate', 'bone-ivory coping'], colors: { main: 'dark obsidian-slate (#364052)', secondary: 'pale bone-limestone kerbs (#cfc6b4)', accent: 'deep pine-moss in the mortar seams' },
      details: ['carved grip treads across the slope', 'chipped low-poly bevels'], mood: 'solemn, ancient, sturdy',
    },
  },
  wood: {
    name: 'Wooden ramp',
    look: {
      silhouetteHook: 'a sloping ramp of heavy smoked-oak planks with weathered pale-ash grip cleats and forged iron straps',
      body: 'a straight solid 2:1 isometric ramp one tile wide, closed in with dark timber boarding down its sides to the ground',
      materials: ['smoked oak', 'cold-forged iron'], colors: { main: 'smoked walnut-oak (#594232)', secondary: 'weathered ash-tan cleats (#a8967e)', accent: 'tarnished iron rivets (#343d4d)' },
      details: ['bevelled grip cleats across the deck', 'iron corner brackets'], mood: 'sturdy, weathered',
    },
  },
  earth: {
    name: 'Earth ramp',
    look: {
      silhouetteHook: 'a sloping bank of dark forest peat retained by pale lichen-dusted slate kerb stones and charred timber',
      body: 'a straight solid 2:1 isometric bank one tile wide, its sides braced with rough slate blocks and roots',
      materials: ['dark peat earth', 'lichen slate', 'charred timber'], colors: { main: 'deep umber-peat (#4a382c)', secondary: 'pale lichen-grey retaining stones (#9ca4ad)', accent: 'pine-teal moss tufts (#2b5448)' },
      details: ['worn stone treads set into the slope'], mood: 'ancient, trodden',
    },
  },
};

/** How a ramp picture is framed: which end is low, which end is high. */
function framing(length: number, way: 'away' | 'toward'): string {
  const rise = way === 'away'
    ? 'Its low end is at the front corner, nearest the viewer, and it rises steadily toward the right corner, away from the viewer, where its high end is a full storey above the ground.'
    : 'Its high end is at the front corner, nearest the viewer, a full storey above the ground, and it slopes steadily down toward the right corner, away from the viewer, where its low end meets the ground.';
  return [
    `A straight ramp ${length} tile${length === 1 ? '' : 's'} long and one tile wide, seen from the isometric camera.`,
    rise,
    'The top of the high end is flat and level, ready to meet a floor above. Its sides are solid down to the ground: no gap under it, no railing, no stairs or steps.',
    'Nothing else: no wall, floor or building behind it.',
    // The usual framing too: it is cut out of its background like any prop.
    SPRITE_FRAMING,
  ].join('\n');
}

/** Every ramp picture the Art tab lists. */
export const RAMP_KIT: KitAsset[] = RAMP_ARTS.map((r): KitAsset => ({
  id: r.id,
  name: `${LOOKS[r.look]!.name}, ${r.length} long, rising ${r.way === 'away' ? 'away' : 'toward you'}`,
  kind: 'prop',
  biome: 'any',
  framing: framing(r.length, r.way),
  ...LOOKS[r.look]!.look,
}));

/** The box a ramp picture is fitted to before it is painted standing on its tiles. */
export function rampBox(id: string): { width: number; height: number } | undefined {
  return RAMP_KIT.some((a) => a.id === id) ? { width: 192, height: 224 } : undefined;
}
