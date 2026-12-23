// The shapes every God's View route group shares (admin.ts and admin/*.ts).
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { SkyConfig } from '@co-mmo/shared';
import type { HouseSource } from '../assets/building-pieces/house-source.ts';
import type { PieceLibrary } from '../assets/building-pieces/library.ts';
import type { PieceBaker } from '../assets/building-pieces/baker.ts';
import type { LookPainter } from '../assets/building-pieces/look-painter.ts';
import type { LiveRules } from '../live-rules.ts';
import type { Reports } from '../reports.ts';
import type { Account, Store } from '../store.ts';
import type { Builds } from '../builds.ts';
import type { DailyClips } from '../paint-queue.ts';
import type { ArtStudio } from '../art-studio.ts';
import type { HandFinder } from '../hand-finder.ts';
import type { Updater } from '../updates.ts';
import type { Wishes } from '../wishes.ts';
import type { AiServices } from '../ai/services.ts';
import type { Budget } from '../budget.ts';
import type { World } from '../world.ts';
import type { LoadMeter } from '../load-meter.ts';
import type { RegionServers } from '../region-servers.ts';
import type { SlowTickBuffer } from '../debug/slow-tick-buffer.ts';
import type { ApiLog } from '../api-log.ts';
import type { CombatLogger } from '../region/combat-logger.ts';
import type { ProfilerManager } from '../debug/profiler-session.ts';

/** What God's View routes reach: the services `app.ts` wires together. */
export interface AdminContext {
  store: Store;
  world: World;
  wishes: Wishes;
  /** The AI models chosen in God's View. */
  ai: AiServices;
  /** Spending against the month's budget and today's cap. */
  budget: Budget;
  rules: LiveRules;
  reports: Reports;
  builds: Builds;
  /** Combat log recorder for balance debugging (Stewards & Owner). */
  combatLogger?: CombatLogger;
  /** The Art tab: painting log, repaints and walks (Owner). */
  art?: ArtStudio;
  /** Where hands and grips are found in pictures, for held items (Owner). */
  hands?: HandFinder;
  /** The kit houses drawn for buildings, for the Art tab's Buildings page (Owner). */
  houses?: HouseSource;
  /** The houses' baked 2D pieces, for the Art Studio's Building pieces page (Owner). */
  pieces?: PieceLibrary;
  /** Bakes a look's pieces on the Owner's word. */
  baker?: PieceBaker;
  /** Paints looks over their pieces on the Owner's word. */
  painter?: LookPainter;
  /** Paints and makes what is missing, now that a limit was raised. */
  resumeArt?(): void;
  /** Video clips made since Google's daily reset, against the day's cap. */
  clips?: DailyClips;
  /** Disconnects a player now (after a suspension). */
  kick(id: string, reason: string): void;
  /** Pulls main and restarts the game; absent in tests. */
  updater?: Updater;
  /** Disconnects everyone with a "the world is updating" notice and saves. */
  restarting(): Promise<void>;
  env: Record<string, string | undefined>;
  /** How hard this process (the gateway) works. */
  meter: LoadMeter;
  /** Recent slow ticks captured across the fleet (Owner). */
  slowTicks?: SlowTickBuffer;
  /** The region servers, when REDIS_URL lets them join; absent when every region runs here. */
  regionServers?: RegionServers;
  /** Every request sent to an outside service (Owner). */
  apiLog?: ApiLog;
  /** CPU profiler and heap snapshot manager (Owner). */
  profiler?: ProfilerManager;
  /** The sky `.env` asked for, under what the Sky tab saves. */
  sky?: SkyConfig;
  /** The server clock. */
  now?: () => number;
  json(res: ServerResponse, status: number, body: unknown): void;
  readJson(req: IncomingMessage): Promise<Record<string, unknown> | null>;
}

/** One God's View request, after sign-in and role checks. */
export interface AdminCall {
  req: IncomingMessage;
  res: ServerResponse;
  /** The path after `/api/admin/`. */
  route: string;
  method: string;
  account: Account;
  /** Whether the Owner asks; Stewards see less. */
  owner: boolean;
  /** Answers 403 and returns true unless the Owner asks. */
  ownerOnly(): boolean;
  ctx: AdminContext;
}

/** A group of God's View routes: true when it answered the request. */
export type AdminRoutes = (call: AdminCall) => Promise<boolean>;
