import { SIZE_TILES, creatureSize, heldItem, npcSize, spotMiddle, type TileSpot, maxHp, monsterHeld, offHandItem, type BodyState, type Character, type CreatureDef, type CreatureMood, type CreatureState, type MonsterKit, type EntityState, type NpcState, type PlayerInfo, type RaceId, type StatusId } from '@co-mmo/shared';

// What players see of each thing in a region, as sent in snapshots and
// across a split region's cell borders. One builder per kind, so both
// places always send the same shape.

/** Positions and health shares are sent to a thousandth, which is plenty and keeps snapshots small. */
export function round(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/** The floor a thing is on, sent only off the ground so snapshots stay small. */
function floorOf(floor: number | undefined): { floor?: number } {
  return floor ? { floor } : {};
}

/** Running statuses, sent only when there are some. */
function statusesOf(statuses: StatusId[] | undefined): { statuses?: StatusId[] } {
  return statuses?.length ? { statuses } : {};
}

/** Another player as seen by those nearby, with their running statuses (statusIds). */
export function playerView(p: { info: PlayerInfo; x: number; y: number; floor?: number; character: Character; gathering?: { tool: string } }, statuses?: StatusId[]): EntityState {
  // While gathering, the tool shows in the hand.
  const held = p.gathering?.tool ?? heldItem(p.character);
  const offHeld = offHandItem(p.character);
  return {
    id: p.info.id, name: p.info.name, color: p.info.color, x: round(p.x), y: round(p.y), ...floorOf(p.floor), health: round(p.character.hp / maxHp(p.character)),
    ...(p.character.race ? { race: p.character.race } : {}),
    ...(held ? { held } : {}),
    ...(offHeld ? { offHeld } : {}),
    ...(p.character.hp <= 0 ? { fallen: true as const } : {}),
    ...statusesOf(statuses),
  };
}

/** A living creature, what it is up to when that shows (asleep, running away), and its running statuses. */
export function creatureView(c: { id: string; kind: string; def: CreatureDef; x: number; y: number; floor?: number; hp: number; kit?: MonsterKit; to?: TileSpot; width?: number; rank?: string }, mood?: CreatureMood, statuses?: StatusId[]): CreatureState {
  const tier = creatureSize(c.kind);
  const size = tier !== 'medium' ? { size: tier } : {};
  return { id: c.id, kind: c.kind, asset: c.def.art, name: c.def.name, x: round(c.x), y: round(c.y), ...floorOf(c.floor), health: round(c.hp / c.def.hp), ...size, ...(c.rank ? { champion: true as const } : {}), ...(mood ? { mood } : {}), ...statusesOf(statuses), ...(c.kit ? monsterHeld(c.kit.worn) : {}), ...stepOf(c, tier) };
}

/** The middle of the tile a creature is stepping onto, while it steps, so the browser can draw it on the server's present (CreatureState.to). */
function stepOf(c: { to?: TileSpot; width?: number }, tier: ReturnType<typeof creatureSize>): { to?: { x: number; y: number } } {
  if (!c.to) return {};
  const m = spotMiddle(c.to, c.width ?? SIZE_TILES[tier]);
  return { to: { x: round(m.x), y: round(m.y) } };
}

/** A defeated creature's body; `loot` says whether the viewer may search it here. */
export function bodyView(b: { id: string; kind: string; def: Pick<CreatureDef, 'name' | 'art'>; owner?: { id: string; race?: RaceId }; x: number; y: number; floor?: number }, loot: boolean): BodyState {
  const owner = b.owner ? { owner: b.owner.id, ...(b.owner.race ? { race: b.owner.race } : {}) } : {};
  return { id: b.id, kind: b.kind, asset: b.def.art, name: b.def.name, x: round(b.x), y: round(b.y), ...floorOf(b.floor), loot, ...owner };
}

/** A person of the region, with the size chosen for them when there is one. */
export function npcView(n: { id: string; name: string; asset: string; x: number; y: number; floor?: number; asleep?: boolean }): NpcState {
  const size = npcSize(n.id);
  return { id: n.id, name: n.name, asset: n.asset, x: round(n.x), y: round(n.y), ...floorOf(n.floor), ...(n.asleep ? { asleep: true } : {}), ...(size ? { size } : {}) };
}
