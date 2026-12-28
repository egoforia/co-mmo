// Which picture gets its normal map next, and when finished maps are handed
// to the graphics card. Every picture the game holds gets a map (normal-maps.ts),
// over a thousand of them; worked out in the order they were loaded, the
// pictures in view waited behind other lands' scenery, and each finished map
// went to the card the moment it came back, several in one frame. On the
// Owner's laptop the slowest frames ran at 4 to 6 fps for the 80 seconds this
// took. Now pictures being drawn go first, and one map is started and one
// handed over per frame.

/** A display list's object, as far as finding the pictures it draws needs. */
export interface Drawn {
  visible?: boolean;
  texture?: { key?: string };
  /** A container's children. */
  list?: readonly Drawn[];
  /** A tile layer's tile strips. */
  tileset?: readonly { image?: { key?: string } | null }[];
}

/** The keys of the pictures the visible objects in `list` draw, containers opened up. */
export function drawnKeys(list: readonly Drawn[], into = new Set<string>()): Set<string> {
  for (const o of list) {
    if (o.visible === false) continue;
    const key = o.texture?.key;
    if (key) into.add(key);
    for (const t of o.tileset ?? []) if (t.image?.key) into.add(t.image.key);
    if (o.list) drawnKeys(o.list, into);
  }
  return into;
}

/** The next picture to work out: the first waiting one being drawn, else the first waiting. */
export function nextKey(queue: Iterable<string>, drawn: ReadonlySet<string>): string | undefined {
  let first: string | undefined;
  for (const key of queue) {
    if (drawn.has(key)) return key;
    first ??= key;
  }
  return first;
}

/** Frames between looks at what is drawn: walking the display list costs more than a frame should pay each time. */
export const DRAWN_EVERY = 30;
