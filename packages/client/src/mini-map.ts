import type { RegionMap } from '@co-mmo/shared';
import { DOT_COLORS } from './land-colors.ts';
import { PROJECTION } from './projection.ts';
import { PLAN_PIXELS, floorPixels, type PlanPiece } from './mini-map-pixels.ts';
import { MAP_ZOOMS, MAP_ZOOM_START, floorsAt, fromMap, mapCaption, mapTransform, nextZoom, onMap, peekStep } from './mini-map-plan.ts';
import { isEditing, isTyping } from './ui.ts';
import type { MiniMapView } from './world-scene.ts';

// The mini map in the corner: the floor you are on, centred on you, turned
// the way the camera sees the world. Its buttons zoom in and out and look at
// the other floors of where you stand (only look: you stay where you are).
// Its title bar minimizes it (only the bar stays, and nothing is drawn, so
// its cost can be measured with it off), maximizes it, or closes it; M or
// the HUD's Map button closes it and brings it back.

/** How often the map is drawn again, in milliseconds: often enough to follow a walk. */
const REDRAW_MS = 100;
/** The dots people are on the map: how far across, in its pixels, and their colour, as in God's View. You are bigger and white, so you stand out. */
const DOTS = {
  me: { across: 9, color: '#ffffff' },
  player: { across: 7, color: DOT_COLORS.player },
  npc: { across: 6, color: DOT_COLORS.npc },
  creature: { across: 5, color: DOT_COLORS.creature },
  spot: { across: 5, color: DOT_COLORS.spot },
} as const;
/** The thin dark ring round each dot, so it shows on any ground. */
const RING_COLOR = '#181425';
/** How much the land below shows through around a floor above it. */
const BELOW_ALPHA = 0.4;

const SAVED = 'co-mmo.mini-map';

/** How the map's window stands: drawn at its usual size or large, or not drawn at all (minimized to its title bar, or closed). */
export type MapWindow = 'open' | 'max' | 'min' | 'closed';
const WINDOWS: readonly MapWindow[] = ['open', 'max', 'min', 'closed'];

export interface MiniMapOptions {
  /** The scene's view of our floor, when there is one. */
  view: () => MiniMapView | undefined;
  /** A click on the map at a tile of our land; true when it was used (the world editor's camera jumps there). */
  jump?: (x: number, y: number) => boolean;
}

/** The mini map's window, its buttons and its drawing. */
export class MiniMap {
  private readonly root = document.getElementById('mini-map')!;
  private readonly canvas = this.root.querySelector('canvas')!;
  private readonly caption = this.root.querySelector<HTMLElement>('.mm-caption')!;
  private readonly back = this.root.querySelector<HTMLButtonElement>('[data-act="back"]')!;
  private readonly button = document.getElementById('map-button') as HTMLButtonElement;
  private zoom = MAP_ZOOM_START;
  /** The floor we are looking at instead of our own, if any. */
  private looking: number | undefined;
  /** The floor we were on last time, so looking elsewhere stops when we take the stairs. */
  private mine = 0;
  private plans = new Map<number, Plan[]>();
  private planned?: RegionMap;
  private timer?: number;
  private state: MapWindow = 'open';
  /** The transform the map was last drawn with, to turn a click back into a tile. */
  private drawnWith?: [number, number, number, number, number, number];

  constructor(private readonly options: MiniMapOptions) {
    const saved = load();
    this.zoom = saved.zoom;
    this.button.hidden = false;
    this.button.addEventListener('click', () => this.toggle());
    this.root.addEventListener('click', (e) => {
      const act = (e.target as HTMLElement).closest<HTMLButtonElement>('button')?.dataset.act;
      if (act) this.act(act);
    });
    this.canvas.addEventListener('click', (e) => {
      if (!this.drawnWith || !this.options.jump) return;
      const box = this.canvas.getBoundingClientRect();
      const scale = this.canvas.width / Math.max(1, box.width);
      const at = fromMap(this.drawnWith, (e.clientX - box.left) * scale, (e.clientY - box.top) * scale);
      if (this.options.jump(at.x, at.y)) this.draw();
    });
    window.addEventListener('keydown', (e) => {
      // In edit mode M is the editor's (Move, or the More tools).
      if (e.key.toLowerCase() === 'm' && !isTyping() && !isEditing() && !e.ctrlKey && !e.metaKey && !e.altKey) this.toggle();
    });
    this.show(saved.window);
  }

  /** Closes the map, or brings it back at its usual size when it is closed or minimized. */
  toggle(): void {
    this.show(this.state === 'open' || this.state === 'max' ? 'closed' : 'open');
  }

  /**
   * Opens, maximizes, minimizes or closes the map. Minimized or closed it
   * draws nothing at all, and lets go of its floor pictures and canvas.
   */
  show(state: MapWindow): void {
    this.state = state;
    const drawn = state === 'open' || state === 'max';
    this.root.hidden = state === 'closed';
    this.root.classList.toggle('max', state === 'max');
    this.root.classList.toggle('min', state === 'min');
    this.button.setAttribute('aria-expanded', String(drawn));
    for (const [cls, on] of [['has-mini-map', state === 'open'], ['has-mini-map-max', state === 'max'], ['has-mini-map-min', state === 'min']] as const) {
      document.body.classList.toggle(cls, on);
    }
    const min = this.root.querySelector<HTMLButtonElement>('[data-act="min"]')!;
    const max = this.root.querySelector<HTMLButtonElement>('[data-act="max"]')!;
    label(min, state === 'min' ? 'Show the map again' : 'Minimize the map');
    label(max, state === 'max' ? 'Back to its usual size' : 'Maximize the map');
    clearInterval(this.timer);
    this.timer = undefined;
    if (drawn) {
      this.timer = window.setInterval(() => this.draw(), REDRAW_MS);
      this.draw();
    } else {
      this.plans.clear();
      this.planned = undefined;
      this.canvas.width = this.canvas.height = 0;
    }
    save({ window: state, zoom: this.zoom });
  }

  private act(act: string): void {
    if (act === 'min') return this.show(this.state === 'min' ? 'open' : 'min');
    if (act === 'max') return this.show(this.state === 'max' ? 'open' : 'max');
    if (act === 'close') return this.show('closed');
    const view = this.options.view();
    if (act === 'in' || act === 'out') {
      this.zoom = nextZoom(this.zoom, act === 'in' ? 1 : -1);
      save({ window: this.state, zoom: this.zoom });
    } else if (view && (act === 'up' || act === 'down')) {
      const me = view.figures[0]!;
      const next = peekStep(floorsAt(view.map, me.x, me.y, view.floor), this.looking ?? view.floor, act === 'up' ? 1 : -1);
      this.looking = next === view.floor ? undefined : next;
    } else if (act === 'back') this.looking = undefined;
    this.draw();
  }

  /** Draws the floor looked at, around us, with everyone on it we can see. */
  private draw(): void {
    if (this.state !== 'open' && this.state !== 'max') return;
    const view = this.options.view();
    if (!view) return;
    const me = view.figures[0]!;
    if (view.floor !== this.mine) this.looking = undefined;
    this.mine = view.floor;
    const floors = floorsAt(view.map, me.x, me.y, view.floor);
    if (this.looking !== undefined && !floors.includes(this.looking)) this.looking = undefined;
    const looking = this.looking ?? view.floor;
    this.buttons(floors, looking);
    this.caption.textContent = mapCaption(looking, view.floor);
    this.back.hidden = looking === view.floor;

    const size = this.fitCanvas();
    const ctx = this.canvas.getContext('2d')!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, size, size);
    const step = MAP_ZOOMS[this.zoom]! * (window.devicePixelRatio || 1);
    const centre = view.centre ?? me;
    const t = mapTransform(PROJECTION.ground.kind, step, centre.x, centre.y, size);
    this.drawnWith = t;
    ctx.setTransform(...t);
    // Each tile keeps its edges: plain pixels, not a blur.
    ctx.imageSmoothingEnabled = false;
    // Upstairs, the land shows below around the floor, as in the world; underground it is out of sight.
    if (looking > 0) {
      ctx.globalAlpha = BELOW_ALPHA;
      this.drawPieces(ctx, view, 0);
      ctx.globalAlpha = 1;
    }
    this.drawPieces(ctx, view, looking);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const dpr = window.devicePixelRatio || 1;
    // On another floor we only look: who is there is out of sight, and we are shown faintly where we stand.
    const shown = looking === view.floor ? [...view.figures.slice(1), me] : [me];
    ctx.globalAlpha = looking === view.floor ? 1 : 0.5;
    for (const f of shown) {
      const at = onMap(t, f.x, f.y);
      const { across, color } = DOTS[f.kind];
      const radius = (across * dpr) / 2;
      if (at.x < -radius || at.y < -radius || at.x > size + radius || at.y > size + radius) continue;
      ctx.beginPath();
      ctx.arc(at.x, at.y, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.lineWidth = dpr;
      ctx.strokeStyle = RING_COLOR;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawPieces(ctx: CanvasRenderingContext2D, view: MiniMapView, floor: number): void {
    for (const p of this.plan(view, floor)) ctx.drawImage(p.canvas, p.x, p.y, p.width, p.height);
  }

  /** A floor's picture, put together once for each layout of the land. */
  private plan(view: MiniMapView, floor: number): Plan[] {
    if (this.planned !== view.map) {
      this.plans.clear();
      this.planned = view.map;
    }
    let pieces = this.plans.get(floor);
    if (!pieces) {
      pieces = floorPixels(view.map, floor).map(onCanvas);
      this.plans.set(floor, pieces);
    }
    return pieces;
  }

  /** The up and down buttons work only while there is a floor that way, and zoom stops at its ends. */
  private buttons(floors: number[], looking: number): void {
    const set = (act: string, on: boolean) => {
      const b = this.root.querySelector<HTMLButtonElement>(`[data-act="${act}"]`);
      if (b) b.disabled = !on;
    };
    set('up', peekStep(floors, looking, 1) !== looking);
    set('down', peekStep(floors, looking, -1) !== looking);
    set('in', this.zoom < MAP_ZOOMS.length - 1);
    set('out', this.zoom > 0);
  }

  /** Sizes the canvas to its box in real pixels, so it stays sharp; returns its width. */
  private fitCanvas(): number {
    const dpr = window.devicePixelRatio || 1;
    const size = Math.round(this.canvas.clientWidth * dpr) || 1;
    if (this.canvas.width !== size || this.canvas.height !== size) {
      this.canvas.width = size;
      this.canvas.height = size;
    }
    return size;
  }
}

/** A floor's piece as the map draws it. */
type Plan = Omit<PlanPiece, 'pixels'> & { canvas: HTMLCanvasElement };

/** Puts a piece's pixels on a canvas, to be drawn turned and at any zoom. */
function onCanvas({ pixels, ...at }: PlanPiece): Plan {
  const canvas = document.createElement('canvas');
  canvas.width = at.width * PLAN_PIXELS;
  canvas.height = at.height * PLAN_PIXELS;
  canvas.getContext('2d')!.putImageData(new ImageData(pixels, canvas.width, canvas.height), 0, 0);
  return { ...at, canvas };
}

/** Names a button for a hover and for screen readers. */
function label(button: HTMLButtonElement, words: string): void {
  button.title = words;
  button.setAttribute('aria-label', words);
}

/** How the map's window stood and how near it looked, as this browser last left it. */
function load(): { window: MapWindow; zoom: number } {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVED) ?? '{}') as { window?: MapWindow; zoom?: number };
    const zoom = typeof saved.zoom === 'number' && MAP_ZOOMS[saved.zoom] !== undefined ? saved.zoom : MAP_ZOOM_START;
    return { window: saved.window && WINDOWS.includes(saved.window) ? saved.window : 'open', zoom };
  } catch {
    return { window: 'open', zoom: MAP_ZOOM_START };
  }
}

function save(state: { window: MapWindow; zoom: number }): void {
  try {
    localStorage.setItem(SAVED, JSON.stringify(state));
  } catch {
    // Without storage the map simply starts open next time.
  }
}
