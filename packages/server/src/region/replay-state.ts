// A region's people, creatures, bodies and townsfolk as a replay trace starts with them (debug/region-recorder.ts, tools/replay.ts).
import { linkLeaders } from './champions.ts';
import { CREATURES, SIZE_TILES, creatureSize, type CreatureStateSnapshot, type PlayerStateSnapshot, type ReplayHeader } from '@co-mmo/shared';
import type { Townsperson } from '../townsfolk.ts';
import type { Body, PlayerState, RegionState } from './state.ts';
/** Captures an initial state snapshot of the region for replay traces. */
export function captureState(s: RegionState): ReplayHeader['initialState'] {
  const players: PlayerStateSnapshot[] = [];
  for (const p of s.players.values()) {
    players.push({
      info: { ...p.info },
      character: JSON.parse(JSON.stringify(p.character)),
      x: p.x,
      y: p.y,
      floor: p.floor,
      inputs: p.inputs.map((i) => ({ ...i })),
      ack: p.ack,
      lastAttack: p.lastAttack,
      lastHurt: p.lastHurt,
      readyAt: Object.fromEntries(p.readyAt.entries()),
      statuses: JSON.parse(JSON.stringify(p.statuses)),
      stunImmuneUntil: p.stunImmuneUntil,
      facing: p.facing ? { ...p.facing } : undefined,
      stance: p.stance ? { ...p.stance } : undefined,
      gauge: p.gauge ? JSON.parse(JSON.stringify(p.gauge)) : undefined,
      fallenUntil: p.fallenUntil,
      phase: p.phase,
    });
  }

  const creatures: CreatureStateSnapshot[] = s.creatures.map((c) => ({
    id: c.id,
    kind: c.kind,
    def: c.def,
    hp: c.hp,
    x: c.x,
    y: c.y,
    floor: c.floor,
    home: { ...c.home },
    target: c.target ? { ...c.target } : null,
    rest: c.rest,
    aggro: c.aggro,
    threat: { ...c.threat },
    returning: c.returning,
    lastAttack: c.lastAttack,
    respawnAt: c.respawnAt,
    fleeing: c.fleeing,
    fleeUntil: c.fleeUntil,
    asleep: c.asleep,
    route: c.route ? c.route.map((s) => ({ ...s })) : undefined,
    leg: c.leg,
    statuses: JSON.parse(JSON.stringify(c.statuses)),
    stunImmuneUntil: c.stunImmuneUntil,
    pace: c.pace,
    chased: c.chased,
    lostFrom: c.lostFrom ? { ...c.lostFrom } : undefined,
    calmUntil: c.calmUntil,
    kit: JSON.parse(JSON.stringify(c.kit)),
    skillReady: c.skillReady ? [...c.skillReady] : undefined,
    spawns: c.spawns,
    camp: c.camp,
    resting: c.resting,
    rank: c.rank,
  }));

  const bodies: Body[] = s.bodies.map((b) => ({
    id: b.id,
    kind: b.kind,
    def: b.def,
    ...(b.owner ? { owner: { ...b.owner } } : {}),
    x: b.x,
    y: b.y,
    floor: b.floor,
    until: b.until,
    finders: [...b.finders],
    loot: JSON.parse(JSON.stringify(b.loot)),
  }));

  const townsfolk: Townsperson[] = s.townsfolk.map((n) => ({
    id: n.id,
    name: n.name,
    asset: n.asset,
    x: n.x,
    y: n.y,
    floor: n.floor,
    home: { ...n.home },
    spots: JSON.parse(JSON.stringify(n.spots)),
    part: n.part,
    path: n.path.map((s) => ({ ...s })),
    asleep: n.asleep,
    target: n.target ? { ...n.target } : null,
    rest: n.rest,
  }));

  return { players, creatures, bodies, townsfolk };
}

/** Restores the region's simulation state from a replay snapshot. */
export function restoreState(s: RegionState, initialState: ReplayHeader['initialState'], startTick = 0): void {
  s.tickCount = startTick;
  s.players.clear();
  for (const ps of initialState.players) {
    const readyAt = new Map<string, number>(Object.entries(ps.readyAt ?? {}));
    const conn = {
      send: () => {},
      close: () => {},
    };
    const player: PlayerState = {
      info: { ...ps.info },
      conn,
      character: JSON.parse(JSON.stringify(ps.character)),
      x: ps.x,
      y: ps.y,
      floor: ps.floor ?? 0,
      inputs: ps.inputs ? ps.inputs.map((i) => ({ ...i })) : [],
      ack: ps.ack ?? 0,
      chatTimes: [],
      lastAttack: ps.lastAttack ?? 0,
      lastHurt: ps.lastHurt ?? 0,
      readyAt,
      dirty: false,
      crowd: 0,
      phase: ps.phase ?? 0,
      statuses: ps.statuses ? JSON.parse(JSON.stringify(ps.statuses)) : [],
      stunImmuneUntil: ps.stunImmuneUntil,
      facing: ps.facing ? { ...ps.facing } : undefined,
      stance: ps.stance ? { ...ps.stance } : undefined,
      gauge: ps.gauge ? JSON.parse(JSON.stringify(ps.gauge)) : undefined,
      fallenUntil: ps.fallenUntil,
    };
    s.players.set(player.info.id, player);
  }

  s.creatures = initialState.creatures.map((cs) => {
    const def = cs.def ?? CREATURES[cs.kind];
    return {
      id: cs.id,
      kind: cs.kind,
      def,
      hp: cs.hp,
      x: cs.x,
      y: cs.y,
      floor: cs.floor ?? 0,
      width: SIZE_TILES[creatureSize(cs.kind)],
      home: { ...cs.home },
      target: cs.target ? { ...cs.target } : null,
      rest: cs.rest ?? 0,
      aggro: cs.aggro,
      threat: { ...cs.threat },
      returning: cs.returning ?? false,
      lastAttack: cs.lastAttack ?? 0,
      respawnAt: cs.respawnAt,
      fleeing: cs.fleeing,
      fleeUntil: cs.fleeUntil ?? 0,
      asleep: cs.asleep ?? false,
      route: cs.route ? cs.route.map((s) => ({ ...s })) : undefined,
      leg: cs.leg ?? 0,
      statuses: cs.statuses ? JSON.parse(JSON.stringify(cs.statuses)) : [],
      stunImmuneUntil: cs.stunImmuneUntil,
      pace: cs.pace,
      chased: cs.chased,
      lostFrom: cs.lostFrom ? { ...cs.lostFrom, floor: cs.lostFrom.floor ?? 0 } : undefined,
      calmUntil: cs.calmUntil,
      kit: cs.kit ? JSON.parse(JSON.stringify(cs.kit)) : { worn: {}, carried: [] },
      skillReady: cs.skillReady ? [...cs.skillReady] : undefined,
      spawns: cs.spawns,
      camp: cs.camp,
      resting: cs.resting,
      rank: cs.rank,
    };
  });
  linkLeaders(s.creatures);

  s.bodies = initialState.bodies.map((bs) => ({
    id: bs.id,
    kind: bs.kind,
    def: bs.def ?? CREATURES[bs.kind]!,
    ...(bs.owner ? { owner: { ...bs.owner } } : {}),
    x: bs.x,
    y: bs.y,
    floor: bs.floor ?? 0,
    until: bs.until,
    finders: [...bs.finders],
    loot: JSON.parse(JSON.stringify(bs.loot)),
  }));

  s.townsfolk = initialState.townsfolk.map((ts) => ({
    id: ts.id,
    name: ts.name,
    asset: ts.asset,
    x: ts.x,
    y: ts.y,
    floor: ts.floor ?? 0,
    home: { ...ts.home },
    spots: JSON.parse(JSON.stringify(ts.spots)),
    part: ts.part,
    path: ts.path ? ts.path.map((s) => ({ ...s })) : [],
    asleep: ts.asleep ?? false,
    target: ts.target ? { ...ts.target } : null,
    rest: ts.rest ?? 0,
  }));
}
