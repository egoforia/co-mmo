import type { BiomeId } from './biomes.ts';
import type { BuildingSpec } from './building-kit/spec.ts';
import { LAND_BUILDING_STYLES } from './land-buildings.ts';

// Buildings are described here as data, and the image model chosen in God's
// View paints every picture they need: the outside, the floor, wall and door
// tiles inside, and the furniture. Nothing about a building is drawn in code.
//
// How the pieces fit together, for every building:
// - The outside art is painted with the front door at the middle of its
//   bottom edge, and drawn so that point sits on the doorway in the south
//   wall: the door you see is the door you walk through.
// - It is at least as wide as the walls, so it covers the whole inside.
// - Inside, floor, walls and door are tiles painted to repeat seamlessly,
//   with the outside art as their colour reference, so walking in keeps the
//   same wood, moss and light.
// - Furniture is painted as lineless carved low-poly isometric sprites
//   fitted to the 2:1 diamond footprint of the tiles it stands on.

/** A piece of furniture a building style paints. */
export interface FurnitureStyle {
  name: string;
  /** What it looks like, for the image model. */
  look: string;
  /** How wide the art is drawn, in tiles. */
  width: number;
  /** How many tiles deep it stands, front to back; 1 when left out. */
  depth?: number;
}

/** What a kind of building looks like, outside and in. */
export interface BuildingStyle {
  id: string;
  name: string;
  biome: BiomeId | 'any';
  /** The outside, seen from the road. */
  exterior: string;
  /** Floor, wall top and doorway threshold inside, seen from above. */
  floor: string;
  /**
   * Paint the floor by the ground rules (docs/ground-and-water.md): one calm
   * structure, explicitly low detail, close colour codes, no small objects;
   * `floor` is then its whole subject.
   */
  groundFloor?: boolean;
  wall: string;
  door: string;
  furniture: Record<string, FurnitureStyle>;
  /** Approved reference images the outside should resemble. */
  references?: string[];
  /**
   * The kit look (building-kit/looks.ts) the building kit builds it in, for
   * the isometric camera.
   */
  kit?: string;
  /** What the kit builds over its walls besides a gable roof: a flat roof, battlements, towers, a dome. */
  kitShape?: KitShape;
}

/** The parts of a kit building's spec a building style may choose. */
export type KitShape = Pick<BuildingSpec, 'roof' | 'battlements' | 'towers' | 'dome'> & { numStoreys?: number };

/** The parts of a building that get their own picture. */
export type BuildingPart = 'exterior' | 'floor' | 'wall' | 'door';

/** Every building style in the world, by id. */
export const BUILDING_STYLES: Record<string, BuildingStyle> = {
  'bramble-cottage': {
    id: 'bramble-cottage',
    name: "Old Bramble's cottage",
    biome: 'whispering-woods',
    exterior:
      "Old Bramble the hedgehog herbalist's warded hollow inside an ancient charcoal-teal tree: a carved round-topped dark oak front door with a brass ward-ring, " +
      'mossy slate steps down from the door, warm amber lantern windows set deep in the gnarled bark, pine-teal moss and bioluminescent spore-caps among thick roots, ' +
      'and a dense twilight canopy of dark pine-teal foliage',
    floor: 'aged dark heartwood floorboards in deep walnut-umber running left to right, with recessed seams and subtle carved wood facets',
    wall: 'the top of a thick wall of ancient dark bark-wood (`L >= 135` pale lichen-wood coping rim) with ridged charcoal bark and deep pine-teal moss',
    door: 'a worn dark heartwood threshold reinforced with a tarnished brass lip running left to right',
    furniture: {
      bed: { name: 'bed', look: 'a carved low-poly root-wood bed with an oxblood and pine-wool quilt and smoked-linen bolster, head of the bed at the back', width: 2 },
      bookshelf: { name: 'bookshelf', look: 'a tall carved bog-oak apothecary shelf packed with leather herbals, stoppered cyan-and-amber spore jars, and a brass candle', width: 2 },
      hearth: { name: 'hearth', look: 'a carved dark slate hearth with a warm amber log fire and a wrought-iron kettle hanging over it', width: 3 },
      'herb-rack': { name: 'herb rack', look: 'a carved dark timber drying rack hung with bundles of night-spores, root-wards, and dried dusk-herbs', width: 2 },
      cauldron: { name: 'cauldron', look: 'a forged black-iron three-legged cauldron simmering with luminous teal-green memory-tonic', width: 1.2 },
      table: { name: 'table', look: 'a heavy faceted bog-oak apothecary table set with a stoneware pot, brass mortar, and dried roots', width: 2.6 },
      barrel: { name: 'barrel', look: 'a dark smoked-oak barrel bound with cold-forged iron hoops', width: 1 },
    },
    references: ['woods-tree-house'],
  },
  // Wished by egoforia (issue #42): an arcane shop by the Sanctum's pond.
  'sanctum-arcanum': {
    id: 'sanctum-arcanum',
    name: 'The Sanctum Arcanum',
    biome: 'sanctum',
    // A timber-framed shop: the kit builds it as a cottage until it has a look of its own.
    kit: 'timber-cottage',
    exterior:
      'The Sanctum Arcanum, an arcane reliquary shop of charred oak beams and dark obsidian-slate: a steep weathered slate roof with a carved stone chimney, ' +
      'an iron-bound oak front door etched with crisp cyan-and-violet Wishstuff runes, dark slate steps before the threshold, ' +
      'tarnished brass lanterns flanking the door, leaded lancet windows glowing warm amber, and dark willow boughs overhead',
    floor: 'aged smoked-cedar floorboards in deep umber-mahogany running left to right, with recessed plank seams',
    wall: 'the top of a timber-and-slate wall: charred oak beams over dark obsidian-slate with a pale bone-stone coping strip (`L >= 135`)',
    door: 'a worn dark cedar threshold inlaid with a gleaming tarnished-brass strip and faint cyan runes',
    furniture: {
      counter: { name: 'counter', look: 'a heavy carved smoked-oak reliquary counter with tarnished brass scales and faceted cyan Wishstuff vials', width: 3 },
      shelf: { name: 'shelf', look: 'a tall carved dark-wood arcanum shelf holding crystal astrolabes and luminous cyan-and-amber tonic flasks', width: 2 },
      'display-case': { name: 'display case', look: 'a tarnished-brass and bevelled-glass reliquary case holding wax-sealed vellum scrolls and bone talismans', width: 2 },
      'scrying-basin': { name: 'scrying basin', look: 'a carved dark obsidian-slate scrying basin on a gothic pedestal filled with luminous cyan Wishstuff water', width: 1.4 },
      'herb-rack': { name: 'herb rack', look: 'a dark timber rack hung with bundles of dried dusk-rose, astral charts, and brass censers', width: 2 },
      stool: { name: 'stool', look: 'a carved smoked-oak three-legged stool with an oxblood velvet cushion', width: 1 },
    },
  },
  ...LAND_BUILDING_STYLES,
};

/**
 * The styles that stand as tall cutaway walls instead of a kit house: the
 * caves, and Old Bramble's hollow tree (the Owner's choice, 2026-10-24).
 * Every other style, a wished building's too, is built by the kit, so it
 * needs a kit look and a floor of whole bays (tests check both).
 */
export const WALLED_STYLES: readonly string[] = ['bramble-cottage', 'woods-cave', 'shore-sea-cave', 'shore-sunken-galleon', 'desert-tomb'];

/** The style whose inside tiles stand in for a building whose own are not painted yet. */
export const FALLBACK_BUILDING_STYLE = 'bramble-cottage';

/** The art id of one part of a building style. */
export function buildingArt(style: string, part: BuildingPart): string {
  return `${style}-${part}`;
}

/** The art id of a building style's piece of furniture. */
export function furnitureArt(style: string, key: string): string {
  return `${style}-furniture-${key}`;
}

/** Every art id a building style needs. */
export function buildingArtIds(style: BuildingStyle): string[] {
  return [
    ...(['exterior', 'floor', 'wall', 'door'] as const).map((part) => buildingArt(style.id, part)),
    ...Object.keys(style.furniture).map((key) => furnitureArt(style.id, key)),
  ];
}

/**
 * Pixel art is painted with one art pixel this many game pixels wide, so a
 * 128 px tile is 32 art pixels across, and furniture uses the same grid.
 */
export const PIXEL_ART_SCALE = 4;
