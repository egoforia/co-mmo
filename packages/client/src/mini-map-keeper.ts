import type { RegionMap } from '@co-mmo/shared';

// Keeps the mini map's pictures of each floor, and puts them together a
// little at a time between frames: a whole land in one go stopped the game.

/** The land a floor's picture is of, and how much art had arrived. */
export interface PlanOf {
  map: RegionMap;
  /** Goes up when another picture is painted or loaded. */
  artLoaded: number;
}

/** How long one go at putting a picture together may take, in milliseconds. */
const GO_MS = 6;
/** Between two goes, in milliseconds: about a frame. */
const REST_MS = 16;

/** How a keeper makes pictures and waits. */
export interface PlanMaker<V extends PlanOf, P> {
  /** Puts a floor's picture together, resting at each `yield`. */
  make: (view: V, floor: number) => Generator<void, P[]>;
  /** What is seen now; undefined once there is nothing to draw. */
  view: () => V | undefined;
  /** A picture is ready to be drawn. */
  ready: () => void;
  now?: () => number;
  later?: (fn: () => void, ms: number) => void;
}

/** The floors' pictures of the land we are on, each made when first asked for and again when the land or its art changes. */
export class PlanKeeper<V extends PlanOf, P> {
  private readonly plans = new Map<number, P[]>();
  /** The floors whose picture is of the land as it is now; any other shown is the last one, until its new one is ready. */
  private readonly fresh = new Set<number>();
  private of?: PlanOf;
  private making?: { floor: number; steps: Generator<void, P[]> };

  constructor(private readonly maker: PlanMaker<V, P>) {}

  /** A floor's picture as far as there is one; a new one is started when it is missing or out of date. */
  plan(view: V, floor: number): readonly P[] {
    if (this.of?.map !== view.map || this.of.artLoaded !== view.artLoaded) {
      if (this.of?.map.def.id !== view.map.def.id) this.plans.clear();
      this.fresh.clear();
      this.making = undefined;
      this.of = { map: view.map, artLoaded: view.artLoaded };
    }
    if (!this.fresh.has(floor) && !this.making) {
      this.making = { floor, steps: this.maker.make(view, floor) };
      this.rest(this.making);
    }
    return this.plans.get(floor) ?? [];
  }

  /** Lets go of every picture, and of one being made. */
  clear(): void {
    this.plans.clear();
    this.fresh.clear();
    this.making = undefined;
    this.of = undefined;
  }

  private rest(making: NonNullable<typeof this.making>): void {
    (this.maker.later ?? setTimeout)(() => this.go(making), REST_MS);
  }

  private go(making: NonNullable<typeof this.making>): void {
    if (this.making !== making) return;
    // The scene closed: its pictures are gone with it.
    if (!this.maker.view()) return this.clear();
    const now = this.maker.now ?? (() => performance.now());
    const until = now() + GO_MS;
    do {
      const step = making.steps.next();
      if (!step.done) continue;
      this.plans.set(making.floor, step.value);
      this.fresh.add(making.floor);
      this.making = undefined;
      return this.maker.ready();
    } while (now() < until);
    this.rest(making);
  }
}
