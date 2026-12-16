// The game's art style as one piece of data (Style Bible). Every prompt that
// paints, animates or judges a picture takes its style words from here, so a
// new art style is a new profile, chosen with ART_STYLE in .env, rather than
// sentences hunted down across the prompt builders. What a picture shows (a
// cottage, a mushroom, Mara) stays with each builder; how it is painted and
// from where it is seen lives here.

/** One art style: the words every image, video and judge prompt is built from. */
export interface StyleProfile {
  id: string;
  /** Shown to the Owner. */
  name: string;
  /** Raised whenever the words change, so every recipe records which rules it was made under. */
  version: number;
  /** The flat colour sprites are painted on; the pipeline turns it transparent. */
  keyColor: { r: number; g: number; b: number; hex: string };
  /** How every painting looks, sent first. */
  base: string;
  /** The look for ground patches and non-water liquids (lava, cloud seas) seen straight from above: calm flat shapes, no facets, no camera angle. */
  surfaceBase: string;
  /** The style for open water seen straight from above: softly graded translucent liquid depth and feathered current veils, no crisp cutout edges. */
  waterBase: string;
  /** The style for ground textures: soft colour areas, no facets or seams. */
  groundBase: string;
  /** The whole avoid list for ground textures, in place of the shared one. */
  groundNegatives: string[];
  /** Things no picture may look like. */
  negatives: string[];
  /** Where the camera stands for sprites and buildings, in words (the game's projection). */
  view: string;
  /** The camera its pictures are painted for: isometric pictures of things that stand on tiles are fitted to them. */
  camera: 'isometric';
  /** How a lone sprite is framed on the key colour. */
  sprite: { framing: string; negatives: string[] };
  /** How a seamless ground tile is framed. */
  tile: { framing: string; negatives: string[] };
  /**
   * How a seamless water tile is framed: `framing` and `negatives` (the full
   * avoid list for real water, in the Owner's target look of the first Pillars
   * of Eternity's mill race at night), plus `otherFraming` and `otherNegatives`
   * for what is framed as water but is not (lava, cloud seas).
   */
  water: { framing: string; otherFraming: string; negatives: string[]; otherNegatives: string[] };
  /** Added to a ground tile's framing when one picture covers {span} by {span} game tiles ({cells} in all). */
  wideGround: string;
  /** How a sheet of {count} flat ground patches is framed, {cols} columns by {rows} rows on the key colour. */
  patches: { framing: string; negatives: string[] };
  /** Building insides: their own style, tile framing and furniture framing, and whether they are turned into pixel art after painting. */
  interior: { style: string; tileFraming: string; spriteFraming: string; pixelArt: boolean; /** A floor painted by the ground rules. */ floorFraming: string };
  /** The opening words of a walk clip prompt. */
  animation: string;
  /** What the style check's judge is told the game is, and what belonging to its look means. */
  judge: { game: string; look: string };
  /** How a picture's normal map is asked for: the light's guide to which way each pixel faces. */
  normalMap: string;
  /** How the building kit's flat textures are painted on their sheet: square-on, unlit, unframed, in the style's look. */
  kitTextures: string;
}

const MAGENTA = { r: 255, g: 0, b: 255, hex: '#FF00FF' };
const ISO_VIEW = 'classic 2:1 isometric view, looking down at about 30 degrees from one corner, standing upright';

/** House style text of Style Bible v4 ("Twilight Mythic"): lineless carved low-poly facets painted unlit in dark-mineral values and lit by the game. */
const STYLE_LINES = [
  'Carved faceted shapes built from bold crisp geometric planes like sculpted obsidian, weathered bone, smoked oak and tarnished brass; facets meet at clean bevel seams with no outlines, brush texture or noise.',
  'NO BAKED LIGHTING: every material is one flat base colour on all its facets, with no cast shadow, lit side, specular highlight, gradient or halo spill; keep solid values above pure black (L >= 24).',
  '60/30/10 twilight-mineral palette: 60% obsidian-slate, pine-moss, basalt and smoked umber; 30% weathered bone-ivory, tarnished brass and oxblood; 10% crisp ember-amber or cyan-wishstuff accents. Zero humans: every person is anthropomorphic beastfolk. No writing anywhere.',
];
const FLAT_BASE = ['Stylised low-poly luminous dark-fantasy isometric game art ("Twilight Mythic"), light-neutral.', ...STYLE_LINES].join('\n');
/**
 * The style for ground patches and non-water liquids (lava, cloud seas) seen
 * straight from above: calm flat shapes with no camera angle, and none of the
 * carved facets and bevel seams of things that stand (docs/ground-and-water.md).
 */
const SURFACE_BASE = [
  'Stylised luminous dark-fantasy game art ("Twilight Mythic"), light-neutral, painted as a flat surface seen straight from above.',
  'Calm flat colour shapes with crisp clean edges and no outlines, brush texture or noise. Its shapes follow one natural structure, such as slow currents, drifting crust or worn earth, in very different sizes that flow and overlap, never a lattice of same-sized pieces. Small accents only when the subject names them, few.',
  'NO BAKED LIGHTING: the colour changes belong to the surface itself, not to light falling on it: no cast shadow, lit side, highlight, glow or vignette; keep values above pure black (L >= 24). Zero humans. No writing anywhere.',
].join('\n');

/**
 * The style for open water seen straight from above: translucent liquid depth
 * with softly feathered current veils rather than crisp-edged cutouts, which
 * painted water as flat camouflage blobs and vinyl ribbons.
 */
const WATER_BASE = [
  'Stylised luminous dark-fantasy game art ("Twilight Mythic"), light-neutral, painted as deep calm water seen straight from above.',
  'Softly graded translucent liquid depth, never flat cutout shapes or crisp-edged ribbons: subtle murky tonal shifts and faint feathered submerged current veils blend smoothly into the dark body with no hard borders, outlines, facets or surface noise.',
  'NO BAKED LIGHTING: all tonal shifts belong to the water\'s own depth and current, with no sun glare, specular highlight, sky reflection, cast shadow, glow or vignette; keep values above pure black (L >= 24). Zero humans. No writing anywhere.',
].join('\n');

/**
 * The style for ground seen straight from above (docs/ground-and-water.md):
 * ground is the stage, so its crisp flat shapes follow one natural structure
 * (ripples, cracks, swathes) rather than carved facets with bevel seams,
 * which repeated into grids and cobbles. No mineral words, which turned turf into stone.
 */
const GROUND_BASE = [
  'Stylised luminous dark-fantasy game art ("Twilight Mythic"), light-neutral, painted as a flat surface seen straight from above.',
  'Calm ground in flat colour shapes with crisp clean edges and no outlines, like the rest of the game. Its shapes follow one natural structure of the place, such as wind ripples, cracks or combed swathes, in very different sizes that flow and overlap, never a lattice of same-sized pieces; or it is nearly one flat colour. Small accents only when the subject names them, few and each big enough to read at a glance.',
  'NO BAKED LIGHTING: the colour changes belong to the ground itself, not to light falling on it: no cast shadow, lit side, highlight, glow or vignette; keep values above pure black (L >= 24). No writing anywhere.',
].join('\n');

/** The isometric camera's style (Style Bible v4 — "Twilight Mythic"): carved low-poly dark-mythic facets, painted unlit and lit by the game. */
export const FLAT_ISOMETRIC: StyleProfile = {
  id: 'flat-isometric',
  name: 'Twilight Mythic low-poly isometric',
  version: 4,
  keyColor: MAGENTA,
  base: FLAT_BASE,
  surfaceBase: SURFACE_BASE,
  waterBase: WATER_BASE,
  groundBase: GROUND_BASE,
  negatives: [
    'photorealistic', 'painterly', 'watercolour', 'brush strokes', 'anime cel shading', 'outlines', 'thick black outlines',
    'shading', 'cast shadow', 'drop shadow', 'highlights', 'gradients', 'glow', 'texture', 'noise',
    'pure black', 'pure white', 'bright candy pastel', 'neon', 'lens flare', 'blur', 'top-down view',
    'human', 'human face', 'human skin', 'human ears', 'human hands',
    'text', 'letters', 'words', 'labels with writing', 'watermark', 'signature', 'frame', 'border', 'vignette',
  ],
  view: ISO_VIEW,
  camera: 'isometric',
  sprite: {
    framing: [
      `A single game sprite in ${ISO_VIEW}, centred, with empty margin all around it.`,
      `Background: one flat solid pure magenta (${MAGENTA.hex}) filling everything behind the subject,`,
      'with no floor, scenery, gradient, glow, vignette or shadow on it. No magenta anywhere in the subject.',
    ].join('\n'),
    negatives: ['background scenery', 'floor', 'floor tile or deck under it', 'base plate', 'platform', 'ground shadow', 'cast shadow', 'gradient background'],
  },
  // Ground is painted as square textures; the game turns the tiled plane into diamonds.
  // Ground is the stage, not a subject (docs/ground-and-water.md): few big calm shapes, never a carpet of fine detail.
  tile: {
    framing: [
      'A ground texture tile: flat ground seen from directly above, filling the entire square frame edge to edge, with no border, frame or horizon.',
      'It is the stage creatures stand on, not a subject: calm and low in contrast, within a few close shades of one mid-dark colour.',
      'Even lighting and no single landmark or centre point, so it repeats seamlessly on all four edges.',
    ].join('\n'),
    negatives: ['raised block', 'diamond shape', 'floating island', 'tile sides', 'drop shadow', 'perspective horizon', 'dense leaf carpet', 'grass blades', 'fine high-contrast noise', 'dark gaps between shapes', 'photo texture'],
  },
  groundNegatives: [
    'outlines', 'noise', 'speckle', 'photo texture', 'brush strokes', 'painterly',
    'cast shadow', 'highlights', 'glow', 'vignette', 'pure black', 'neon', 'perspective', 'horizon', 'text', 'watermark', 'border',
  ],
  // Water is a tile too, painted apart from ground so the shore reads; its look is the Owner's target (docs/ground-and-water.md).
  water: {
    framing: [
      'A water texture tile: deep calm open water seen from directly above, as if cut from the middle of a large dark lake or mill race at night, filling the entire square frame edge to edge.',
      'No shore, bank, rim, border, foam, ripple rings, swirl, whirlpool or centre point, so it repeats seamlessly on all four edges.',
      'Dark water, as a mill race, slow river or murky bog at night: one deep muted body colour with broad, barely perceptible deeper hollows and a few faint, wispy, softly feathered underwater current or silt drifts all flowing gently the same way, only a shade apart and dissolving smoothly into the dark water with zero sharp edges. Calm and quiet across the whole surface, with no scattered dots, flecks or ripple lattice.',
      'A different colour or darkness from the land of its biome (such as muted slate-teal, deep blue or murky bog-green) so the shore reads at a glance by day and by night. No reflections of sky, clouds, trees or sun.',
    ].join('\n'),
    otherFraming: [
      'A water texture tile: flat open water seen from directly above, as if cut from the middle of a large lake, filling the entire square frame edge to edge.',
      'No shore, bank, rim, border, foam, ripple rings, swirl, whirlpool or centre point, so it repeats seamlessly on all four edges.',
      'Built from a few broad flat shapes of slow current, of very different sizes, in two or three close shades of one colour, plus at most a few small marks of the accent colour.',
      'Clearly lighter or darker than the land of its biome and a different hue, so the shore reads at a glance by day and by night. No reflections of sky, clouds, trees or sun.',
    ].join('\n'),
    negatives: [
      'hard edges', 'crisp cutouts', 'flat vector shapes', 'posterized blobs', 'camouflage pattern', 'marbling', 'oil slick', 'toothpaste ribbons', 'wavy stripes', 'cel shading', 'outlines',
      'facets', 'polygonal shards', 'stained glass', 'cobbles', 'grid', 'floating dots', 'confetti specks', 'glitter', 'fine high-contrast noise', 'photo water',
      'raised block', 'diamond shape', 'floating island', 'tile sides', 'perspective horizon', 'shoreline', 'sand bank', 'foam', 'ripple rings', 'whirlpool',
      'reflections', 'sun glare', 'specular highlights', 'caustics', 'cast shadow', 'glow', 'vignette', 'pure black', 'pure white', 'neon', 'saturated bright blue',
      'text', 'letters', 'watermark', 'border',
    ],
    otherNegatives: ['raised block', 'diamond shape', 'floating island', 'tile sides', 'perspective horizon', 'shoreline', 'sand bank', 'foam', 'ripple rings', 'whirlpool', 'reflections', 'sun glare', 'caustics', 'fine high-contrast noise', 'glitter', 'saturated bright blue'],
  },
  // One big ground picture repeats only every few tiles (docs/ground-and-water.md, Breaking up the repeat).
  wideGround: [
    'A large stretch of ground seen from high above: its shapes are unevenly spread, some much bigger than others.',
  ].join('\n'),
  patches: {
    framing: [
      `A sheet of {count} separate small flat ground patches seen straight from above, laid out in a grid of {cols} columns and {rows} rows, each patch alone in the middle of its cell with wide empty margin around it.`,
      `Background: one flat solid pure magenta (${MAGENTA.hex}) filling everything around the patches, with no floor, gradient, glow or shadow on it. No magenta anywhere in a patch.`,
      'Each patch is perfectly flat, like shapes cut from paper and laid on the ground: no rim, edge, side, base, thickness or shadow, never a disc, plate, token or coin. It is a loose irregular cluster of a few flat soft-edged shapes, wider than tall, about as big as one game tile, with a broken uneven outline.',
      'Its outer shapes are exactly the main colour of the ground it lies on, so it melts into the land with no rim, ring, outline or border of a lighter or darker shade; only its middle shows the patch\'s own colours, a shade or two apart.',
    ].join('\n'),
    negatives: ['perspective', 'tilted view', 'raised disc', 'rim', 'thickness', 'sides', 'token', 'coin', 'standing objects', 'cast shadow', 'drop shadow', 'square tiles', 'circles', 'frames', 'grid lines', 'labels'],
  },
  interior: {
    // Insides follow the outside look (Style Bible v4); the game lights them with their own lamps and braziers.
    style: FLAT_BASE,
    tileFraming: [
      'A floor or wall texture seen square-on, filling the entire square frame edge to edge.',
      'Very low contrast, small flat facets spread evenly with no single big feature or object,',
      'so it repeats seamlessly on all four edges. No border, frame, perspective, wall face or shadow at the edges.',
    ].join('\n'),
    spriteFraming: [
      `A single sprite in ${ISO_VIEW}, centred, with empty margin all around it.`,
      `Background: one flat solid pure magenta (${MAGENTA.hex}) filling everything behind the subject, with no floor, gradient, glow or shadow on it. No magenta anywhere in the subject.`,
      'Fire and light have crisp faceted cores with no glow or halo spilling outside the object.',
    ].join('\n'),
    pixelArt: false,
    floorFraming: [
      'A floor texture seen straight from above, filling the entire square frame edge to edge, with no border, frame, wall, perspective or horizon.',
      'It is the stage people and furniture stand on, not a subject: calm and low in contrast, within a few close shades of one mid-dark colour.',
      'Even lighting and no single landmark or centre point, so it repeats seamlessly on all four edges.',
    ].join('\n'),
  },
  animation: 'Stylised low-poly dark-fantasy isometric beastfolk animation: carved flat-faceted shapes in unlit twilight-mineral colours that stay constant across every frame.',
  judge: {
    game: 'a stylised low-poly luminous dark-fantasy isometric RPG populated exclusively by beastfolk',
    look: 'carved flat-faceted low-poly shapes with crisp bevels, grounded twilight-mineral colours (obsidian-slate, smoked timber, weathered bone, tarnished brass, crisp amber/cyan accents), no outlines or baked shadows, zero human faces or skin on characters, seen from the same isometric corner',
  },
  normalMap: [
    'Make the tangent-space normal map of the attached game picture, for 2D lighting.',
    'Exactly the same shapes, outline and size as the picture, every detail in the same place, filling the same frame.',
    'Colours mean the direction each surface faces: flat facing the viewer is lavender blue (128, 128, 255); facing right is pinker, facing left is bluer-green; facing the top of the picture is greener, facing the bottom is more purple.',
    'Every flat facet is one even colour for the one way it faces, with crisp edges where facets meet; nothing is rounded or bumpy.',
    'Where the picture is empty or magenta, fill with flat lavender blue (128, 128, 255).',
    'No shading, no light, no colours of the picture itself, no outlines, no writing.',
  ].join('\n'),
  // Each kit look names its own colours, so these words set only how a texture is painted, not its palette.
  kitTextures: [
    'Every texture is flat and seen square-on, like a scan of a flat surface held straight in front of the camera: no perspective, no isometric view, no 3D, no depth, no objects drawn on top.',
    'Built from a few flat facets of solid colour with crisp edges and very low contrast, soft and muted, in the colours each texture below names.',
    'No lighting at all: no shading, no shadows, no highlights, no gradients, no darker edges or corners, no glow; the same brightness all over each texture.',
    'No border, frame or outline round any shape. No writing, letters or symbols.',
  ].join(' '),
};

/** Every style the game knows, by id. A new style is one more entry. */
export const STYLE_PROFILES: Record<string, StyleProfile> = { [FLAT_ISOMETRIC.id]: FLAT_ISOMETRIC };

/** The style new pictures are painted in when ART_STYLE names none: the isometric camera's. */
export const DEFAULT_STYLE = FLAT_ISOMETRIC;

/** The style ART_STYLE names, or the default style (with a warning when the name is unknown). */
export function chooseStyle(env: Record<string, string | undefined> = process.env): StyleProfile {
  const id = env.ART_STYLE?.trim();
  if (!id) return DEFAULT_STYLE;
  const found = STYLE_PROFILES[id];
  if (!found) console.warn(`ART_STYLE=${id} is not a known art style (${Object.keys(STYLE_PROFILES).join(', ')}), so ${DEFAULT_STYLE.id} is used.`);
  return found ?? DEFAULT_STYLE;
}

/** The style this server paints in, chosen once at start-up. */
export const STYLE: StyleProfile = chooseStyle();
