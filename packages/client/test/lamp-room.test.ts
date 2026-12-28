import { describe, expect, it } from 'vitest';
import { LAMP_ROOM, type Part, lampRoom, lightWithRoom } from '../src/lamp-room.ts';

/** A program manager as lightWithRoom uses it: one shader part, and programs that are ready or still compiling. */
function fakePrograms(compiling: Set<string>) {
  const suites = new Map<string, { name: string }>();
  let part: Part = { name: 'lamps0' } as Part;
  return {
    uniforms: { uLightCount: 0 },
    asked: [] as string[],
    getAddition: (name: string) => (part.name === name ? part : null),
    replaceAddition(name: string, next: Part) { if (part.name === name) part = next; },
    disable(off: boolean) { part.disable = off; },
    getCurrentProgramSuite(): object | null {
      this.asked.push(part.name);
      if (part.disable) return { name: 'unlit' };
      if (compiling.has(part.name)) return null;
      if (!suites.has(part.name)) suites.set(part.name, { name: part.name });
      return suites.get(part.name)!;
    },
  };
}

const parts = () => LAMP_ROOM.map((room) => ({ name: `lamps${room}` }) as Part);

describe('lighting with just enough room for the lamps in view', () => {
  it('takes the smallest program that holds them', () => {
    expect([0, 1, 4, 5, 16, 40].map((n) => LAMP_ROOM[lampRoom(n)])).toEqual([0, 4, 4, 16, 16, 16]);
  });

  it('compiles every program at the first use, then asks only for the one it needs', () => {
    const p = fakePrograms(new Set());
    const asked = p.asked;
    lightWithRoom(p as never, parts());
    expect(p.getCurrentProgramSuite()).toEqual({ name: 'lamps0' });
    expect(new Set(asked)).toEqual(new Set(['lamps0', 'lamps4', 'lamps16']));
    asked.length = 0;
    p.getCurrentProgramSuite();
    expect(asked).toEqual(['lamps0']);
    p.uniforms.uLightCount = 3;
    expect(p.getCurrentProgramSuite()).toEqual({ name: 'lamps4' });
  });

  it('lets a bigger program stand in while the right one compiles, never a smaller one', () => {
    const compiling = new Set(['lamps4']);
    const p = fakePrograms(compiling);
    lightWithRoom(p as never, parts());
    p.uniforms.uLightCount = 2;
    expect(p.getCurrentProgramSuite()).toEqual({ name: 'lamps16' });
    compiling.add('lamps16');
    expect(p.getCurrentProgramSuite()).toBe(null);
    compiling.clear();
    expect(p.getCurrentProgramSuite()).toEqual({ name: 'lamps4' });
  });

  it('leaves unlit pictures alone', () => {
    const p = fakePrograms(new Set());
    p.disable(true);
    lightWithRoom(p as never, parts());
    expect(p.getCurrentProgramSuite()).toEqual({ name: 'unlit' });
    expect(p.asked).toEqual(['lamps0']);
  });
});
