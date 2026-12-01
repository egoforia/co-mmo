import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { callSummary, secretsIn, toApiCall, watchFetch, type ApiSink, type RawCall } from '../api-log.ts';
import { insertCall, migrateApiLog } from '../api-log-db.ts';
import { imageUsd } from '../assets/wish-art.ts';
import type { ImageProvider } from '../assets/provider.ts';
import type { SqlQuery } from '../db.ts';
import { DEFAULT_DAILY_USD } from '../settings.ts';
import type { SpendRecord } from '../store.ts';

// Art tools (npm run game-art, building-art, anchors, and scripts built on
// toolImageProvider) paint outside the running game, so their pictures used
// to cost money that God's View never saw: no API Log entries, no spending
// against the month, and no daily cap. The meter puts them on the same books
// as the game: before each picture it checks this month's budget and today's
// cap (refusing in plain words when either is spent), after it writes the cost
// to the spend log, and every call the tool makes is kept in the API Log. The
// running game reads both when it next starts.

/** The books an art tool writes to: the game's Postgres (DATABASE_URL). */
export interface ToolMeter {
  /** Throws a plain sentence when this month's budget or today's cap is spent. */
  check(): Promise<void>;
  /** Writes down what one picture cost. */
  spend(provider: string, model: string, usd: number): Promise<void>;
  /** Waits for every API Log entry to be written. */
  flush(): Promise<void>;
}

/** This month's and today's spending (UTC), against the limits saved in God's View. */
export async function toolBudget(sql: SqlQuery, now = Date.now()): Promise<{ spentUsd: number; monthlyUsd: number; todayUsd: number; dailyUsd: number }> {
  const d = new Date(now);
  const month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
  const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const settings = await sql.query<{ data: { budget?: { monthlyUsd?: number; dailyUsd?: number } } }>(`SELECT data FROM settings WHERE key = 'settings'`).catch(() => ({ rows: [] }));
  const budget = settings.rows[0]?.data?.budget ?? {};
  const sums = await sql
    .query<{ month: number | null; today: number | null }>('SELECT SUM(usd) FILTER (WHERE at >= $1) AS month, SUM(usd) FILTER (WHERE at >= $2) AS today FROM spend_log WHERE at <= $3', [month, day, now])
    .catch(() => ({ rows: [{ month: 0, today: 0 }] }));
  return {
    spentUsd: Number(sums.rows[0]?.month ?? 0),
    monthlyUsd: budget.monthlyUsd ?? 70,
    todayUsd: Number(sums.rows[0]?.today ?? 0),
    dailyUsd: budget.dailyUsd ?? DEFAULT_DAILY_USD,
  };
}

/** A meter on the given database. Starts keeping the tool's outside calls in the API Log. */
export async function meterOn(sql: SqlQuery, env: Record<string, string | undefined>, now: () => number = Date.now): Promise<ToolMeter & { stop(): void }> {
  await migrateApiLog(sql as never);
  const secrets = secretsIn(env);
  let writing: Promise<void> = Promise.resolve();
  const sink: ApiSink = {
    record(raw: RawCall) {
      try {
        const call = toApiCall(raw, secrets, randomBytes(6).toString('hex'));
        const kept = { summary: callSummary(call), day: new Date(call.at).toISOString().slice(0, 10), bytes: Buffer.byteLength(JSON.stringify(call)) };
        writing = writing.then(() => insertCall(sql as never, kept, call)).catch(() => {});
      } catch {
        // A call the log cannot read is skipped, never the picture.
      }
    },
  };
  const stop = watchFetch(sink);
  return {
    async check() {
      const b = await toolBudget(sql, now());
      if (b.spentUsd >= b.monthlyUsd) throw new Error(`This month's budget is spent ($${b.spentUsd.toFixed(2)} of $${b.monthlyUsd}). Raise it in God's View to paint more.`);
      if (b.todayUsd >= b.dailyUsd) throw new Error(`Today's spending cap is reached ($${b.todayUsd.toFixed(2)} of $${b.dailyUsd}). Paint again after midnight UTC, or raise the cap in God's View.`);
    },
    async spend(provider, model, usd) {
      const record: SpendRecord = { at: now(), usd, kind: 'image', provider, model, playerId: null };
      await sql.query('INSERT INTO spend_log (at, ref, estimate, usd, data) VALUES ($1, $2, $3, $4, $5::jsonb)', [record.at, null, false, usd, JSON.stringify(record)]);
    },
    flush: () => writing,
    stop,
  };
}

/** The provider with every picture checked against the budget first and its cost written down after. */
export function metered(provider: ImageProvider, meter: ToolMeter): ImageProvider {
  return {
    id: provider.id,
    model: provider.model,
    async generate(request) {
      await meter.check();
      const image = await provider.generate(request);
      await meter.spend(provider.id, provider.model, imageUsd(provider.model, image));
      await meter.flush();
      return image;
    },
  };
}

/**
 * The meter for an art tool, on the game's Postgres (DATABASE_URL), or
 * undefined (with a warning) when there is none. Its connections close when
 * idle, so the tool still exits when it is done.
 */
export function toolMeter(env: Record<string, string | undefined>): Promise<ToolMeter | undefined> {
  // One meter per tool, however many providers it opens, so each call is logged once.
  shared ??= openMeter(env);
  return shared;
}

let shared: Promise<ToolMeter | undefined> | undefined;

async function openMeter(env: Record<string, string | undefined>): Promise<ToolMeter | undefined> {
  if (!env.DATABASE_URL) {
    console.warn("No DATABASE_URL: this tool's pictures will not show in God's View spending or the API Log.");
    return undefined;
  }
  const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 2, allowExitOnIdle: true });
  pool.on('error', () => {});
  const sql: SqlQuery = { query: (text, params) => pool.query(text, params as unknown[]) as never };
  try {
    return await meterOn(sql, env);
  } catch (err) {
    console.warn(`Could not reach the game's database (${(err as Error).message}): this tool's spending will not be counted.`);
    return undefined;
  }
}
