import { describe, expect, it } from 'vitest';
import {
  Predictor,
  Tile,
  addRamp,
  addStorey,
  climbWords,
  clearLine,
  collides,
  floorChecks,
  onSlope,
  rampProblem,
  rampTiles,
  stairsEntry,
  stairsLabel,
  stairwayAt,
  tileAt,
  walkOn,
  wayTaken,
  wallOn,
  type Placed,
  type RegionMap,
} from '../src/index.ts';

// Ramps: a kind of stairs standing on the lower floor only, walked tile by
// tile from the foot to the head (over empty space above), where whoever
// climbs or goes down changes floor without a jump.

/** An open land with a terrace on floor 1 over (10, 4)-(19, 9), and a ramp rising north to its south edge from (14, 11). */
function terraced(): RegionMap {
  const map: RegionMap = {
    def: { id: 'test', name: 'Test', biome: 'sanctum', seed: 1, exits: {}, at: { x: 0, y: 0 } },
    width: 32, height: 32, seed: 1, tiles: new Uint8Array(32 * 32), spawn: { x: 16, y: 28 }, entries: {},
    landmarks: [], buildings: [], storeys: [], stairways: [], npcs: [], creatures: [], spots: [],
  };
  addStorey(map, { x: 10, y: 4, width: 10, height: 6 }, 1, 'sanctum-inn', undefined, true);
  addRamp(map, { x: 14, y: 10, length: 2, from: 0, climbs: 'north', look: 'stone' });
  return map;
}

describe('ramps', () => {
  it('stand on the lower floor: an open foot, a solid body, and a head over empty space above', () => {
    const map = terraced();
    const ramp = map.stairways[0]!;
    expect(ramp).toMatchObject({ kind: 'ramp', lower: 0, upper: 1, ramp: { foot: { x: 14, y: 11 }, head: { x: 14, y: 10 } }, top: { x: 14.5, y: 9.5 }, bottom: { x: 14.5, y: 12.5 } });
    expect(tileAt(map, 14, 11, 0)).toBe(Tile.Ground);
    expect(tileAt(map, 14, 10, 0)).toBe(Tile.Blocked);
    // No floor under the head on floor 1, yet the step onto it from the terrace is open.
    expect(tileAt(map, 14, 10, 1)).toBe(Tile.Blocked);
    expect(wallOn(map, 14, 9, 'south', 1)).toBeUndefined();
    expect(wallOn(map, 13, 9, 'south', 1)).toBeDefined();
    // Its label and its way on are at its ends.
    expect(stairwayAt(map, 14.5, 11.5, 0)).toBe(ramp);
    expect(stairwayAt(map, 14.5, 10.5, 0)).toBeUndefined();
    expect(stairwayAt(map, 14.5, 10.5, 1)).toBe(ramp);
    expect(stairsEntry(ramp, 0)).toEqual({ x: 14.5, y: 11.5 });
    expect(stairsEntry(ramp, 1)).toEqual({ x: 14.5, y: 10.5 });
    expect(floorChecks(map)).toEqual([]);
    expect(stairsLabel(ramp, 0)).toBe('Ramp up to floor 1');
    expect(climbWords(ramp, 0)).toBe('You walk up the ramp to floor 1.');
    expect(ramp.art?.up).toBe('ramp-stone-2-away');
  });

  /** Every spot of a walk of `ticks`, holding one way. */
  function trail(map: RegionMap, from: Placed, dx: number, dy: number, ticks: number): Placed[] {
    const out = [from];
    for (let i = 0; i < ticks; i++) out.push(walkOn(map, out.at(-1)!, dx, dy));
    return out;
  }

  it('are walked up and down at full pace, changing floor on the head and never jumping', () => {
    const map = terraced();
    for (const [from, dy, floor, end] of [[{ x: 14.5, y: 14.5, floor: 0 }, -1, 1, 6.5], [{ x: 14.5, y: 6.5, floor: 1 }, 1, 0, 14.5]] as const) {
      const went = trail(map, from, 0, dy, 40);
      expect(went.at(-1)).toMatchObject({ x: 14.5, y: expect.closeTo(end, 6), floor });
      went.slice(1).forEach((p, i) => expect(Math.abs(p.y - went[i]!.y), `tick ${i}`).toBeCloseTo(0.2, 6));
      const turned = went.find((p) => p.floor === floor)!;
      expect(Math.abs(turned.y - 10.5)).toBeLessThan(1);
      expect(wayTaken(map, from.floor, turned)?.kind).toBe('ramp');
    }
  });

  it('let you turn round anywhere on the slope', () => {
    const map = terraced();
    // Up to the head and a step on, then straight back down.
    const up = trail(map, { x: 14.5, y: 12.5, floor: 0 }, 0, -1, 10).at(-1)!;
    expect(up).toMatchObject({ y: expect.closeTo(10.5, 6), floor: 0 });
    expect(trail(map, up, 0, 1, 10).at(-1)).toMatchObject({ y: expect.closeTo(12.5, 6), floor: 0 });
    const over = trail(map, up, 0, -1, 1).at(-1)!;
    expect(over.floor).toBe(1);
    const back = trail(map, over, 0, 1, 40).at(-1)!;
    expect(back.floor).toBe(0);
    expect(back.y).toBeGreaterThan(12.5);
  });

  it('are left only at their ends, not over their sides', () => {
    const map = terraced();
    for (const [y, floor] of [[11.5, 0], [10.5, 0], [10.5, 1]] as const) {
      for (const dx of [-1, 1]) expect(trail(map, { x: 14.5, y, floor }, dx, 0, 10).at(-1), `${y} ${floor} ${dx}`).toMatchObject({ x: 14.5, y, floor });
    }
    // Nor onto the foot from beside it.
    expect(trail(map, { x: 13.5, y: 11.5, floor: 0 }, 1, 0, 10).at(-1)!.x).toBe(13.5);
    // A diagonal pressed on the slope walks along it.
    expect(trail(map, { x: 14.5, y: 11.5, floor: 0 }, 1, -1, 10).at(-1)!.y).toBeLessThan(10.5);
  });

  it('say how far up the slope someone is, the same on both floors at the head', () => {
    const map = terraced();
    expect(onSlope(map, 14.5, 12, 0)).toBeUndefined();
    expect(onSlope(map, 14.5, 11.5, 0)?.up).toBeCloseTo(0.25);
    expect(onSlope(map, 14.5, 10.5, 0)?.up).toBeCloseTo(0.75);
    expect(onSlope(map, 14.5, 10.5, 1)?.up).toBeCloseTo(0.75);
    expect(onSlope(map, 14.5, 11.5, 1)).toBeUndefined();
  });

  it('let whoever stands on one shoot and be shot along it, but stop shots across it', () => {
    const map = terraced();
    expect(clearLine(map, { tx: 14, ty: 14 }, { tx: 14, ty: 10 }, 0)).toBe(true);
    expect(clearLine(map, { tx: 12, ty: 10 }, { tx: 16, ty: 10 }, 0)).toBe(false);
  });

  it('cannot be walked into from the side or under', () => {
    const map = terraced();
    let at: Placed = { x: 12.5, y: 10.5, floor: 0 };
    for (let i = 0; i < 40; i++) at = walkOn(map, at, 1, 0);
    expect(at.x).toBeLessThan(14);
    expect(collides(map, 14.5, 10.5, 0)).toBe(true);
    // On the terrace, beside the head there is still nothing to stand on.
    let off: Placed = { x: 13.5, y: 8.5, floor: 1 };
    for (let i = 0; i < 40; i++) off = walkOn(map, off, 0, 1);
    expect(off).toMatchObject({ floor: 1, y: 9.5 });
  });

  it('are taken by the browser on the same step as the server', () => {
    const map = terraced();
    const p = new Predictor(map, { x: 14.5, y: 13.5 });
    let steps = 0;
    for (; steps < 60 && p.position.floor === 0; steps++) p.apply(0, -1);
    expect(p.position).toMatchObject({ x: 14.5, floor: 1 });
    // The server's own walk changes floor on the same tick.
    let at: Placed = { x: 14.5, y: 13.5, floor: 0 };
    let server = 0;
    for (; server < 60 && at.floor === 0; server++) at = walkOn(map, at, 0, -1);
    expect(server).toBe(steps);
  });

  it('are refused in plain words when they do not fit', () => {
    const map = terraced();
    expect(rampProblem(map, { x: 4, y: 4, length: 4, from: 0, climbs: 'north' })).toMatch(/1 to 3/);
    expect(rampProblem(map, { x: 4, y: 4, length: 1, from: 0, climbs: 'south' })).toMatch(/rises north or west/);
    // Rising east into open air: nothing to step off onto at the top.
    expect(rampProblem(map, { x: 22, y: 20, length: 2, from: 0, climbs: 'east' })).toMatch(/top/);
    // Over the ramp already there.
    expect(rampProblem(map, { x: 13, y: 11, length: 2, from: 0, climbs: 'east' })).toMatch(/other stairs|open floor/);
    expect(rampTiles({ x: 3, y: 3, length: 3, climbs: 'west' })).toEqual([{ x: 5, y: 3 }, { x: 4, y: 3 }, { x: 3, y: 3 }]);
  });
});

describe('a ramp one tile long', () => {
  /** The same terrace, with a ramp of a single tile at (14, 10) up to its south edge. */
  function short(): RegionMap {
    const map = terraced();
    map.stairways = [];
    map.tiles.fill(Tile.Ground);
    addRamp(map, { x: 14, y: 10, length: 1, from: 0, climbs: 'north', look: 'stone' });
    return map;
  }

  /** Walks one way until `done`, or for four seconds. */
  function walk(map: RegionMap, from: Placed, dx: number, dy: number, done: (p: Placed) => boolean = () => false): Placed[] {
    const out = [from];
    while (out.length < 80 && !done(out.at(-1)!)) out.push(walkOn(map, out.at(-1)!, dx, dy));
    return out;
  }
  const onIt = (p: Placed) => Math.abs(p.x - 14.5) < 1e-6 && Math.abs(p.y - 10.5) < 1e-6;

  it.each([['the front', 14.5, 12.5, 0, -1], ['the west', 12.5, 10.5, 1, 0], ['the east', 16.5, 10.5, -1, 0], ['a front corner', 12.5, 12.5, 1, -1]] as const)('is stepped onto from %s, and on up to the floor above', (_, x, y, dx, dy) => {
    const map = short();
    const on = walk(map, { x, y, floor: 0 }, dx, dy, (p) => Math.floor(p.x) === 14 && Math.floor(p.y) === 10).at(-1)!;
    expect(on.floor).toBe(0);
    expect(onSlope(map, on.x, on.y, 0)).toBeDefined();
    expect(walk(map, on, 0, -1, (p) => p.y < 8).at(-1)).toMatchObject({ floor: 1 });
  });

  it('is stepped off any way from above: down its front, or over either side', () => {
    const map = short();
    const on = walk(map, { x: 14.5, y: 8.5, floor: 1 }, 0, 1, onIt).at(-1)!;
    for (const [dx, dy] of [[0, 1], [-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
      const off = walk(map, on, dx, dy).at(-1)!;
      expect(off, `${dx},${dy}`).toMatchObject({ floor: 0 });
      expect(Math.hypot(off.x - 14.5, off.y - 10.5)).toBeGreaterThan(3);
    }
  });

  it('is walked across from side to side without leaving the ground, and never through its tall back', () => {
    const map = short();
    expect(walk(map, { x: 12.5, y: 10.5, floor: 0 }, 1, 0).at(-1)).toMatchObject({ floor: 0, y: 10.5 });
    expect(walk(map, { x: 12.5, y: 10.5, floor: 0 }, 1, 0).at(-1)!.x).toBeGreaterThan(17);
    expect(walk(map, { x: 14.5, y: 7.5, floor: 0 }, 0, 1).at(-1)).toMatchObject({ y: 9.5, floor: 0 });
  });

  it('rises evenly from every side', () => {
    const map = short();
    for (const [x, y, dx, dy, floor] of [[14.5, 12.5, 0, -1, 0], [12.5, 10.5, 1, 0, 0], [16.5, 10.5, -1, 0, 0], [12.5, 12.5, 1, -1, 0], [14.5, 8.5, 0, 1, 1]] as const) {
      let up: number = floor;
      for (const p of walk(map, { x, y, floor }, dx, dy)) {
        const now = onSlope(map, p.x, p.y, p.floor)?.up ?? p.floor;
        expect(Math.abs(now - up), `${dx},${dy} at ${p.x},${p.y}`).toBeLessThan(0.25);
        up = now;
      }
    }
  });
});
