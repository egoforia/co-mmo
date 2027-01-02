// Takes scenery nobody can see out of the scene's display list, and puts it
// back as it comes near or is shown. Phaser walks the whole display list
// every frame, sorting it by depth whenever anything moves and asking each
// object whether to draw it: on the laptop some 14,900 objects were kept for
// about 300 on screen, most of them hidden storeys and far-off houses.
// Set-aside scenery keeps living (shown, hidden, tinted and faded as
// before); only the frame's walk skips it. Nothing here looks at every
// set-aside object each frame either: showing one tells its Parking, and the
// far ones are looked at a slice a frame. Equal depths keep the order they
// were first drawn in, wherever an object is put back in the list.

import type Phaser from 'phaser';

/** How far beyond the camera's view, as a share of its size, visible scenery is kept in the scene. */
export const PARK_MARGIN = 0.5;

const scenery = new WeakSet<object>();

/** Marks objects as the land's scenery (ground, rocks, trees, buildings, furniture), which may be set aside. */
export function markScenery(objects: Iterable<Phaser.GameObjects.GameObject>): void {
  for (const o of objects) scenery.add(o);
}

/** True for scenery that may be set aside: not characters, marks or anything inside a container. */
export function isScenery(o: Phaser.GameObjects.GameObject): boolean {
  return scenery.has(o) && !(o as { parentContainer?: unknown }).parentContainer;
}

type Listed = Phaser.GameObjects.GameObject & { _depth: number; visible: boolean };
/** Phaser's own link from an object to the list it is in (null when it is in none). */
const setList = (o: object, list: Phaser.GameObjects.DisplayList | null) => ((o as { displayList: unknown }).displayList = list);

// What we know of an object is kept beside it, not on it: a property of our own on some
// objects and not others made every loop over pictures read them more slowly.
/** The Parking that holds an object while it is set aside hidden. */
const heldBy = new WeakMap<object, Parking>();

const watched = new WeakSet<object>();

/**
 * Makes showing an object of this kind tell the Parking that holds it. The
 * kind's own `visible` is wrapped, once, so any code may show scenery in any
 * way and none of it is polled.
 */
function watchShown(o: object): void {
  let kind: object | null = o;
  while (kind && !Object.hasOwn(kind, 'visible')) kind = Object.getPrototypeOf(kind) as object | null;
  if (!kind || watched.has(kind)) return;
  watched.add(kind);
  const own = Object.getOwnPropertyDescriptor(kind, 'visible')!;
  Object.defineProperty(kind, 'visible', {
    ...own,
    set(this: Listed, value: boolean) {
      own.set!.call(this, value);
      if (value) heldBy.get(this)?.shown(this);
    },
  });
}

/** Moves a nearly sorted list may take, per object, before sorting it whole is cheaper. */
const MOVES_EACH = 4;

/**
 * Sorts a list by depth, equal depths by rank. Between two frames only the
 * few things that walk change places, so each is moved to where it belongs;
 * a list much out of order (a new land) is sorted whole.
 */
export function sortNearly<T>(list: T[], before: (a: T, b: T) => number): void {
  let moves = list.length * MOVES_EACH;
  for (let i = 1; i < list.length; i++) {
    const o = list[i]!;
    let j = i;
    while (j > 0 && before(list[j - 1]!, o) > 0) {
      list[j] = list[j - 1]!;
      j--;
    }
    if (j === i) continue;
    list[j] = o;
    moves -= i - j;
    if (moves < 0) {
      list.sort(before);
      return;
    }
  }
}

/** Frames between looks for hidden scenery that was destroyed. */
const SWEEP_FRAMES = 300;

/** The scene's set-aside scenery, and the depth order that keeps equal depths as first drawn. */
export class Parking {
  /** Hidden scenery: it says itself when it is shown. */
  private readonly hidden = new Set<Listed>();
  /** Hidden scenery that was shown since the last review. */
  private readonly woken = new Set<Listed>();
  /** Visible scenery far off, in as many slices as the culling has. */
  private readonly far: Set<Listed>[];
  private readonly leaving = new Set<object>();
  /** Each object's place in first-drawn order, which settles equal depths. */
  private readonly order = new WeakMap<object, number>();
  private next = 0;
  private turn = 0;
  private frame = 0;

  constructor(private readonly list: Phaser.GameObjects.DisplayList, slices: number) {
    this.far = Array.from({ length: slices }, () => new Set<Listed>());
    // Ties in depth by first-drawn order, as the list kept them before anything was set aside.
    for (const o of list.list) this.rank(o as Listed);
    const added = list.addCallback;
    list.addCallback = (o: Phaser.GameObjects.GameObject) => {
      this.rank(o as Listed);
      added.call(list, o);
    };
    const before = (a: Listed, b: Listed) => a._depth - b._depth || this.rank(a) - this.rank(b);
    list.sortByDepth = before as typeof list.sortByDepth;
    list.depthSort = () => {
      if (!list.sortChildrenFlag) return;
      sortNearly(list.list as Listed[], before);
      list.sortChildrenFlag = false;
    };
  }

  /** How many objects are set aside now. */
  get count(): number {
    return this.far.reduce((n, slice) => n + slice.size, this.hidden.size + this.woken.size);
  }

  private rank(o: Listed): number {
    let n = this.order.get(o);
    if (n === undefined) this.order.set(o, (n = this.next++));
    return n;
  }

  /** Sets an object aside (taken out of the list at `settle`): hidden, or visible but far. */
  park(o: Phaser.GameObjects.GameObject, far: boolean): void {
    const l = o as Listed;
    if (far) this.keepFar(l);
    else this.keepHidden(l);
    this.leaving.add(l);
  }

  private keepFar(o: Listed): void {
    this.far[this.turn++ % this.far.length]!.add(o);
  }

  private keepHidden(o: Listed): void {
    watchShown(o);
    heldBy.set(o, this);
    this.hidden.add(o);
  }

  /** Called when an object held here hidden is shown: the next review places it. */
  shown(o: Phaser.GameObjects.GameObject): void {
    const l = o as Listed;
    heldBy.delete(l);
    if (this.hidden.delete(l)) this.woken.add(l);
  }

  /**
   * Each frame: places what was shown since the last, and looks at one slice
   * of the far scenery (or `all` of it), putting back what `near` says is
   * close and dropping what was destroyed.
   */
  review(near: (o: Phaser.GameObjects.GameObject) => boolean, slice: number | 'all'): void {
    const back: Listed[] = [];
    for (const o of this.woken) {
      if (!o.scene) continue;
      if (!o.visible) this.keepHidden(o);
      else if (near(o)) back.push(o);
      else this.keepFar(o);
    }
    this.woken.clear();
    for (const far of slice === 'all' ? this.far : [this.far[slice]!]) {
      for (const o of far) {
        if (o.scene && o.visible && !near(o)) continue;
        far.delete(o);
        if (!o.scene) continue;
        if (o.visible) back.push(o);
        else this.keepHidden(o);
      }
    }
    if (++this.frame % SWEEP_FRAMES === 0) for (const o of this.hidden) if (!o.scene) this.hidden.delete(o);
    this.unpark(back);
  }

  /** Takes what was set aside this frame out of the list, in one pass; gives how many left. */
  settle(): number {
    if (!this.leaving.size) return 0;
    const items = this.list.list;
    let w = 0;
    for (let r = 0; r < items.length; r++) {
      const o = items[r]!;
      if (this.leaving.has(o)) setList(o, null);
      else items[w++] = o;
    }
    const left = items.length - w;
    items.length = w;
    this.leaving.clear();
    return left;
  }

  private unpark(back: Listed[]): void {
    if (!back.length) return;
    for (const o of back) {
      setList(o, this.list);
      this.list.list.push(o);
    }
    // Sorted now, not on the next frame: Phaser sorts the list before PRE_RENDER, where the culling
    // puts things back, so this frame would draw them last, on top of everything (a house's
    // cutaway flashed over its outside for a frame as we walked up to it).
    this.list.queueDepthSort();
    this.list.depthSort();
  }
}
