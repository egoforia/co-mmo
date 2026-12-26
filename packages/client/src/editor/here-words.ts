import { BUILDING_STYLES, SPOTS, Tile, buildingAt, floorName, landmarkAt, setPiece, tileAt, tileBuildingAt, type RegionMap, type TilePoint } from '@co-mmo/shared';

// The status strip's words: what stands under the pointer, and whether what
// a tool would make fits there.

/** Each kind of tile in a few words. */
export const TILE_NAMES: Partial<Record<Tile, string>> = {
  [Tile.Ground]: 'open ground', [Tile.Path]: 'a path', [Tile.Water]: 'water', [Tile.Tree]: 'a tree', [Tile.Rock]: 'a rock',
  [Tile.Wall]: 'a wall', [Tile.Floor]: 'a floor', [Tile.Door]: 'a doorway', [Tile.Bridge]: 'a bridge', [Tile.Blocked]: 'under a set piece',
};

/** What stands on a tile of a floor, in a few words. */
export function describe(map: RegionMap, at: TilePoint, level = 0): string {
  const [x, y] = at;
  const spot = !level && map.spots?.find((s) => s.x === x && s.y === y);
  if (spot) return SPOTS[spot.kind]?.name ?? 'A gathering spot';
  const piece = landmarkAt(map, at, level);
  if (piece) return setPiece(piece.asset)?.name ?? `A set piece (${piece.asset})`;
  const npc = !level && map.npcs.find((n) => Math.round(n.x) === x && Math.round(n.y) === y);
  if (npc) return npc.name;
  const building = buildingAt(map, at) ?? tileBuildingAt(map, x, y, level);
  const words = TILE_NAMES[tileAt(map, x, y, level)] ?? 'Something';
  const name = building && BUILDING_STYLES[building.style]?.name;
  return `${words[0]!.toUpperCase()}${words.slice(1)}${name ? ` of ${name}` : ''}`;
}

/** The status strip's words for the tile under the pointer: what stands there, where, and on which floor. */
export function hereWords(map: RegionMap, at: TilePoint, level = 0): string {
  return `${describe(map, at, level)} · ${at[0]}, ${at[1]}${level ? ` · ${floorName(level)}` : ''}`;
}

/** The status strip's words for the pointer: whether a making tool's thing fits there (aimAt), then what is there. */
export function aimWords(aim: { problem?: string } | undefined, map: RegionMap, at: TilePoint, level = 0): string {
  return `${aim ? (aim.problem ? `✗ ${aim.problem} · ` : '✓ It fits here · ') : ''}${hereWords(map, at, level)}`;
}
