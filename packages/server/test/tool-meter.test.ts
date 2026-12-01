import { afterAll, describe, expect, it } from 'vitest';
import type { ImageProvider } from '../src/assets/provider.ts';
import { meterOn, metered, toolBudget } from '../src/tools/tool-meter.ts';
import { testSql } from './sql.ts';

const NOW = Date.UTC(2026, 11, 1, 12);

/** A painter that costs nothing and paints nothing, counting its pictures. */
function fakePainter(): ImageProvider & { painted: number } {
  return {
    id: 'gemini',
    model: 'gemini-2.5-flash-image',
    painted: 0,
    async generate() {
      this.painted++;
      return { mimeType: 'image/png', data: Buffer.from('png') };
    },
  };
}

describe('the art tools meter', async () => {
  const sql = await testSql();
  await sql.query('CREATE TABLE IF NOT EXISTS spend_log (id bigserial PRIMARY KEY, at bigint NOT NULL, ref text, estimate boolean NOT NULL DEFAULT false, usd double precision NOT NULL, data jsonb NOT NULL)');
  await sql.query('CREATE TABLE IF NOT EXISTS settings (key text PRIMARY KEY, data jsonb NOT NULL)');
  afterAll(() => sql.end());

  it("writes each picture's cost on the game's books, as God's View counts them", async () => {
    const meter = await meterOn(sql, {}, () => NOW);
    const painter = fakePainter();
    await metered(painter, meter).generate({ prompt: 'a lantern' });
    meter.stop();
    const { rows } = await sql.query<{ usd: number; data: { kind: string; model: string; playerId: null } }>('SELECT usd, data FROM spend_log');
    expect(rows).toHaveLength(1);
    expect(rows[0]!.usd).toBeCloseTo(0.039);
    expect(rows[0]!.data).toMatchObject({ kind: 'image', model: 'gemini-2.5-flash-image', playerId: null });
    expect((await toolBudget(sql, NOW)).todayUsd).toBeCloseTo(0.039);
  });

  it("stops before painting once today's cap or the month's budget is spent", async () => {
    await sql.query(`INSERT INTO settings (key, data) VALUES ('settings', $1::jsonb) ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data`, [JSON.stringify({ budget: { monthlyUsd: 70, warnUsd: 50, dailyUsd: 0.03 } })]);
    const meter = await meterOn(sql, {}, () => NOW);
    const painter = fakePainter();
    await expect(metered(painter, meter).generate({ prompt: 'a lantern' })).rejects.toThrow(/Today's spending cap is reached/);
    expect(painter.painted).toBe(0);
    await sql.query(`UPDATE settings SET data = $1::jsonb`, [JSON.stringify({ budget: { monthlyUsd: 0.01, warnUsd: 0.01, dailyUsd: 10 } })]);
    await expect(metered(painter, meter).generate({ prompt: 'a lantern' })).rejects.toThrow(/This month's budget is spent/);
    meter.stop();
  });
});
