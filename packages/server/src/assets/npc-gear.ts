import { heldBehind, type IsoWay } from '@co-mmo/shared';

export type CarrySide = 'right' | 'left' | 'back' | 'front';
export type CarryAxis = 'default' | 'flank-fore-aft' | 'across-front';

/**
 * Something a walker carries or wears, keyed by the wearer's own 3D anatomical side,
 * so each isometric view computes exact 2D viewer-left/right projection and occlusion depth.
 */
export interface Carried {
  item: string;
  side: CarrySide;
  /** How an elongated prop aligns with the wearer's 3D body axes (`'default'` when omitted). */
  carryAxis?: CarryAxis;
  /** Signature sub-details that must remain visible whenever this item is in view. */
  mustShowDetails?: readonly string[];
  /**
   * Warns the model not to duplicate or mirror a single-sided item onto the opposite hip/hand.
   * Defaults to `true` for `'left'` and `'right'` non-garment items.
   */
  forbidOppositeDuplication?: boolean;
  /** Optional closed-garment or silhouette constraint (e.g. sleeveless cape, plain emblem-free back cape). */
  silhouetteNote?: string;
  /** Marks a garment/silhouette rule rather than a held prop. */
  garment?: boolean;
}

export interface ProjectedSide {
  /** Horizontal side of the 2D picture (`Right = Front × Up`, where `+x` is viewer's RIGHT). */
  viewerSide: 'left' | 'right';
  /** True when this side faces toward the camera (`+z`); false when turned away (`-z`). */
  near: boolean;
  /** True when occluded behind the torso/cloak (`!near`, matching `heldBehind`). */
  behind: boolean;
}

/**
 * Unnormalized horizontal facing vectors `(fx, fz)` in isometric camera space,
 * where `+x` points to the viewer's RIGHT, `+y` points UP, and `+z` points TOWARD the camera.
 */
const WAY_FRONT: Record<IsoWay, { readonly fx: -1 | 1; readonly fz: -1 | 1 }> = {
  'front-left': { fx: -1, fz: 1 },
  'front-right': { fx: 1, fz: 1 },
  'back-left': { fx: -1, fz: -1 },
  'back-right': { fx: 1, fz: -1 },
};

/**
 * Projects a wearer's anatomical `'left'` or `'right'` side into 2D viewer coordinates
 * using the 3D rigid-body cross product `Right = Front × Up` (`Up = (0, 1, 0)`):
 * `Right = (-fz, 0, fx)` and `Left = (fz, 0, -fx)`.
 */
export function projectCarrySide(direction: IsoWay, side: 'left' | 'right'): ProjectedSide {
  const { fx, fz } = WAY_FRONT[direction];
  const sx = side === 'right' ? -fz : fz;
  const sz = side === 'right' ? fx : -fx;
  const behind = heldBehind(direction, side);
  return {
    viewerSide: sx > 0 ? 'right' : 'left',
    near: sz > 0 && !behind,
    behind,
  };
}

function describeCarriedItem(g: Carried, direction: IsoWay): string {
  const isBackView = direction.startsWith('back-');
  const details = g.mustShowDetails?.length ? `, clearly showing ${g.mustShowDetails.join(' and ')}` : '';

  if (g.garment) {
    return `garment silhouette: ${g.silhouetteNote ?? g.item}${details}`;
  }

  const note = g.silhouetteNote ? ` (${g.silhouetteNote})` : '';

  if (g.side === 'back') {
    const base = isBackView
      ? `the ${g.item} is fully seen on the back`
      : `the ${g.item} peeks out behind the body`;
    return `${base}${details}${note}`;
  }

  if (g.side === 'front') {
    if (g.carryAxis === 'across-front') {
      return isBackView
        ? `the ${g.item} is held against the front chest, BEHIND the turned torso and mostly occluded${note}`
        : `the ${g.item} is held across the front of the body, IN FRONT of the chest, fully visible${details}${note}`;
    }
    return isBackView
      ? `the ${g.item} is on the hidden front chest and MUST NOT be painted on the back or cape${note}`
      : `the ${g.item} is visible on the front chest/torso, IN FRONT of the body${details}${note}`;
  }

  const proj = projectCarrySide(direction, g.side);
  const viewerLabel = `viewer's ${proj.viewerSide.toUpperCase()}`;
  const oppositeSide = g.side === 'left' ? 'right' : 'left';
  const antiDup = (g.forbidOppositeDuplication ?? true)
    ? ` (single item on wearer's ${g.side} only — do NOT duplicate or mirror onto the ${oppositeSide} side)`
    : '';

  if (g.carryAxis === 'flank-fore-aft') {
    return proj.behind
      ? `the ${g.item} is carried fore-and-aft along the far ${g.side} flank on the ${viewerLabel} (wearer's ${g.side}), BEHIND the body and cloak, occluded by the torso and cloak${details}${note}${antiDup}`
      : `the ${g.item} is carried fore-and-aft along the near ${g.side} flank on the ${viewerLabel} (wearer's ${g.side}), IN FRONT of the body and cloak, fully visible${details}${note}${antiDup}`;
  }

  if (g.carryAxis === 'across-front') {
    if (isBackView) {
      return proj.behind
        ? `the ${g.item} is held against the front chest on the far side (${viewerLabel}, wearer's ${g.side}), BEHIND the turned torso${note}${antiDup}`
        : `the ${g.item} is held across the front chest with its ${g.side} end peeking out on the near side (${viewerLabel}, wearer's ${g.side})${details}${note}${antiDup}`;
    }
    return `the ${g.item} is held across the front of the body toward the ${viewerLabel} (wearer's ${g.side}), IN FRONT of the body, fully visible${details}${note}${antiDup}`;
  }

  return proj.behind
    ? `the ${g.item} is on the far side, BEHIND the body on the ${viewerLabel} (wearer's ${g.side}), partly hidden${details}${note}${antiDup}`
    : `the ${g.item} is on the near side, IN FRONT of the body on the ${viewerLabel} (wearer's ${g.side}), fully visible${details}${note}${antiDup}`;
}

/**
 * Where each carried item and garment constraint shows in a view, item by item,
 * with explicit 2D viewer-left/right projection, depth occlusion, and anti-duplication rules.
 */
export function gearPlacement(gear: readonly Carried[], direction: IsoWay): string {
  return gear.length ? `In this view: ${gear.map((g) => describeCarriedItem(g, direction)).join('; ')}.` : '';
}

/** Character-level silhouette and closed-garment invariants for NPC turnarounds. */
export const NPC_SILHOUETTE_NOTES: Readonly<Record<string, string>> = {
  'woods-old-knight': 'plain tattered forest-green back cape with no oak-leaf emblem on the back',
  'shore-sea-queen': 'tall symmetrical crown of crimson coral and black obsidian above swept bioluminescent cyan fin-ears',
  'frostpeak-ysolde': 'sleeveless A-line cape with smooth unbroken shoulders and no protruding arms or sleeves',
};

/** Structured 3D prop, carry-axis, and garment metadata for the 14 active NPC anchors. */
export const NPC_GEAR: Record<string, Carried[]> = {
  'sanctum-bell-keeper': [
    { item: 'patinated verdigris-bronze temple bell cradled in both paws', side: 'front', carryAxis: 'across-front' },
    { item: 'iron belfry key hanging from the rope belt', side: 'left', forbidOppositeDuplication: true },
  ],
  'sanctum-pilgrim': [
    { item: 'small amber votive lantern hanging from her left hip sash', side: 'left', forbidOppositeDuplication: true },
    { item: 'brass prayer beads held in folded feathered hands', side: 'front' },
  ],
  'woods-herbalist': [
    { item: 'gnarled root walking stick', side: 'right' },
    {
      item: 'overflowing wicker herb pack',
      side: 'back',
      mustShowDetails: ['foraged herbs and mushrooms brimming above the wicker rim'],
    },
    { item: 'warm amber lantern hanging from the left side of the wicker pack', side: 'left' },
  ],
  'woods-old-knight': [
    {
      item: 'mossy-steel visored helmet tucked under the left arm',
      side: 'left',
      mustShowDetails: ['sweeping dark forest-green feather plume arching from the helmet'],
    },
    { item: 'golden tarnished-brass oak-leaf crest on the breastplate', side: 'front' },
    {
      item: 'plain tattered forest-green back cape',
      side: 'back',
      silhouetteNote: NPC_SILHOUETTE_NOTES['woods-old-knight'],
    },
  ],
  'shore-trader': [
    {
      item: 'woven wicker creel basket of pearls and cyan sea-glass on her left arm',
      side: 'left',
      mustShowDetails: ['pearls and glowing cyan sea-glass inside the open creel'],
    },
    { item: 'thick otter rudder-tail', side: 'back' },
  ],
  'shore-sea-queen': [
    { item: 'draped strands of glowing cyan pearls across the front bodice', side: 'front' },
    {
      item: 'flowing midnight-nacre scale gown train',
      side: 'back',
      silhouetteNote: NPC_SILHOUETTE_NOTES['shore-sea-queen'],
    },
  ],
  'desert-sultana': [
    { item: 'obsidian-and-turquoise soul-stone collar with central oval turquoise gem', side: 'front' },
    { item: 'curved golden-ochre feline tail', side: 'back' },
  ],
  'hollow-mother-morel': [
    {
      item: 'woven wicker spore-basket in her right hand',
      side: 'right',
      mustShowDetails: ['glowing cyan and warm amber mushroom caps inside the basket'],
    },
    { item: 'wooden toggle clasp pinning the bruised-plum mycelium shawl at the front throat', side: 'front' },
  ],
  'frostpeak-kaen': [
    { item: 'heavy stone-headed mason mallet in the right hand', side: 'right' },
    { item: 'cold-silver stone chisel in the left hand', side: 'left' },
    { item: 'leather belt pouch of silver carving irons on the left hip', side: 'left' },
    { item: 'smoked walnut-leather mason apron', side: 'front' },
  ],
  'frostpeak-aurius': [
    {
      item: 'tall staff crowned with a tarnished-brass celestial astrolabe in the right hand',
      side: 'right',
      mustShowDetails: ['tarnished-brass celestial astrolabe rings enclosing a glowing aurora-cyan core'],
    },
    { item: 'gold star-chart embroidered stoles hanging down the front mantle', side: 'front' },
  ],
  'frostpeak-ysolde': [
    {
      item: 'tall carved cedar staff crowned with an aurora-cyan crystal plume in the right hand',
      side: 'right',
      mustShowDetails: ['glowing aurora-cyan crystal clasped in the carved staff crown'],
    },
    { item: 'strand of aurora-cyan glacier-glass prayer beads at the front collar', side: 'front' },
    {
      item: 'storm-slate felt mantle',
      side: 'back',
      garment: true,
      silhouetteNote: NPC_SILHOUETTE_NOTES['frostpeak-ysolde'],
    },
  ],
  'frostpeak-kip': [
    { item: 'glowing amber-and-cyan brass frost-lantern in the right hand', side: 'right' },
    {
      item: 'iron delve-pick slung diagonally across the back',
      side: 'back',
      mustShowDetails: ['curved iron pick head rising behind the left shoulder'],
    },
    { item: 'coiled hemp climbing rope slung diagonally across the front chest', side: 'front' },
  ],
  'frostpeak-sula': [
    { item: 'long carved bone weaving shuttle held diagonally across the front', side: 'front', carryAxis: 'across-front' },
    { item: 'three crimson, slate, and teal dyed yarn spools with silver quill-pins on the left hip', side: 'left' },
    { item: 'single olive-green dyed yarn spool on the right hip', side: 'right' },
  ],
  'frostpeak-vail': [
    {
      item: 'recurved horn longbow',
      side: 'left',
      carryAxis: 'flank-fore-aft',
    },
    { item: 'silver First Watch arm-ring bracer on the left forearm', side: 'left' },
    {
      item: 'leather quiver of roc-fletched arrows',
      side: 'back',
      mustShowDetails: ['dark roc-feathered arrow fletchings rising above the shoulder'],
    },
  ],
};

/** Returns structured carried-item and garment rules for a walker ID (empty when none are configured). */
export function walkerGear(id: string): Carried[] {
  return NPC_GEAR[id] ?? [];
}
