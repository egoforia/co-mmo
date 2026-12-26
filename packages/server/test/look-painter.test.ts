import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import type { AiServices } from '../src/ai/services.ts';
import type { ImageProvider, ImageRequest } from '../src/assets/provider.ts';
import type { Budget } from '../src/budget.ts';
import { PieceLibrary } from '../src/assets/building-pieces/library.ts';
import { LookPainter } from '../src/assets/building-pieces/look-painter.ts';
import { checkPainting, paintOrder } from '../src/assets/building-pieces/paint-look.ts';
import { PieceHouses } from '../src/assets/building-pieces/piece-houses.ts';
import { ROOM } from '../src/assets/building-pieces/extras.ts';
import { decodeSheet } from '../src/assets/building-pieces/compose.ts';
import { KIT_COLOUR } from '../src/assets/building-pieces/sheet.ts';

// Painting a look over its pieces with a stand-in image model that "paints"
// by darkening the guide it is sent (a test pattern, never game art).

const SHIPPED = resolve(import.meta.dirname, '../../../assets/building-pieces');
const LOOK = 'zephyr-marble';

/** A stand-in model: the guide back, darker inside the house, at another size, with `right` brightening walls on the right half. */
function standIn(right = 1, extras = false): ImageProvider & { asked: ImageRequest[] } {
  const asked: ImageRequest[] = [];
  return {
    id: 'stand-in',
    model: 'stand-in',
    asked,
    async generate(request) {
      asked.push(request);
      const guide = request.references![0]!.data;
      const { data, info } = await sharp(guide).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      for (let i = 0; i < data.length; i += 4) {
        const magenta = data[i]! > 200 && data[i + 1]! < 60 && data[i + 2]! > 200;
        if (magenta) continue;
        const k = (i / 4) % info.width > info.width / 2 ? right : 1;
        for (let c = 0; c < 3; c++) data[i + c] = Math.min(255, Math.round(data[i + c]! * 0.8 * k));
      }
      if (extras) paintExtras(data, info.width, info.height);
      const png = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).resize(Math.round(info.width * 1.3), Math.round(info.height * 1.3)).png().toBuffer();
      return { mimeType: 'image/png', data: png };
    },
  };
}

/** Paints a small grey "extra" just above each high point of the roof line in a guide. */
function paintExtras(data: Buffer, W: number, H: number): void {
  const tops = Array.from({ length: W }, (_, x) => {
    let y = 0;
    while (y < H && data[(y * W + x) * 4]! > 200 && data[(y * W + x) * 4 + 1]! < 60) y++;
    return y;
  });
  for (let x = 0; x < W; x++) {
    const near = Math.min(...tops.slice(Math.max(0, x - 40), x + 41));
    if (tops[x]! >= H || tops[x]! > near + 4) continue;
    for (let y = Math.max(0, tops[x]! - 30); y < tops[x]!; y++) data.set([90, 90, 100], (y * W + x) * 4);
  }
}

async function painterWith(provider: ImageProvider, follow?: (look: string) => Promise<boolean>) {
  const art = await mkdtemp(join(tmpdir(), 'look-painter-'));
  const pieces = new PieceLibrary({ shippedDir: SHIPPED, bakedDir: join(art, 'building-pieces'), url: '/building-pieces' });
  const spent: number[] = [];
  const budget = { state: () => ({ over: false, overToday: false }), spend: (_k: string, _s: unknown, usd: number) => spent.push(usd) } as unknown as Budget;
  const ai = { image: () => provider } as unknown as AiServices;
  const painter = new LookPainter({ pieces, ai, budget, paintings: join(art, 'piece-paintings'), url: '/wished-art/piece-paintings', baked: join(art, 'building-pieces'), ...(follow ? { follow } : {}) });
  return { painter, pieces, spent, art };
}

describe('painting a look over its pieces', () => {
  it('shows what it would send, paints only that, and colours the pieces from it', async () => {
    const provider = standIn();
    const followed: string[] = [];
    const { painter, pieces, spent } = await painterWith(provider, (look) => Promise.resolve(followed.push(look) > 0));
    const ask = await painter.ask(LOOK, undefined, 'outside');
    expect(ask.prompt).toMatch(/magenta/);
    expect(ask.prompt).toMatch(/NO BAKED LIGHTING/);
    expect(ask.guide).toMatch(new RegExp(`^/wished-art/piece-paintings/${LOOK}/guide-${ask.house}-outside\\.png\\?v=`));
    // Asked with other words than the Owner saw, nothing is painted.
    await expect(painter.paint(LOOK, ask.house, 'outside', 'something else', ask.fingerprint)).rejects.toThrow(/changed since you looked/);
    expect(provider.asked).toHaveLength(0);

    const kept = await painter.paint(LOOK, ask.house, 'outside', '', ask.fingerprint);
    expect(provider.asked).toHaveLength(1);
    expect(provider.asked[0]!.prompt).toBe(ask.prompt);
    expect(spent).toHaveLength(1);
    expect(kept.report.outline).toBeGreaterThan(0.97);
    expect(kept.report.problems).toEqual([]);

    // The shipped look comes painted: the kit's own colours are kept beside it.
    const before = (await decodeSheet(join(SHIPPED, LOOK, KIT_COLOUR)))!;
    const used = await painter.use(LOOK, [kept.id]);
    expect(used.painted).toBeGreaterThan(0);
    // Buildings drawn tile by tile are asked to follow.
    expect([used.tiles, followed]).toEqual([true, [LOOK]]);
    const after = (await pieces.sheet(LOOK, 'colour'))!;
    expect(after.data.length).toBe(before.data.length);
    // The painted pieces came out darker; the others kept the kit's colours.
    let darker = 0;
    for (let i = 0; i < after.data.length; i += 4) if (after.data[i + 3] && after.data[i]! < before.data[i]! - 10) darker++;
    expect(darker).toBeGreaterThan(1000);
    expect((await painter.list(LOOK)).map((p) => [p.id, p.used])).toEqual([[kept.id, true]]);
    // Nothing chosen puts the kit's colours back.
    await painter.use(LOOK, []);
    expect(Buffer.from((await pieces.sheet(LOOK, 'colour'))!.data).equals(Buffer.from(before.data))).toBe(true);
  }, 60_000);

  it('says so when light was painted in', async () => {
    const { painter } = await painterWith(standIn(1.6));
    const ask = await painter.ask(LOOK, undefined, 'outside');
    const kept = await painter.paint(LOOK, ask.house, 'outside', '', ask.fingerprint);
    expect(kept.report.problems.join(' ')).toMatch(/brighter than the other: light was painted in/);
  }, 60_000);

  it('lists houses to paint until every piece of the look is painted', async () => {
    const found = (await new PieceLibrary({ shippedDir: SHIPPED, bakedDir: '/nowhere', url: '/b' }).source('timber-cottage'))!;
    const order = paintOrder(found.pieces);
    expect(order.length).toBeGreaterThan(1);
    expect(order.reduce((n, h) => n + h.fresh, 0)).toBe(found.pieces.pieces.length);
    expect(order[0]!.fresh).toBeGreaterThanOrEqual(order[1]!.fresh);
  });

  it('says so when a painting turns colder than its guide', () => {
    const guide = new Uint8Array([150, 120, 100, 255, 150, 120, 100, 255]);
    const cold = new Uint8Array([100, 120, 160, 255, 100, 120, 160, 255]);
    const flat = new Uint8Array(8).fill(128);
    expect(checkPainting(guide, guide, flat).problems).toEqual([]);
    expect(checkPainting(cold, guide, flat).problems.join(' ')).toMatch(/much colder than the layout/);
  });

  it('keeps rooftop extras painted in the band, on the roof pieces they stand on', async () => {
    const { painter, pieces, art } = await painterWith(standIn(1, true));
    const ask = await painter.ask(LOOK, undefined, 'outside');
    expect(ask.prompt).toMatch(/highest points of the roof/);
    const kept = await painter.paint(LOOK, ask.house, 'outside', '', ask.fingerprint);
    expect(kept.report.problems).toEqual([]);
    expect(kept.report.extras).toBeGreaterThan(100);
    await painter.use(LOOK, [kept.id]);
    const extras = (await pieces.extras(LOOK))!;
    expect(Object.keys(extras.index.extras).length).toBeGreaterThan(0);

    const look = (await pieces.look(LOOK))!;
    const base = look.houses[ask.house]!.frame;
    const houses = new PieceHouses({ dir: join(art, 'piece-houses'), url: '/piece-houses', pieces });
    const info = await houses.info({ key: ask.house, look: LOOK } as never, 0);
    expect(info?.frame?.height).toBe(base.height + ROOM);
    const outside = await sharp(join(art, 'piece-houses', ask.house, 'outside.png')).raw().toBuffer({ resolveWithObject: true });
    let grey = 0;
    for (let i = 0; i < outside.data.length; i += 4) if (outside.data[i + 3] && outside.data[i] === 90 && outside.data[i + 2] === 100) grey++;
    expect(grey).toBeGreaterThan(100);

    // Nothing chosen takes the extras away too.
    await painter.use(LOOK, []);
    expect(await pieces.extras(LOOK)).toBeUndefined();
  }, 60_000);
});
