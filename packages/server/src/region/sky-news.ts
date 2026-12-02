// What players hear about the sky: the Owner retiming it, weather coming, and weather turning (region.ts).
import { WEATHER_NEWS, WEATHER_SOON, WEATHER_SOON_MS, nextWeather, type RegionDef, type RegionMap, type ServerMessage, type SkyConfig, type Weather } from '@co-mmo/shared';
import type { RegionState } from './state.ts';

/** What the sky news reads from its region. */
export interface SkyNewsRegion {
  readonly def: RegionDef;
  readonly map: RegionMap;
  readonly skyConfig: SkyConfig;
  broadcast(message: ServerMessage): void;
}

/** Tells a region's players when the sky changes, each change once. */
export class SkyNews {
  /** The weather over this land as players last heard it. */
  private weather: Weather | undefined;
  /** The sky config last sent to players here, and its words, so a change is noticed once. */
  private skySent?: { config: SkyConfig; key: string };
  /** The spell end players here were last told is coming. */
  private warnedFor = 0;

  /** Tells everyone here how the sky turns when the Owner changed it, so every screen's hour moves at once. */
  /** Says what changed in the sky this tick, once each. */
  tick(now: number, weather: Weather): void {
    this.weatherTurns(weather);
    this.skyRetimed(now, weather);
    this.weatherSoon(now, weather);
  }

  private skyRetimed(now: number, weather: Weather): void {
    const config = this.region.skyConfig;
    if (this.skySent?.config === config) return;
    const key = JSON.stringify(config);
    const changed = this.skySent && this.skySent.key !== key;
    this.skySent = { config, key };
    if (changed) this.region.broadcast({ t: 'sky', weather, config, now });
  }

  /** Tells everyone here a little before the weather turns, when spells are long enough for it to matter. */
  private weatherSoon(now: number, weather: Weather): void {
    const config = this.region.skyConfig;
    if (this.region.map.weather || !config.weather || config.weatherMinutes * 60_000 < WEATHER_SOON_MS * 2) return;
    const next = nextWeather(this.region.def.id, this.region.def.biome, now, config);
    if (next.at - now > WEATHER_SOON_MS || next.at === this.warnedFor) return;
    this.warnedFor = next.at;
    if (next.weather === weather) return;
    for (const p of this.s().players.values()) this.s().notice(p, WEATHER_SOON[next.weather]);
  }

  /** Tells everyone here when the weather turns (not when it is first worked out). */
  private weatherTurns(weather: Weather): void {
    const was = this.weather;
    this.weather = weather;
    if (!was || was === weather) return;
    this.region.broadcast({ t: 'sky', weather });
    for (const p of this.s().players.values()) this.s().notice(p, WEATHER_NEWS[weather]);
  }

  constructor(private readonly region: SkyNewsRegion, private readonly s: () => RegionState) {}
}
