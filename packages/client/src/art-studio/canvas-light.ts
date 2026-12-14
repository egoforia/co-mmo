// A set piece's light on the Studio canvas, as the game would place it: its
// pool at the hour picked, and its marker to drag (an editor overlay only the
// Owner sees). Split from canvas.ts so the canvas stays small.

import { TILE_PIXELS } from '@co-mmo/shared';
import { followFit, type Floor, type StandingPlan } from '../tile-stand.ts';
import type { StudioAsset } from './browser.ts';
import type { FitDraft } from './fit-tool.ts';
import { draftGlow, glowHome } from './light-tool.ts';

/** What the light is drawn for: the piece, its fit being changed, its tiles, how its picture stands, and the hour picked. */
export interface GlowScene {
  asset: StudioAsset;
  draft: FitDraft;
  floor: Floor;
  plan: StandingPlan;
  hour: number | undefined;
}

/** Draws the light's pool and marker; returns where the marker is (world pixels) and how far one game pixel of its offset moves it. */
export function drawGlow(g: CanvasRenderingContext2D, o: { x: number; y: number; s: number }, { asset, draft, floor, plan, hour }: GlowScene): { x: number; y: number; per: number } {
  const glow = draftGlow(asset, draft.state);
  const at = draft.state.light?.at ?? [0, 0];
  const home = glowHome(floor);
  const p = followFit({ x: home.x + at[0], y: home.y + at[1] }, plan, draft.fit);
  const [x, y] = [o.x + p.x * o.s, o.y + p.y * o.s];
  if (glow && hour !== undefined) {
    // How the game's lights burn (light.ts lightGlow): faint by day, strong at night.
    const night = hour >= 20 || hour < 5 ? 1 : hour >= 18 || hour < 7 ? 0.5 : 0;
    const r = glow.light.radius * TILE_PIXELS * o.s;
    const pool = g.createRadialGradient(x, y, 0, x, y, r);
    const alpha = Math.min(0.6, (0.08 + 0.22 * night) * (glow.light.strength ?? 1));
    const hex = glow.light.color;
    pool.addColorStop(0, `${hex}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`);
    pool.addColorStop(1, `${hex}00`);
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = pool;
    g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  }
  // The marker: a ring in its colour (grey when off), to drag.
  const r = 8 * devicePixelRatio;
  g.save();
  g.lineWidth = 2 * devicePixelRatio;
  g.fillStyle = glow?.light.color ?? '#8a8f99';
  g.strokeStyle = 'rgba(20, 18, 30, 0.9)';
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.strokeStyle = 'rgba(255, 255, 255, 0.95)';
  g.lineWidth = devicePixelRatio;
  g.beginPath();
  g.arc(x, y, r + 3 * devicePixelRatio, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  return { ...p, per: draft.fit.scale ?? 1 };
}
