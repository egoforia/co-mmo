// Picks the lighting program with just enough room for the lamps in view.
// On the Owner's laptop the program for 16 lamps cost the graphics card 3 ms
// a frame more than one for none, with no lamp in view at all.

import type Phaser from 'phaser';

/**
 * How many lamps each of our lighting programs can hold, fewest first. A
 * program that can hold 16 costs the graphics card more on every pixel even
 * with no lamp in view, and most of the wild has none.
 */
export const LAMP_ROOM = [0, 4, 16] as const;

/** Which program to light with: the place in `LAMP_ROOM` of the smallest that holds `lamps`. */
export function lampRoom(lamps: number): number {
  const at = LAMP_ROOM.findIndex((room) => lamps <= room);
  return at < 0 ? LAMP_ROOM.length - 1 : at;
}

/** A piece of shader in Phaser's form. */
export type Part = Phaser.Types.Renderer.WebGL.ShaderAdditionConfig;
type Suite = ReturnType<Phaser.Renderer.WebGL.ProgramManager['getCurrentProgramSuite']>;

/**
 * Lights each frame with the smallest program that holds its lamps. All of
 * them are compiled as soon as one is used, while the land still loads, and
 * a bigger one stands in for one that is not ready, so walking up to a lamp
 * never makes the game wait or a picture blink. `parts` light with each
 * room of `LAMP_ROOM`; the first is in place already.
 */
export function lightWithRoom(programs: Phaser.Renderer.WebGL.ProgramManager, parts: Part[]): void {
  const current = programs.getCurrentProgramSuite.bind(programs);
  const ready = new WeakSet<object>();
  let used = 0;
  const suiteFor = (room: number): Suite => {
    if (room !== used) {
      const old = programs.getAddition(parts[used]!.name);
      programs.replaceAddition(parts[used]!.name, Object.assign(parts[room]!, { disable: !!old?.disable }));
      used = room;
    }
    return current();
  };
  programs.getCurrentProgramSuite = () => {
    if (programs.getAddition(parts[used]!.name)?.disable) return current();
    const wanted = lampRoom((programs.uniforms as { uLightCount?: number }).uLightCount ?? 0);
    const known = suiteFor(wanted);
    if (known && ready.has(known)) return known;
    const all = parts.map((_, room) => suiteFor(room));
    if (known && all.every(Boolean)) ready.add(known);
    return all.slice(wanted).find(Boolean) ?? all[wanted]!;
  };
}
