/** One flat colour for each kind of ground, for maps of a land drawn in plain colours. */
export interface LandColors {
  ground: string;
  path: string;
  water: string;
  tree: string;
  rock: string;
  wall: string;
  floor: string;
}

const SANCTUM: LandColors = { ground: '#6b6650', path: '#b8aa86', water: '#3b7a9e', tree: '#3c6e3f', rock: '#8a877c', wall: '#d6ccb2', floor: '#9c8665' };

const BIOME_COLORS: Record<string, LandColors> = {
  sanctum: SANCTUM,
  'whispering-woods': { ground: '#2f4d2e', path: '#7a6345', water: '#2c5e6e', tree: '#1e3820', rock: '#5b665f', wall: '#5c4632', floor: '#7d6040' },
  'sunlit-shore': { ground: '#c2a86f', path: '#dfd0a8', water: '#2e6f7a', tree: '#4e8248', rock: '#7d7a72', wall: '#c7b89b', floor: '#a68b60' },
  'mirage-desert': { ground: '#b88748', path: '#d9b577', water: '#2d7a78', tree: '#5e783c', rock: '#8f6439', wall: '#d4a36a', floor: '#a87b48' },
  frostpeak: { ground: '#7c99b0', path: '#a8bfd1', water: '#3d6685', tree: '#3b5c63', rock: '#5c6d7e', wall: '#b8cce0', floor: '#786858' },
  'mushroom-hollow': { ground: '#4a3a66', path: '#735d96', water: '#354d73', tree: '#7a4988', rock: '#5c5270', wall: '#6e578c', floor: '#614c78' },
};

/** A biome's colours; one without its own borrows the Sanctum's. */
export function landColors(biome: string): LandColors {
  return BIOME_COLORS[biome] ?? SANCTUM;
}

/** What stands in the way on a tile: a set piece or furniture. */
export const BLOCKED_COLOR = '#3d2847';

/** Who and what a map marks with dots, in God's View and on the mini map. */
export const DOT_COLORS = { player: '#feae34', npc: '#6fc3df', creature: '#f6757a', spot: '#a7f070' } as const;
