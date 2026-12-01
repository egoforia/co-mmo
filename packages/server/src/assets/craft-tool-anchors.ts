import type { TieredAsset } from './skill-anchors.ts';

// The seven craft tools' bag & held pictures (gather and craft plan, step 4),
// styled in Style Bible v4 ("Twilight Mythic") and shipped at launch-item size.

const ITEM_REFERENCES = ['item-wooden-sword', 'item-tonic'];

/** One tool picture per craft, by the art id its items use (`item-tool-<craft>`). */
export const CRAFT_TOOL_ANCHORS: TieredAsset[] = [
  {
    id: 'item-tool-woodcarving', name: 'Woodcarver\'s axe', kind: 'item', biome: 'any', references: ITEM_REFERENCES,
    silhouetteHook: 'a compact bearded hand-axe with a cold-forged dark iron head and a smoked-ash haft wrapped in oxblood leather',
    body: 'shown diagonally, grip at the lower left, head up', materials: ['cold-forged iron', 'smoked ash wood', 'oxblood leather'], colors: { main: 'smoked walnut-ash (#543c2b)', secondary: 'cold-forged dark iron (#363f4f)', accent: 'oxblood leather grip (#78242e) and bright honed bevel' },
    details: ['gleaming honed bevel', 'carved wood facets'], mood: 'sturdy, weathered', extra: { category: 'tool', craft: 'Woodcarving' },
  },
  {
    id: 'item-tool-leatherwork', name: 'Skinning knife', kind: 'item', biome: 'any', references: ITEM_REFERENCES,
    silhouetteHook: 'a curved crescent-bladed skinning knife hafted in carved smoked-bone antler bound with dark sinew',
    body: 'shown diagonally, grip at the lower left, blade up', materials: ['dark steel', 'carved antler', 'sinew'], colors: { main: 'honed pewter-steel (#8c9bb0)', secondary: 'weathered bone-antler (#bfb5a2)', accent: 'charcoal sinew binding (#332a26)' },
    details: ['sinew-lashed bolster'], mood: 'keen, folkloric', extra: { category: 'tool', craft: 'Leatherwork' },
  },
  {
    id: 'item-tool-tailoring', name: 'Tailor\'s shears', kind: 'item', biome: 'any', references: ITEM_REFERENCES,
    silhouetteHook: 'long sanctuary tailor\'s shears with tarnished antique-brass finger loops and dark steel blades',
    body: 'shown diagonally, handles at the lower left, points up', materials: ['tarnished brass', 'dark steel', 'oxblood silk'], colors: { main: 'tarnished antique brass (#b88b3c)', secondary: 'honed dark steel (#5e6b7d)', accent: 'oxblood silk tassel (#8c2633)' },
    details: ['brass pivot rivet'], mood: 'exact, poised', extra: { category: 'tool', craft: 'Tailoring' },
  },
  {
    id: 'item-tool-smithing', name: 'Miner\'s pick', kind: 'item', biome: 'any', references: ITEM_REFERENCES,
    silhouetteHook: 'a heavy delve-pick with a curved two-pointed black-iron head collared in tarnished bronze on a smoked-oak shaft',
    body: 'shown diagonally, grip at the lower left, head up', materials: ['forged iron', 'smoked oak', 'tarnished bronze'], colors: { main: 'cold-forged iron (#323a4a)', secondary: 'smoked oak (#4a3528)', accent: 'tarnished bronze collar (#a87932)' },
    details: ['riveted bronze socket'], mood: 'unyielding, delve-worn', extra: { category: 'tool', craft: 'Smithing' },
  },
  {
    id: 'item-tool-fletching', name: 'Fletching knife', kind: 'item', biome: 'any', references: ITEM_REFERENCES,
    silhouetteHook: 'a slender straight fletching blade with a pale bone handle and a barred storm-falcon pinion lashed beside it',
    body: 'shown diagonally, grip at the lower left, blade up', materials: ['silver steel', 'carved bone', 'falcon feather'], colors: { main: 'weathered bone (#c8bfb0)', secondary: 'gleaming silver-steel (#a8b8cc)', accent: 'storm-slate and amber raptor feather (#ffb35c)' },
    details: ['quill-trimming notch in the spine'], mood: 'keen, exact', extra: { category: 'tool', craft: 'Fletching' },
  },
  {
    id: 'item-tool-herbalism', name: 'Herbalist\'s sickle', kind: 'item', biome: 'any', references: ITEM_REFERENCES,
    silhouetteHook: 'a crescent verdigris-bronze ritual sickle on a gnarled bog-oak handle hung with a glowing night-herb sprig',
    body: 'shown diagonally, grip at the lower left, crescent blade up', materials: ['patinated bronze', 'bog oak', 'hemp twine'], colors: { main: 'verdigris-patinated bronze (#549e8a)', secondary: 'charred bog-oak (#382a22)', accent: 'luminous cyan spore-herb sprig (#5cf2e8)' },
    details: ['twine-wrapped grip'], mood: 'folkloric, warded', extra: { category: 'tool', craft: 'Herbalism' },
  },
  {
    id: 'item-tool-jewellery', name: 'Jeweller\'s pliers', kind: 'item', biome: 'any', references: ITEM_REFERENCES,
    silhouetteHook: 'fine-nosed cold-silver reliquary pliers clasping a luminous cyan-nacre pearl in their jaws',
    body: 'shown diagonally, leather-wrapped handles at the lower left, tips up', materials: ['cold-forged silver', 'abyssal pearl', 'teal leather'], colors: { main: 'gleaming silver-steel (#b8c8dc)', secondary: 'deep kelp-leather grips (#244745)', accent: 'luminous cyan-nacre pearl (#5ef2e4)' },
    details: ['glowing pearl held in the jaws'], mood: 'delicate, sacred', extra: { category: 'tool', craft: 'Jewellery' },
  },
];
