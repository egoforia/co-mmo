import { describe, expect, it, vi } from 'vitest';
import { INDOOR_LIGHT, generateRegion, regionDef } from '@co-mmo/shared';
import { SkyClock } from '../src/sky.ts';

vi.mock('../src/lights.ts', () => ({}));
const { indoorsAt } = await import('../src/world-scene/own-light.ts');

describe('indoor light', () => {
  it('lights a room with its own steady light at any hour, and the sky again outside', () => {
    const sky = new SkyClock();
    sky.showAs({ phase: 1 / 24 }); // deep night
    const night = sky.tint(1000);
    sky.setIndoors(true);
    // Eased in over a few seconds of frames.
    for (let i = 0; i < 20; i++) sky.tint(1000);
    expect(sky.tint(1000)).toBe(INDOOR_LIGHT.tint);
    for (let i = 0; i < 20; i++) sky.sun(1000);
    const { sun, fill } = sky.sun(1000);
    expect(sun.color.every((c) => Math.abs(c) < 0.01)).toBe(true);
    expect(fill).toBeCloseTo(INDOOR_LIGHT.fill);
    sky.setIndoors(false);
    for (let i = 0; i < 20; i++) sky.tint(1000);
    expect(sky.tint(1000)).toBe(night);
  });

  it('counts standing on a building, or on any other floor, as indoors', () => {
    const building = { x: 10, y: 10, width: 4, height: 3 };
    const views = [{ buildings: [{ building, ox: 100, oy: 200 }], tileBuildings: [], map: generateRegion(regionDef('frostpeak')!) }] as unknown as Parameters<typeof indoorsAt>[0];
    expect(indoorsAt(views, 112, 211, 0)).toBe(true);
    expect(indoorsAt(views, 120, 211, 0)).toBe(false);
    expect(indoorsAt(views, 120, 211, 1)).toBe(true);
    expect(indoorsAt(views, 120, 211, -1)).toBe(true);
  });

  it('leaves a mountain, and the ramps up it, under the sky', () => {
    const map = generateRegion(regionDef('frostpeak')!);
    const views = [{ buildings: [], tileBuildings: [], map }] as unknown as Parameters<typeof indoorsAt>[0];
    const [ox, oy] = [map.def.at.x * map.width, map.def.at.y * map.height];
    const ramp = map.stairways.find((s) => s.kind === 'ramp' && s.lower === 0 && s.climbs === 'west')!;
    expect(indoorsAt(views, ox + ramp.top.x, oy + ramp.top.y, 1)).toBe(false);
    expect(indoorsAt(views, ox + ramp.ramp!.head.x + 0.5, oy + ramp.ramp!.head.y + 0.5, 1)).toBe(false);
    expect(indoorsAt(views, ox + 42.5, oy + 87.5, 6), 'high in the Eyrie').toBe(true);
  });
});

describe("the Owner's brightness", () => {
  it('scales the light by day, at night and indoors, and the glow', () => {
    const sky = new SkyClock();
    const brightness = { day: 1.2, night: 2, indoor: 0.5, glow: 0 };
    sky.setConfig({ ...skyConfig(), brightness }, Date.now());
    sky.showAs({ phase: 1 / 24 });
    const plain = new SkyClock();
    plain.showAs({ phase: 1 / 24 });
    expect(sky.sun(1000).fill).toBeCloseTo(plain.sun(1000).fill * 2);
    sky.showAs({ phase: 0.5 });
    plain.showAs({ phase: 0.5 });
    expect(sky.sun(10_000).fill).toBeCloseTo(plain.sun(10_000).fill * 1.2);
    expect(sky.brightness().glow).toBe(0);
  });
});

function skyConfig() {
  return { dayMinutes: 120, weatherMinutes: 45, weather: true };
}
