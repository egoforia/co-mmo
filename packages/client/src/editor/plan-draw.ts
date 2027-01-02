import { Tile, buildingKit, isBlocking, tileAt, wallBox, wallHalfThickness, type Outline, type RegionMap, type WorldEditDraft } from '@co-mmo/shared';
import { BLOCKED_COLOR, DOT_COLORS, landColors } from '../land-colors.ts';

// The Plan camera's picture of a land: its tiles from above, one colour each
// by biome, on any floor, with buildings outlined, walls on tiles' sides as
// thin bars, spots, people and monsters as dots, the AI Map Architect's checked
// steps in cyan and the tool's outlines on top. The editor's own plan, never game art.

const TONES: Record<NonNullable<Outline['tone']>, string> = { aim: '#feae34', held: '#6fd08c', warn: '#f6757a' };

/** What the plan shows besides the tiles. */
export interface PlanLayers {
  grid: boolean;
  hitboxes: boolean;
  spots: boolean;
  people: boolean;
}

/** What to draw: the land, the floor, pixels per tile, the layers, the Architect's checked steps and the tool's outlines. */
export interface PlanPicture {
  map: RegionMap;
  floor: number;
  cell: number;
  layers: PlanLayers;
  steps?: WorldEditDraft[];
  outlines?: Outline[];
  /** Places a check named, marked red. */
  problems?: [number, number][];
}

/** Draws a land's plan on a canvas the size of the land at `cell` pixels a tile. */
export function drawPlan(canvas: HTMLCanvasElement, p: PlanPicture): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const { map, cell: c, floor, layers } = p;
  const palette = landColors(map.def.biome);
  const box = (x: number, y: number, w = 1, h = 1) => g.fillRect(x * c, y * c, w * c, h * c);
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < map.height; y++) {
    for (let x = 0; x < map.width; x++) {
      const t = tileAt(map, x, y, floor);
      g.fillStyle = t === Tile.Path || t === Tile.Bridge ? palette.path : t === Tile.Water ? palette.water : t === Tile.Tree ? palette.tree
        : t === Tile.Rock ? palette.rock : t === Tile.Wall ? palette.wall : t === Tile.Floor || t === Tile.Door ? palette.floor
          : t === Tile.Blocked ? BLOCKED_COLOR : floor ? '#130f1e' : palette.ground;
      g.fillRect(x * c, y * c, Math.ceil(c), Math.ceil(c));
      if (layers.hitboxes && isBlocking(t) && !(t === Tile.Wall && buildingKit.inKitHouseRing(map, x, y, floor))) {
        g.fillStyle = t === Tile.Wall || t === Tile.Blocked ? 'rgba(246, 117, 122, 0.42)' : 'rgba(242, 160, 107, 0.36)';
        box(x, y);
      }
    }
  }
  // With Tiles on, a thin line around every tile; always a faint line every five.
  if (layers.grid) {
    g.strokeStyle = 'rgba(255, 255, 255, 0.22)';
    g.lineWidth = 1;
    for (let x = 0; x <= map.width; x++) g.strokeRect(x * c, 0, 0, canvas.height);
    for (let y = 0; y <= map.height; y++) g.strokeRect(0, y * c, canvas.width, 0);
  }
  g.strokeStyle = layers.grid ? 'rgba(255, 255, 255, 0.45)' : 'rgba(255, 255, 255, 0.06)';
  g.lineWidth = layers.grid ? 1 : 0.5;
  for (let x = 0; x <= map.width; x += 5) g.strokeRect(x * c, 0, 0, canvas.height);
  for (let y = 0; y <= map.height; y += 5) g.strokeRect(0, y * c, canvas.width, 0);
  g.strokeStyle = '#f2dc6b';
  g.lineWidth = 1.5;
  for (const b of map.buildings) g.strokeRect(b.x * c, b.y * c, b.width * c, b.height * c);
  // Walls on a tile's side, as thin boxes along their edges.
  g.fillStyle = palette.wall;
  for (const w of map.edgeWalls ?? []) {
    const thick = Math.max(2, c * 2 * wallHalfThickness(w)) / c;
    if (w.floor === floor) box(w.x - (w.along === 'v' ? thick / 2 : 0), w.y - (w.along === 'h' ? thick / 2 : 0), w.along === 'h' ? 1 : thick, w.along === 'v' ? 1 : thick);
  }
  // With Hitboxes on, the band each wall stops bodies in, in the blocked tiles' red: a kit house's as its walls are drawn.
  if (layers.hitboxes) {
    g.fillStyle = 'rgba(246, 117, 122, 0.85)';
    for (const w of map.edgeWalls ?? []) {
      if (w.floor !== floor) continue;
      const b = wallBox(w);
      box(b.x, b.y, b.w, b.h);
    }
    for (const house of map.buildings) for (const b of buildingKit.kitWallBoxes(map, house, floor)) box(b.x, b.y, b.w, b.h);
  }
  const dot = (x: number, y: number, colour: string) => {
    g.fillStyle = colour;
    g.beginPath();
    g.arc((x + 0.5) * c, (y + 0.5) * c, Math.max(3, c * 0.45), 0, Math.PI * 2);
    g.fill();
  };
  if (layers.spots && !floor) for (const s of map.spots ?? []) dot(s.x, s.y, DOT_COLORS.spot);
  if (layers.people) {
    for (const n of map.npcs) if ((n.floor ?? 0) === floor) dot(Math.floor(n.x), Math.floor(n.y), DOT_COLORS.npc);
    for (const s of map.creatures) if ((s.floor ?? 0) === floor) dot(Math.floor(s.x), Math.floor(s.y), DOT_COLORS.creature);
  }
  // The AI Architect's checked steps.
  g.fillStyle = 'rgba(44, 232, 245, 0.32)';
  for (const dr of p.steps ?? []) {
    if (dr.kind === 'paint' || dr.kind === 'wall') for (const [x, y] of dr.tiles) box(x, y);
    else if (dr.kind === 'road') {
      const [[x0, y0], [x1, y1]] = [dr.from, dr.to];
      box(Math.min(x0, x1), y0, Math.abs(x1 - x0) + 1, 2);
      box(x1, Math.min(y0, y1), 2, Math.abs(y1 - y0) + 2);
    } else if (dr.kind === 'house') box(dr.at[0], dr.at[1], dr.floor[0] + 2, dr.floor[1] + 2);
    else if ('at' in dr && Array.isArray(dr.at)) box(dr.at[0], dr.at[1]);
  }
  g.lineWidth = 2;
  for (const [x, y] of p.problems ?? []) {
    g.strokeStyle = TONES.warn;
    g.strokeRect(x * c, y * c, c, c);
  }
  for (const o of p.outlines ?? []) {
    g.strokeStyle = TONES[o.tone ?? 'aim'];
    g.strokeRect(o.x * c, o.y * c, o.w * c, o.h * c);
  }
}
