// The Studio's canvas: an asset standing on its tiles exactly as the game
// stands it (standing() in tile-stand.ts), on its land's own painted ground,
// with a painted player beside it for size, lit at the hour chosen with the
// game's own sums (light-preview.ts). Zoom 50 to 400 %, drag to pan, and the
// pixel under the pointer read out. The tile outlines, and the red tiles a
// piece blocks while its hitbox is chosen (hitbox-tool.ts), are an editor
// overlay, as the world editor's Hitboxes layer: only the Owner sees them.
// So is a set piece's light (light-tool.ts): a marker to drag, and the pool
// it casts, shown when a time of day is picked. "In its land" stands the
// land's own trees and rocks around it (canvas-land.ts).

import { CHARACTER_HEIGHT, FIT_BLOCKS_REACH, PREVIEW_HOURS, biomeLook, type ArtManifest, type AssetFit, type BiomeId } from '@co-mmo/shared';
import { groundLight } from '../light-preview.ts';
import { PROJECTION } from '../projection.ts';
import { fittedAt, standing, type Floor } from '../tile-stand.ts';
import { escapeHtml } from '../ui.ts';
import type { StudioAsset } from './browser.ts';
import type { FitDraft } from './fit-tool.ts';
import { blockedOf, inReach, tileUnder, toggleTile } from './hitbox-tool.ts';
import { LIGHT_GROUPS } from './light-tool.ts';
import { drawGlow } from './canvas-light.ts';
import { drawLand, image, landSpots, loadLand, picture, type LandArt } from './canvas-land.ts';
import { canMove, snapOffset } from './grid-move.ts';

/** Groups the canvas can stand on tiles. */
export const CANVAS_GROUPS = ['pieces', 'spots', 'stairs', 'scenery', 'characters', 'monsters'];
/** Zoom steps, in percent. */
export const ZOOMS = [50, 75, 100, 150, 200, 300, 400];
/** The beastfolk figure standing beside the asset for size. */
const FIGURE = 'zephyr-falcon';
/** Tiles of ground around the asset's own. */
const MARGIN = 2;

/** The tiles an asset stands on in the canvas: its footprint, or one tile. */
export function canvasFloor(a: Pick<StudioAsset, 'footprint'>): Floor {
  const w = Math.max(1, Math.ceil(a.footprint?.width ?? 1));
  const h = Math.max(1, Math.ceil(a.footprint?.height ?? 1));
  return { left: 0, top: 0, right: w, bottom: h };
}

/** Where a picture lies as the game stands it, moved by its fit: in canvas world pixels, with its anchor. */
export function pictureBox(
  floor: Floor,
  size: { width: number; height: number },
  fitted: boolean,
  fit?: Pick<AssetFit, 'offset' | 'scale'>,
): { x: number; y: number; width: number; height: number; scale: number; anchor: { x: number; y: number } } {
  const plan = standing(floor, size, fitted);
  const at = fittedAt(plan, fit);
  const width = size.width * at.scale;
  const height = size.height * at.scale;
  return { x: at.x - width / 2, y: at.y - height * plan.originY, width, height, scale: at.scale, anchor: { x: at.x, y: at.y } };
}

/** The next zoom step in or out from `now`. */
export function nextZoom(now: number, dir: 1 | -1): number {
  const i = ZOOMS.findIndex((z) => z >= now);
  const at = i < 0 ? ZOOMS.length - 1 : i;
  return ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS[at] === now ? at + dir : dir > 0 ? at : at - 1))]!;
}

/** The canvas workspace for one asset. */
export class StudioCanvas {
  private zoom = 100;
  private pan = { x: 0, y: 0 };
  private hour: number | undefined;
  /** True while the Hitbox tool is on: clicking a tile blocks or opens it. */
  private hitbox = false;
  private canvas!: HTMLCanvasElement;
  private readout!: HTMLElement;
  private box: ReturnType<typeof pictureBox> | undefined;
  /** Where the light's marker is drawn, in world pixels, and how far one game pixel of its offset moves it. */
  private glow: { x: number; y: number; per: number } | undefined;
  /** Where the picture stood when a drag began, drawn faint until it ends. */
  private ghost: { x: number; y: number; width: number; height: number } | undefined;
  private art: { asset?: HTMLImageElement | HTMLCanvasElement; ground?: HTMLImageElement; figure?: HTMLImageElement | HTMLCanvasElement; land?: LandArt } = {};
  /** True while the land's trees and rocks stand around it. */
  private inLand = false;

  constructor(
    private readonly el: HTMLElement,
    private readonly asset: StudioAsset,
    private readonly manifest: ArtManifest,
    /** The fit being changed, when the picture can be fitted; dragging it moves the picture. */
    private readonly draft?: FitDraft,
    private readonly changed: () => void = () => {},
  ) {}

  /** Draws the canvas and its bar, and wires zoom, pan, light and the readout. */
  async mount(): Promise<void> {
    const hours = [['', 'As painted'], ...PREVIEW_HOURS.map((h) => [String(h.hour), h.label])];
    this.el.innerHTML = `
      <div class="canvas-bar">
        <b>${escapeHtml(this.asset.name)}</b>
        <span class="note">on its tiles at game size</span>
        <span class="canvas-light" role="group" aria-label="Light">${hours.map(([v, l]) => `<button type="button" data-hour="${v}" aria-pressed="${v === ''}">${l}</button>`).join('')}</span>
        <button type="button" class="canvas-land" data-land aria-pressed="false" title="Stand its land's own trees and rocks around it">In its land</button>
        <span class="canvas-zoom"><button type="button" data-zoom="-1" aria-label="Zoom out">−</button><output>100 %</output><button type="button" data-zoom="1" aria-label="Zoom in">+</button></span>
        <output class="canvas-readout"></output>
      </div>
      <canvas class="studio-canvas" aria-label="${escapeHtml(this.asset.name)} on its tiles"></canvas>`;
    this.canvas = this.el.querySelector('canvas')!;
    this.readout = this.el.querySelector('.canvas-readout')!;
    this.wire();
    await this.load();
    this.draw();
  }

  /** Turns the Hitbox tool on or off. */
  setHitbox(on: boolean): void {
    this.hitbox = on;
    this.canvas.dataset.hitbox = String(on);
    this.draw();
  }

  /** Says on the canvas which light it was last drawn in, for tests and screenshots to wait on. */
  private drawn(): void {
    this.canvas.dataset.lit = this.hour === undefined ? 'none' : String(this.hour);
    this.canvas.dataset.land = String(this.art.land?.some(Boolean) ?? false);
  }

  private async load(): Promise<void> {
    const ground = this.asset.land ? biomeLook(this.asset.land as BiomeId)?.ground : undefined;
    const file = (id: string | undefined) => (id && this.manifest[id] ? `/${this.manifest[id]!.file}` : undefined);
    const walker = this.asset.group === 'characters' || this.asset.group === 'monsters';
    [this.art.asset, this.art.ground, this.art.figure] = await Promise.all([
      picture(this.asset.thumb ?? file(this.asset.id), this.hour, walker),
      image(file(ground ?? 'sanctum-meadow')),
      walker ? Promise.resolve(undefined) : picture(file(FIGURE), this.hour, true),
    ]);
    this.art.land = this.inLand ? await loadLand(this.asset.land, this.manifest, this.hour, landSpots(canvasFloor(this.asset))) : undefined;
  }

  private wire(): void {
    const bar = this.el.querySelector('.canvas-bar')!;
    bar.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
      if (!b) return;
      if (b.dataset.zoom) this.setZoom(nextZoom(this.zoom, Number(b.dataset.zoom) as 1 | -1));
      if (b.dataset.land !== undefined) {
        this.inLand = !this.inLand;
        b.setAttribute('aria-pressed', String(this.inLand));
        // Stepped out a little on the way in, so the neighbours show.
        if (this.inLand && this.zoom > 75) this.setZoom(75);
      }
      if (b.dataset.hour !== undefined) {
        this.hour = b.dataset.hour ? Number(b.dataset.hour) : undefined;
        for (const x of bar.querySelectorAll('[data-hour]')) x.setAttribute('aria-pressed', String(x === b));
      }
      if (b.dataset.hour !== undefined || b.dataset.land !== undefined) void this.load().then(() => this.draw());
    });
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.setZoom(nextZoom(this.zoom, e.deltaY < 0 ? 1 : -1));
    }, { passive: false });
    // Dragging the picture, or its tiles, moves it while it can be moved (grid-move.ts; Shift lands on the grid); dragging anywhere else pans.
    let drag: { x: number; y: number; move?: { offset: [number, number] }; light?: [number, number] } | undefined;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.hitbox && this.draft) {
        const floor = canvasFloor(this.asset);
        const tile = tileUnder(this.world(e));
        if (inReach(tile, floor.right, floor.bottom)) {
          this.draft.set(toggleTile(this.draft.state, tile, floor.right, floor.bottom));
          this.changed();
          this.draw();
          return;
        }
      }
      // The light's marker comes first: it sits on the picture.
      if (this.draft && this.glow && this.nearGlow(this.world(e))) {
        this.draft.mark();
        drag = { x: e.clientX, y: e.clientY, light: [...(this.draft.state.light?.at ?? [0, 0])] };
        this.canvas.setPointerCapture(e.pointerId);
        return;
      }
      const onPicture = this.grabbable(this.world(e));
      if (onPicture) {
        this.draft!.mark();
        this.ghost = this.box && { ...this.box };
      }
      drag = onPicture ? { x: e.clientX, y: e.clientY, move: { offset: [...this.draft!.state.offset] } } : { x: e.clientX - this.pan.x, y: e.clientY - this.pan.y };
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.dataset.dragging = String(!!onPicture);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (drag && this.canvas.hasPointerCapture(e.pointerId)) {
        if (drag.light && this.draft && this.glow) {
          const per = (this.zoom / 100) * this.glow.per;
          const at: [number, number] = [drag.light[0] + (e.clientX - drag.x) / per, drag.light[1] + (e.clientY - drag.y) / per];
          this.draft.set({ ...this.draft.state, light: { ...this.draft.state.light, at } }, false);
          this.changed();
        } else if (drag.move && this.draft && this.box) {
          // Screen pixels to picture pixels: through the zoom, then the picture's own drawn size.
          const per = (this.zoom / 100) * this.box.scale;
          const to: [number, number] = [drag.move.offset[0] + (e.clientX - drag.x) / per, drag.move.offset[1] + (e.clientY - drag.y) / per];
          this.draft.set({ ...this.draft.state, offset: e.shiftKey ? snapOffset(to, this.box.scale) : to }, false);
          this.changed();
        } else this.pan = { x: e.clientX - drag.x, y: e.clientY - drag.y };
        this.draw();
      } else this.canvas.dataset.grab = String(this.grabbable(this.world(e)));
      this.read(e);
    });
    // A cancelled pointer (a touch the browser takes over) ends the drag the same as letting go.
    const done = () => {
      drag = this.ghost = undefined;
      this.canvas.dataset.dragging = 'false';
      this.draw();
    };
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.canvas.addEventListener(end, done);
    new ResizeObserver(() => this.draw()).observe(this.canvas);
  }

  private setZoom(zoom: number): void {
    this.zoom = zoom;
    this.el.querySelector('.canvas-zoom output')!.textContent = `${zoom} %`;
    this.draw();
  }

  /** Canvas pixels to world pixels: the asset's tiles' middle sits at the canvas middle, moved by the pan. */
  private origin(): { x: number; y: number; s: number } {
    const floor = canvasFloor(this.asset);
    const mid = PROJECTION.toScreen((floor.right) / 2, (floor.bottom) / 2);
    const s = (this.zoom / 100) * devicePixelRatio;
    return { x: this.canvas.width / 2 + this.pan.x * devicePixelRatio - mid.x * s, y: this.canvas.height * 0.62 + this.pan.y * devicePixelRatio - mid.y * s, s };
  }

  /** The world pixel under the pointer. */
  private world(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const o = this.origin();
    return { x: ((e.clientX - r.left) * devicePixelRatio - o.x) / o.s, y: ((e.clientY - r.top) * devicePixelRatio - o.y) / o.s };
  }

  /** True when a world point is on the light's marker. */
  private nearGlow(p: { x: number; y: number }): boolean {
    const g = this.glow;
    return !!g && Math.hypot(p.x - g.x, p.y - g.y) * (this.zoom / 100) <= 12;
  }

  private inside(p: { x: number; y: number }, b: { x: number; y: number; width: number; height: number }): boolean {
    return p.x >= b.x && p.y >= b.y && p.x < b.x + b.width && p.y < b.y + b.height;
  }

  /** How big the picture is drawn: world pixels per picture pixel, for grid steps. */
  get pictureScale(): number | undefined {
    return this.box?.scale;
  }

  /** True when a press here picks the picture up: on it, or on its own tiles, while it can be moved. */
  private grabbable(p: { x: number; y: number }): boolean {
    if (!this.draft || !this.box || !canMove(this.asset.group, this.draft.state)) return false;
    if (this.inside(p, this.box)) return true;
    const floor = canvasFloor(this.asset);
    const t = tileUnder(p);
    return t[0] >= floor.left && t[1] >= floor.top && t[0] < floor.right && t[1] < floor.bottom;
  }

  private read(e: PointerEvent): void {
    const { x: wx, y: wy } = this.world(e);
    const b = this.box;
    if (b && this.inside({ x: wx, y: wy }, b)) {
      this.readout.textContent = `picture x ${Math.floor((wx - b.x) / b.scale)} · y ${Math.floor((wy - b.y) / b.scale)}`;
    } else this.readout.textContent = '';
  }

  /** Draws ground, outlines, figure and asset. */
  draw(): void {
    const c = this.canvas;
    const w = Math.round(c.clientWidth * devicePixelRatio);
    const h = Math.round(c.clientHeight * devicePixelRatio);
    if (!w || !h) return;
    if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
    const g = c.getContext('2d')!;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    const o = this.origin();
    const floor = canvasFloor(this.asset);
    const half = { x: PROJECTION.toScreen(1, 0).x, y: PROJECTION.toScreen(1, 0).y };
    // The land's ground, each square texture laid on a diamond as the game lays it.
    const ground = this.art.ground;
    const margin = this.inLand ? MARGIN + 2 : MARGIN;
    for (let ty = -margin; ty < floor.bottom + margin; ty++) {
      for (let tx = -margin; tx < floor.right + margin; tx++) {
        const at = PROJECTION.toScreen(tx, ty);
        g.setTransform(half.x * o.s, half.y * o.s, -half.x * o.s, half.y * o.s, o.x + at.x * o.s, o.y + at.y * o.s);
        // A hair over a tile each, so no seam shows between them.
        if (ground) g.drawImage(ground, -0.005, -0.005, 1.01, 1.01);
      }
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.hour !== undefined) {
      // The hour's light on the ground only, not the empty canvas around it.
      const [l, t, r, b] = [-margin, -margin, floor.right + margin, floor.bottom + margin];
      g.save();
      g.beginPath();
      [[l, t], [r, t], [r, b], [l, b]].map(([x, y]) => PROJECTION.toScreen(x!, y!)).forEach((p, i) => (i ? g.lineTo(o.x + p.x * o.s, o.y + p.y * o.s) : g.moveTo(o.x + p.x * o.s, o.y + p.y * o.s)));
      g.closePath();
      g.clip();
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = groundLight(this.hour);
      g.fillRect(0, 0, w, h);
      g.restore();
    }
    // The asset's own tiles, outlined (editor overlay).
    const diamond = (tx: number, ty: number, fill = false) => {
      const pts = [[tx, ty], [tx + 1, ty], [tx + 1, ty + 1], [tx, ty + 1]].map(([x, y]) => PROJECTION.toScreen(x!, y!));
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(o.x + p.x * o.s, o.y + p.y * o.s) : g.moveTo(o.x + p.x * o.s, o.y + p.y * o.s)));
      g.closePath();
      if (fill) g.fill();
      g.stroke();
    };
    g.strokeStyle = 'rgba(242, 220, 107, 0.85)';
    g.lineWidth = Math.max(1, devicePixelRatio);
    for (let ty = floor.top; ty < floor.bottom; ty++) for (let tx = floor.left; tx < floor.right; tx++) diamond(tx, ty);
    const spots = landSpots(floor);
    drawLand(g, spots, this.art.land, o, false);
    // A player one tile to the front left, for size.
    const fig = this.art.figure;
    if (fig) {
      const scale = CHARACTER_HEIGHT / fig.height;
      const feet = PROJECTION.toScreen(-0.5, floor.bottom + 0.5);
      g.drawImage(fig, o.x + (feet.x - (fig.width * scale) / 2) * o.s, o.y + (feet.y - fig.height * scale * 0.95) * o.s, fig.width * scale * o.s, fig.height * scale * o.s);
    }
    const art = this.art.asset;
    if (!art) {
      this.box = undefined;
      g.fillStyle = '#c0cbdc';
      g.font = `${14 * devicePixelRatio}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillText('Not painted yet', w / 2, h * 0.4);
      return;
    }
    const walker = this.asset.group === 'characters' || this.asset.group === 'monsters';
    const size = { width: art.width, height: art.height };
    const box = walker
      ? (() => {
          const scale = this.asset.group === 'characters' ? CHARACTER_HEIGHT / art.height : 1;
          const feet = PROJECTION.toScreen(0.5, 0.5);
          return { x: feet.x - (art.width * scale) / 2, y: feet.y - art.height * scale * 0.95, width: art.width * scale, height: art.height * scale, scale, anchor: feet };
        })()
      : pictureBox(floor, size, this.manifest[this.asset.id]?.view === 'isometric', this.draft?.fit);
    this.box = box;
    // Where a drag started, faint, so the move can be judged against it.
    const ghost = this.ghost;
    if (ghost) {
      g.globalAlpha = 0.3;
      g.drawImage(art, o.x + ghost.x * o.s, o.y + ghost.y * o.s, ghost.width * o.s, ghost.height * o.s);
      g.globalAlpha = 1;
    }
    g.drawImage(art, o.x + box.x * o.s, o.y + box.y * o.s, box.width * o.s, box.height * o.s);
    drawLand(g, spots, this.art.land, o, true);
    // The tiles it blocks, red, while they are chosen (editor overlay).
    if (this.hitbox && this.draft) {
      const blocked = blockedOf(this.draft.state, floor.right, floor.bottom);
      g.save();
      // The footprint shows green where open; the tiles around it only when blocked, outlined where they can be picked.
      const R = FIT_BLOCKS_REACH;
      for (let ty = floor.top - R; ty < floor.bottom + R; ty++) {
        for (let tx = floor.left - R; tx < floor.right + R; tx++) {
          const on = blocked.some(([x, y]) => x === tx && y === ty);
          const own = tx >= floor.left && ty >= floor.top && tx < floor.right && ty < floor.bottom;
          g.fillStyle = on ? 'rgba(229, 72, 77, 0.5)' : own ? 'rgba(80, 200, 120, 0.25)' : 'rgba(80, 200, 120, 0.06)';
          g.strokeStyle = own ? 'rgba(242, 220, 107, 0.95)' : 'rgba(242, 220, 107, 0.3)';
          diamond(tx, ty, true);
        }
      }
      g.restore();
    }
    // The picture's anchor, the point it stands on (editor overlay).
    if (this.draft) {
      const [ax, ay] = [o.x + box.anchor.x * o.s, o.y + box.anchor.y * o.s];
      const r = 7 * devicePixelRatio;
      g.strokeStyle = 'rgba(254, 174, 52, 0.95)';
      g.beginPath();
      g.moveTo(ax - r, ay);
      g.lineTo(ax + r, ay);
      g.moveTo(ax, ay - r);
      g.lineTo(ax, ay + r);
      g.stroke();
    }
    this.glow = undefined;
    if (this.draft && LIGHT_GROUPS.includes(this.asset.group)) {
      const plan = standing(floor, size, this.manifest[this.asset.id]?.view === 'isometric');
      this.glow = drawGlow(g, o, { asset: this.asset, draft: this.draft, floor, plan, hour: this.hour });
      this.canvas.dataset.glow = `${Math.round(this.glow.x)},${Math.round(this.glow.y)}`;
    }
    this.drawn();
  }
}
