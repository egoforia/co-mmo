import { darknessReason } from './ground-darkness.ts';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { biomeLook, hasShippedKit, type ArtEntry, type ArtManifest, type BiomeId, type Footprint } from '@co-mmo/shared';
import { GUIDE_LABEL, footprintGuide } from './footprint-guide.ts';
import type { KitAsset } from './kit.ts';
import { pictureName } from './names.ts';
import { makeSeamless, removeGuideMarksInFrame, removeKeyBackground } from './postprocess.ts';
import type { GeneratedImage, ImageProvider } from './provider.ts';
import { buildPrompt, paintedFootprint } from './style.ts';
import { retryNote, tileChecks } from './style-check.ts';
import { busyReason, surfaceStats } from './surface-check.ts';
import { raiseRamp, raisedLength } from './ramp-raise.ts';
import { fitToBox, scaleToFootprint } from './wish-art.ts';

// The biome kit for biomes no launch region uses: the ground, water, trees
// and rocks a wished region is built from. Each biome's kit is painted once,
// by the image model chosen in God's View, the first time a region of that
// biome is wished, and every later region of the biome reuses it.

const OPEN_WATER = 'flat open water seen from directly above, as if cut from the middle of a large lake: no shore, bank, rim, border, ripple rings, swirl or whirlpool, no centre point';
const OPEN_SURFACE = 'flat open surface seen from directly above, as if cut from the middle of a large lake: no shore, bank, rim, border, ripple rings, swirl or whirlpool, no centre point; any small marks spread evenly';

/** What each kit piece looks like, per biome (Style Bible, biome signatures). */
interface KitLook {
  ground: Pick<KitAsset, 'silhouetteHook' | 'body' | 'materials' | 'colors' | 'details' | 'mood'>;
  water: Pick<KitAsset, 'name' | 'silhouetteHook' | 'colors' | 'details' | 'mood' | 'notWater' | 'span' | 'centerCrop' | 'framing'>;
  trees: [Pick<KitAsset, 'name' | 'silhouetteHook' | 'body' | 'materials' | 'colors' | 'details' | 'mood'>, Pick<KitAsset, 'name' | 'silhouetteHook' | 'body' | 'materials' | 'colors' | 'details' | 'mood'>];
  rock: Pick<KitAsset, 'name' | 'silhouetteHook' | 'body' | 'materials' | 'colors' | 'details' | 'mood'>;
}

const LOOKS: Partial<Record<BiomeId, KitLook>> = {
  'verdant-meadows': {
    ground: {
      silhouetteHook: 'twilight barrow-hill turf in dark mossy clumps with sparse pale moon-daisies', body: 'flat low-value lawn, faceted clumps spread evenly',
      materials: ['twilight turf', 'dark clover'], colors: { main: 'deep barrow moss-green (#2d4530)', secondary: 'muted slate-green (#243628)', accent: 'sparse moon-ivory and tarnished gold buds' },
      details: ['dark clover leaves', 'sparse moon-daisies'], mood: 'wistful, ancient',
    },
    water: { name: 'Barrow pond water', span: 8, centerCrop: undefined, silhouetteHook: 'deep still slate-teal barrow water with faint softly feathered submerged current veils and subtle murky depth', colors: { main: 'dark cool slate-teal (#1f3c4b)', secondary: 'a barely darker slate-blue (#1c3846), almost the same lightness' }, details: ['faint softly feathered current veils dissolving smoothly into dark water', 'nothing floating on it, very low contrast'], mood: 'hushed, ancient, still' },
    trees: [
      { name: 'Ancient barrow oak', silhouetteHook: 'a gnarled dark-barked oak with a broad sculpted crown of deep twilight green', body: 'stout furrowed trunk, wide faceted canopy', materials: ['charcoal oak bark', 'foliage'], colors: { main: 'deep moss-green (#2f4d34)', secondary: 'smoked oak trunk (#382b22)', accent: 'tarnished amber acorns' }, details: ['carved root flare'], mood: 'ancient, steadfast' },
      { name: 'Blackthorn shrub', silhouetteHook: 'a sculpted dark blackthorn shrub dotted with moon-pale buds', body: 'low wide thorny bush', materials: ['thorny branches', 'leaves'], colors: { main: 'dark pine-green (#263d2c)', secondary: 'charcoal twigs', accent: 'pale ivory blossoms' }, details: ['dark thorns'], mood: 'folkloric' },
    ],
    rock: { name: 'Barrow stone', silhouetteHook: 'a weathered dark lichen-crusted standing boulder', body: 'low wide faceted stone', materials: ['slate stone', 'lichen'], colors: { main: 'dark pewter-slate (#383e4a)', secondary: 'moss green', accent: 'faint carved spiral' }, details: ['chipped bevels'], mood: 'ancient' },
  },
  'mushroom-hollow': {
    ground: {
      silhouetteHook: 'deep velvet-indigo mycelium mats woven over dark spore soil with cyan bioluminescent specks', body: 'flat low-value fungal ground, mats spread evenly',
      materials: ['dark soil', 'mycelium'], colors: { main: 'deep velvet-indigo (#241c36)', secondary: 'dark plum-slate (#322345)', accent: 'crisp cyan bioluminescent specks (#5cf2e8)' },
      details: ['fine silver-cyan mycelium threads', 'dark spore clusters'], mood: 'uncanny, enchanted',
    },
    water: { name: 'Hollow pool water', span: 8, centerCrop: undefined, silhouetteHook: 'deep bioluminescent cavern cyan-teal water with faint softly feathered underwater cyan-teal current veils and subtle murky subterranean depth', colors: { main: 'deep bioluminescent cavern cyan-teal (#153944)', secondary: 'muted subterranean mineral teal (#1b4652), barely a shade lighter' }, details: ['faint softly feathered underwater cyan-teal current veils dissolving smoothly into dark cavern water', 'no spore dots, no glitter specks, nothing floating on it, very low contrast'], mood: 'uncanny, hushed, subterranean, softly luminous' },
    trees: [
      { name: 'Giant capped mushroom', silhouetteHook: 'a towering dark velvet-plum mushroom cap with glowing cyan and cerise gill-veins on a smoked-ivory stalk', body: 'tall sculpted stalk, broad faceted cap', materials: ['fungal cap', 'glowing gills'], colors: { main: 'deep plum-indigo (#3b244f)', secondary: 'smoked bone stalk (#b8b0a4)', accent: 'luminous cyan (#5cf2e8) and cerise (#d94c8f) gill-veins' }, details: ['glowing under-gills'], mood: 'uncanny, wondrous' },
      { name: 'Mushroom cluster', silhouetteHook: 'three tiered dark-indigo spiral mushrooms with glowing cyan rims', body: 'low wide faceted cluster', materials: ['fungal flesh'], colors: { main: 'deep violet-slate (#2f2245)', secondary: 'dark burgundy', accent: 'bioluminescent cyan rim (#5cf2e8)' }, details: ['faceted spiral caps'], mood: 'enchanted, strange' },
    ],
    rock: { name: 'Spore stone', silhouetteHook: 'a faceted dark cavern slate boulder encrusted with glowing cyan micro-fungi', body: 'low wide angular boulder', materials: ['cavern slate', 'shelf fungi'], colors: { main: 'dark indigo-slate (#2b2a3d)', secondary: 'deep plum', accent: 'cyan bioluminescent caps (#5cf2e8)' }, details: ['tiny glowing shelf fungi'], mood: 'subterranean' },
  },
  frostpeak: {
    ground: {
      silhouetteHook: 'wind-scoured storm-slate crags dusted with muted rime-silver frost', body: 'flat low-value alpine stone and dark rime drifts spread evenly',
      materials: ['storm slate', 'rime frost'], colors: { main: 'dark storm-slate (#364254)', secondary: 'muted rime-blue (#5c6f87)', accent: 'faint aurora-mint ice veins (#6ef0d6)' },
      details: ['wind-sheared slate facets', 'thin rime-silver seams'], mood: 'austere, windswept, ancient',
    },
    // One picture over 8x8 tiles, uncropped: frozen dark translucent glacier black-ice tarn with soft cloudy sub-ice frost veils and sparse hairline freeze fractures (docs/ground-and-water.md).
    water: {
      name: 'Frozen glacial tarn',
      span: 8,
      centerCrop: undefined,
      framing: [
        'A frozen water texture tile: a smooth continuous sheet of dark translucent glacier black-ice over deep frozen alpine water, seen from directly above and filling the entire square frame edge to edge.',
        'No shore, bank, snowdrift rim, border, open liquid waves, ripple rings or centre point, so it repeats seamlessly on all four edges.',
        'Dark translucent black-ice at night: one deep cold glacier blue-teal ice body with softly clouded sub-surface rime-frost haze trapped inside the ice and only four to six long, faint, delicate branching hairline frost-stress fracture veins across the whole expanse, muted and low in contrast, with wide calm stretches of smooth dark black-ice between them (never a shattered cobble grid or bright white cracks).',
        'Clearly darker and more glacier-teal than Frostpeak\'s grey slate crags so the frozen shore reads at a glance by day and by night. No sun glare, specular highlight or sky reflection.',
      ].join('\n'),
      silhouetteHook: 'smooth dark translucent glacier black-ice frozen solid over deep alpine water, clouded with faint sub-surface rime-frost veils and a few long delicate muted ice-cyan hairline freeze fractures',
      colors: {
        main: 'deep translucent glacier black-ice teal-navy (#173245)',
        secondary: 'cloudy sub-surface rime-frost blue-teal (#214359), barely a shade lighter',
        accent: 'sparse faint muted ice-cyan hairline frost-fracture veins (#436e82), subtle and never bright white',
      },
      details: [
        'four to six long thin faintly branching hairline freeze-stress veins trapped inside smooth dark translucent black-ice, with wide calm dark ice expanses between them',
        'softly feathered cloudy rime-frost haze suspended beneath the frozen surface, no flowing liquid waves, no snow piles, very low contrast',
      ],
      mood: 'frozen, silent, bitter, crystalline, deep',
    },
    trees: [
      { name: 'Rime-clad pine', silhouetteHook: 'a tall storm-bent dark spruce dusted with rime-silver frost', body: 'slim angular evergreen', materials: ['dark spruce needles', 'rime frost'], colors: { main: 'deep slate-pine (#1f3633)', secondary: 'muted rime-silver (#b8c8dc)', accent: 'aurora-cyan icicles (#6ef0d6)' }, details: ['crystalline icicles on lower boughs'], mood: 'vigilant, cold' },
      { name: 'Aurora ice monolith', silhouetteHook: 'jutting faceted shards of dark glacier ice veined with luminous aurora-cyan', body: 'tall angular crystal cluster', materials: ['glacier ice', 'storm slate'], colors: { main: 'deep glacier blue-slate (#2e465e)', secondary: 'rime-silver (#b8cce0)', accent: 'luminous aurora-mint core (#6ef0d6)' }, details: ['wind-carved facets'], mood: 'arcane, alpine' },
    ],
    rock: { name: 'Storm-slate boulder', silhouetteHook: 'a jagged storm-slate crag capped with rime-silver and First Watch runes', body: 'low wide angular boulder', materials: ['storm slate', 'rime'], colors: { main: 'charcoal storm-slate (#2d3747)', secondary: 'rime-silver (#aebfd4)', accent: 'aurora-cyan rune mark (#6ef0d6)' }, details: ['chipped alpine bevels'], mood: 'stoic' },
  },
  'ember-wastes': {
    ground: {
      silhouetteHook: 'fissured black volcanic basalt and scorched obsidian-ash with glowing molten amber cracks', body: 'flat low-value broken ground, fissures spread evenly',
      materials: ['volcanic basalt', 'obsidian ash'], colors: { main: 'charcoal obsidian-plum (#26202b)', secondary: 'scorched ash-slate (#3d3842)', accent: 'thin molten amber-orange fissures (#ff9d3b)' },
      details: ['angular basalt grit', 'thin glowing magma seams'], mood: 'brooding, smouldering, ancient',
    },
    // Was a busy web of small crust plates, as dark on average as its ground; repainted by the ground rules (docs/ground-and-water.md).
    water: { name: 'Lava', notWater: true, silhouetteHook: 'a slow sea of molten rock: broad calm flows of deep ember-orange melt carrying four or five large dark rust-brown crust rafts with ragged torn edges', colors: { main: 'deep molten ember-orange (#b4521c)', secondary: 'a slightly darker cooling ember-red melt (#9a421c)', accent: 'dull rust-red crust rafts (#7a3420), only a few shades darker than the melt, never black or brown-black' }, details: ['wide calm molten areas between the rafts', 'no small bits, no web of cracks'], mood: 'perilous, slow, smouldering' },
    trees: [
      { name: 'Basalt column', silhouetteHook: 'a cluster of tall hexagonal black-basalt columns veined with ember-orange glow', body: 'faceted hexagonal columns of varied heights', materials: ['volcanic basalt'], colors: { main: 'charcoal basalt (#26222c)', secondary: 'dark obsidian-plum (#362a3d)', accent: 'molten ember-orange seams (#ff9d3b)' }, details: ['faint heat shimmer'], mood: 'austere, monumental' },
      { name: 'Burnt tree', silhouetteHook: 'a petrified charred ironwood snag with smouldering ember fissures in its bark', body: 'gnarled blackened trunk, skeletal low-poly boughs', materials: ['charred ironwood'], colors: { main: 'charred ash-black (#292428)', secondary: 'weathered soot-grey (#4f484e)', accent: 'glowing ember-gold heart (#ffb35c)' }, details: ['drifting ember sparks'], mood: 'elegiac, uncanny' },
    ],
    rock: { name: 'Smoking vent', silhouetteHook: 'a jagged black-basalt fumarole mound venting a glowing ember fissure', body: 'low wide faceted basalt mound', materials: ['volcanic basalt'], colors: { main: 'charcoal basalt (#28232d)', secondary: 'scorched rust-umber (#5c3028)', accent: 'molten amber vent glow (#ff9d3b)' }, details: ['crisp ash wisp'], mood: 'smouldering, warded' },
  },
  'murkmire-swamp': {
    ground: {
      // Was a lattice of same-sized clumps (grain 9); repainted by the ground rules (docs/ground-and-water.md).
      silhouetteHook: 'black sucking peat mud of a haunted bog at dusk, with a few long streaks of wetter mud that all flow roughly the same way, like the ripples of a dune',
      body: 'flat bog mud seen from high above, deliberately low in detail and with nothing lying on it: one flat dark mud colour with only five to seven wetter streaks across the whole picture, of very different lengths and widths, with ragged ends; large empty calm areas between them; no small shapes',
      materials: ['peat mud'], colors: { main: 'dark peat-olive mud (#30352a)', secondary: 'a barely different wet olive-black (#2b3026), almost the same lightness' },
      details: ['very low contrast: the whole picture stays within the two colours given, so the streaks are only just visible', 'as plain and calm as a flat wet sand shore, but foul and still'], mood: 'hushed, eerie, damp, oppressive',
    },
    water: { name: 'Swamp water', span: 8, centerCrop: undefined, silhouetteHook: 'turbid dark muddy bog-moss green swamp water clouded with faint softly feathered underwater drifts of suspended olive-brown peat silt', colors: { main: 'dark murky bog-moss green (#1b321e), green and muddy with no blue', secondary: 'turbid muddy olive-silt green (#20331d), barely a shade warmer and muddier' }, details: ['faint softly feathered clouds and current veils of suspended muddy olive peat-silt dissolving smoothly into murky dark green bog water', 'turbid stagnant bog water, green and muddy rather than blue or clear teal', 'nothing floating on it, no lily pads, very low contrast'], mood: 'eerie, hushed, stagnant, murky' },
    trees: [
      { name: 'Hanging moss tree', silhouetteHook: 'a crooked bog cypress draped in long curtains of dark witch-moss', body: 'twisted dark trunk on buttress roots', materials: ['bog bark', 'moss'], colors: { main: 'deep bog-olive (#2c3b28)', secondary: 'charred bark (#29221c)', accent: 'witchlight green moss tips (#9ce06c)' }, details: ['draped moss curtains'], mood: 'haunted, folkloric' },
      { name: 'Dead snag', silhouetteHook: 'a skeletal split bog-snag hung with a tarnished brass ward-lantern', body: 'thin crooked dead trunk', materials: ['weathered bog wood', 'vines'], colors: { main: 'weathered ash-umber (#3b342d)', secondary: 'dark teal vines', accent: 'warm amber ward-lantern (#ffb35c)' }, details: ['tiny brass ward-bell'], mood: 'eerie, warded' },
    ],
    rock: { name: 'Mossy stump', silhouetteHook: 'a sunken black-oak stump encrusted with glowing bog-fungi', body: 'low wide faceted stump', materials: ['bog oak', 'moss'], colors: { main: 'charcoal umber (#2b231d)', secondary: 'deep moss (#2f4028)', accent: 'luminous green spore caps (#9ce06c)' }, details: ['glowing shelf mushrooms'], mood: 'damp, ancient' },
  },
  'sky-ruins': {
    ground: {
      // Was painted tilted, a busy carpet of slabs (lightness 108, spread 29); repainted by the ground rules (docs/ground-and-water.md).
      silhouetteHook: 'the worn pavement of a fallen sky temple: one vast weathered slab of astral slate, worn smooth by wind, split by a few long thin cracks into large plates of very different sizes',
      body: 'perfectly flat pavement seen from straight above, deliberately low in detail and with nothing lying on it and no raised edges: one flat slate colour split by only a few long thin cracks; large empty calm areas between them; no small shapes',
      materials: ['astral slate'], colors: { main: 'weathered dusk astral slate (#4a4f66)', secondary: 'a barely different pale slate (#50556b), almost the same lightness' },
      details: ['very low contrast: the whole picture stays within the two colours given; the cracks are only a shade darker than the stone', 'as plain and calm as a flat wet sand shore, but ancient and wind-scoured'], mood: 'elegiac, ancient, lonely, high and cold',
    },
    water: { name: 'Twilight cloud sea', notWater: true, silhouetteHook: 'deep nocturnal indigo-violet cloud banks with faint star-gold crests', colors: { main: 'deep twilight indigo (#222845)', secondary: 'bruised-plum cloud (#36304f)', accent: 'faint astral gold glints (#e0b44c)' }, details: ['faceted cloud planes spread evenly'], mood: 'vast, nocturnal' },
    trees: [
      { name: 'Shattered astral column', silhouetteHook: 'a fluted bone-marble and dark slate column snapped across the top and wrapped in dark ivy', body: 'fluted low-poly column', materials: ['bone marble', 'astral slate', 'ivy'], colors: { main: 'weathered bone-stone (#9e988c)', secondary: 'dark astral slate (#343b57)', accent: 'tarnished gold capital (#e0b44c)' }, details: ['dark ivy tendrils'], mood: 'elegiac, ancient' },
      { name: 'Sanctuary bell arch', silhouetteHook: 'a pointed gothic bone-stone arch suspending a verdigris bronze memory-bell', body: 'narrow gothic arch', materials: ['bone stone', 'patinated bronze'], colors: { main: 'weathered bone-stone (#9e988c)', secondary: 'verdigris bronze (#3d6e65)', accent: 'cyan rune sigil (#64f0df)' }, details: ['dark ivy on one pier'], mood: 'solemn, sacred' },
    ],
    rock: { name: 'Fallen owl-warden relief', silhouetteHook: 'a toppled carved stone owl-warden capital overgrown with dark ivy', body: 'low wide faceted stone fragment', materials: ['carved stone', 'ivy'], colors: { main: 'weathered pewter-stone (#4a5066)', secondary: 'bone-ivory relief (#a8a092)', accent: 'dark pine ivy' }, details: ['carved feather planes'], mood: 'forgotten, sacred' },
  },
};

/** Approved launch-kit art sent along so the new kit matches the old. */
const PROP_REFERENCES = ['woods-tree-a', 'sanctum-blossom-tree-a'];
const ROCK_REFERENCES = ['woods-rock', 'desert-rock'];

/** Pictures a biome needs before its regions can be drawn in their own art. */
export function wildKit(biome: BiomeId): KitAsset[] {
  const look = LOOKS[biome];
  if (!look || hasShippedKit(biome)) return [];
  const ids = biomeLook(biome);
  return [
    { id: ids.ground, name: `${biome} ground`, kind: 'tile', biome, ...look.ground },
    { id: ids.water, kind: 'tile', biome, body: look.water.notWater ? OPEN_SURFACE : OPEN_WATER, centerCrop: 0.5, water: true, ...look.water },
    ...look.trees.map((tree, i) => ({ id: ids.trees[i]!, kind: 'prop' as const, biome, references: PROP_REFERENCES, ...tree })),
    { id: ids.rocks[0]!, kind: 'prop', biome, references: ROCK_REFERENCES, ...look.rock },
  ];
}

/** Box a kit sprite is fitted into, base at the bottom centre (as the launch kit). */
function box(asset: KitAsset): { width: number; height: number } {
  return asset.id.endsWith('-rock') ? { width: 128, height: 128 } : { width: 192, height: 256 };
}

/**
 * Paints one kit picture: a tile is cut from the middle when asked and made
 * to repeat without seams; a sprite has its key background removed and is
 * fitted to its box. Writes `<id>.png` into `outDir`.
 */
export interface ResolveRefOptions {
  anchorDir: string;
  outDir?: string;
  artDir?: string;
  readArt?: (file: string) => Promise<Buffer>;
  nameOf?: (id: string) => Promise<string> | string;
}

/** Resolves reference image data and display label from assetId, versionId, or ref hash. */
export async function resolveReferenceImage(
  ref: string,
  options: ResolveRefOptions,
): Promise<{ data: Buffer; label: string } | undefined> {
  const { anchorDir, outDir, artDir, readArt, nameOf } = options;
  let data: Buffer | undefined;
  let label = ref;

  if (ref.startsWith('ref:')) {
    const hash = ref.slice(4);
    const refPath = artDir
      ? resolve(artDir, 'references', `${hash}.png`)
      : outDir
        ? resolve(outDir, '..', 'references', `${hash}.png`)
        : undefined;
    if (refPath) data = await readFile(refPath).catch(() => undefined);
    label = `Reference ${hash.slice(0, 6)}`;
  } else {
    const [assetId, versionId] = ref.includes('@') ? ref.split('@', 2) : [ref, undefined];
    const baseLabel = nameOf ? (await nameOf(assetId!)) : pictureName(assetId!);

    if (versionId === 'shipped') {
      label = `${baseLabel} (Shipped)`;
      for (const path of [
        resolve(anchorDir, `${assetId}.png`),
        resolve(anchorDir, 'raw', `${assetId}.png`),
      ]) {
        data = await readFile(path).catch(() => undefined);
        if (data) break;
      }
      if (!data && readArt) {
        data = await readArt(`assets/anchors/${assetId}.png`).catch(() => undefined)
          ?? await readArt(`art/${assetId}.png`).catch(() => undefined)
          // The biggest shipped pictures are lossless WebP (water, large set pieces).
          ?? await readArt(`art/${assetId}.webp`).catch(() => undefined);
      }
    } else if (versionId && versionId !== 'current') {
      label = `${baseLabel} (${versionId})`;
      const histDir = artDir
        ? resolve(artDir, 'history', assetId!.replace(/:/g, '~'))
        : outDir
          ? resolve(outDir, '..', 'history', assetId!.replace(/:/g, '~'))
          : undefined;
      if (histDir) {
        for (const file of [`${versionId}.png`, `${versionId}.webp`]) {
          data = await readFile(resolve(histDir, file)).catch(() => undefined);
          if (data) break;
        }
      }
      if (!data && readArt) {
        data = await readArt(`wished-art/history/${assetId!.replace(/:/g, '~')}/${versionId}.png`).catch(() => undefined)
          ?? await readArt(`wished-art/history/${assetId!.replace(/:/g, '~')}/${versionId}.webp`).catch(() => undefined);
      }
    } else {
      // Current / latest version: check outDir / redone FIRST!
      label = baseLabel;
      const redoneDirs = [
        outDir,
        artDir ? resolve(artDir, 'redone') : undefined,
        artDir,
      ].filter(Boolean) as string[];
      for (const dir of redoneDirs) {
        for (const path of [resolve(dir, `${assetId}.png`), resolve(dir, 'raw', `${assetId}.png`)]) {
          data = await readFile(path).catch(() => undefined);
          if (data) break;
        }
        if (data) break;
      }
      if (!data && readArt) {
        data = await readArt(`wished-art/redone/${assetId}.png`).catch(() => undefined)
          ?? await readArt(`wished-art/${assetId}.png`).catch(() => undefined);
      }
      // Fallback to shipped anchors only if not redone yet
      if (!data) {
        for (const path of [
          resolve(anchorDir, `${assetId}.png`),
          resolve(anchorDir, 'raw', `${assetId}.png`),
        ]) {
          data = await readFile(path).catch(() => undefined);
          if (data) break;
        }
        if (!data && readArt) {
          data = await readArt(`assets/anchors/${assetId}.png`).catch(() => undefined)
            ?? await readArt(`art/${assetId}.png`).catch(() => undefined)
            ?? await readArt(`art/${assetId}.webp`).catch(() => undefined)
            ?? await readArt(assetId!).catch(() => undefined);
        }
        if (!data && assetId === 'ref-isometric-standing') {
          for (const p of [
            resolve(process.cwd(), 'packages/client/public/art/ref-isometric-standing.png'),
            resolve(process.cwd(), 'assets/anchors/ref-isometric-standing.png'),
          ]) {
            data = await readFile(p).catch(() => undefined);
            if (data) break;
          }
        }
      }
    }
  }

  if (!data) return undefined;
  return { data, label };
}

export async function paintKitAsset(
  asset: KitAsset,
  provider: ImageProvider,
  anchorDir: string,
  outDir: string,
  /** A repaint's own size, and the Owner's added words, custom references or whole reworded prompt. */
  extra: {
    box?: { width: number; height: number };
    note?: string;
    prompt?: string;
    references?: string[];
    artDir?: string;
    readArt?: (file: string) => Promise<Buffer>;
    nameOf?: (id: string) => Promise<string> | string;
    /** The tiles its footprint guide shows and its words name, in place of its own footprint (the Owner's pick); it is still sized to its own. */
    tiles?: Footprint;
  } = {},
): Promise<{ image: GeneratedImage; entry: ArtEntry; prompt: string; references: string[] }> {
  const references: GeneratedImage[] = [];
  const sent: string[] = [];
  const labels: string[] = [];
  const refList = extra.references ?? asset.references ?? [];
  for (const ref of refList) {
    const resolved = await resolveReferenceImage(ref, {
      anchorDir,
      outDir,
      artDir: extra.artDir,
      readArt: extra.readArt,
      nameOf: extra.nameOf,
    });
    if (!resolved) continue;
    references.push({ mimeType: 'image/png', data: resolved.data });
    sent.push(ref);
    labels.push(resolved.label);
  }
  const own = paintedFootprint(asset.id, asset.kind);
  const footprint = own && extra.tiles ? extra.tiles : own;
  // Last, as its words say: the patch it stands on, at the camera's exact angle.
  if (footprint) {
    references.push({ mimeType: 'image/png', data: await footprintGuide(footprint) });
    labels.push(GUIDE_LABEL);
  }
  const words = buildPrompt(asset, footprint);
  const prompt = extra.prompt?.trim() ? extra.prompt : extra.note?.trim() ? `${words}\nAlso: ${extra.note.trim()}` : words;
  let image = await provider.generate({ prompt, references, labels });
  // A ground or water texture painted too pale or too busy, or a ground far from its colour's darkness, is painted once more, told why.
  if (asset.kind === 'tile') {
    const stats = await surfaceStats(image.data, asset.centerCrop, asset.span);
    const why = (await tileChecks(image.data)).why ?? busyReason(stats) ?? (asset.water || asset.framing ? undefined : darknessReason(stats.mean, asset.colors.main));
    if (why) image = await provider.generate({ prompt: `${prompt}\n${retryNote(why)}`, references, labels });
  }
  // The untouched picture is kept, so it can be processed again for free.
  await mkdir(resolve(outDir, 'raw'), { recursive: true });
  await writeFile(resolve(outDir, 'raw', `${asset.id}.png`), await sharp(image.data).png().toBuffer());
  const entry = await processKitAsset(asset, image.data, outDir, extra.box);
  return { image, entry, prompt, references: sent };
}

/** Turns a provider image into the game copy of a kit piece. */
export async function processKitAsset(asset: KitAsset, raw: Buffer, outDir: string, fit = box(asset)): Promise<ArtEntry> {
  const png = await sharp(raw).png().toBuffer();
  let out: Buffer;
  let size: { width: number; height: number };
  let view: ArtEntry['view'];
  if (asset.kind === 'tile') {
    const cropped = asset.centerCrop ? await cropCenter(png, asset.centerCrop) : png;
    // A ground painted over several tiles each way keeps that many tiles' pixels (docs/ground-and-water.md).
    const side = 128 * (asset.span ?? 1);
    out = await sharp(await makeSeamless(cropped)).resize(side, side, { fit: 'cover', kernel: 'lanczos3' }).png().toBuffer();
    size = { width: side, height: side };
  } else {
    const { png: keyed } = await removeKeyBackground(png, undefined, { holes: true });
    // Painted standing on its tiles, it is sized to them, not to its old box.
    const footprint = paintedFootprint(asset.id, asset.kind);
    if (footprint) {
      // The footprint guide it was sent sometimes comes back painted on the ground under it:
      // cleared, but its frame kept, since painted to the guide the piece is sized right by it.
      out = await scaleToFootprint((await removeGuideMarksInFrame(keyed)).png, footprint);
      // A ramp must reach the floor above, however low it was painted.
      const ramp = raisedLength(asset.id);
      if (ramp) out = await raiseRamp(out, ramp);
      const { width = 0, height = 0 } = await sharp(out).metadata();
      size = { width, height };
      view = 'isometric';
    } else {
      size = fit;
      out = await fitToBox(keyed, size);
    }
  }
  await mkdir(outDir, { recursive: true });
  await writeFile(resolve(outDir, `${asset.id}.png`), out);
  return { file: `${asset.id}.png`, kind: asset.kind, ...size, ...(view ? { view } : {}) };
}

async function cropCenter(png: Buffer, share: number): Promise<Buffer> {
  const { width = 0, height = 0 } = await sharp(png).metadata();
  const w = Math.round(width * share);
  const h = Math.round(height * share);
  return sharp(png)
    .extract({ left: Math.round((width - w) / 2), top: Math.round((height - h) / 2), width: w, height: h })
    .resize(width, height, { kernel: 'lanczos3' })
    .png()
    .toBuffer();
}

/** Where painted biome kits are kept and served from, under the wished-art directory. */
export const KIT_ART_PATH = 'wished-art/biomes';

/** Reads the manifest of kit art painted so far. */
export async function readKitManifest(dir: string): Promise<ArtManifest> {
  return JSON.parse(await readFile(resolve(dir, 'manifest.json'), 'utf8').catch(() => '{}')) as ArtManifest;
}
