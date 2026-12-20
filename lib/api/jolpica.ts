import {
  ConstructorStanding,
  Driver,
  DriverStanding,
  JolpicaMRData,
  PitStop,
  Race,
  RaceLap,
} from "./types";
import { SEASON_YEAR } from "@/lib/season";

const JOLPICA_BASE_URL = "https://api.jolpi.ca/ergast/f1";
const DEFAULT_SEASON = String(SEASON_YEAR);

// In-memory cache for both server-side SSR/SSG and client-side runs
const memoryCache = new Map<string, { data: any; expiry: number }>();

function getCache<T>(key: string): T | null {
  const mem = memoryCache.get(key);
  if (mem) {
    if (Date.now() <= mem.expiry) {
      return mem.data as T;
    }
    memoryCache.delete(key);
  }

  if (typeof window !== "undefined") {
    try {
      const item = localStorage.getItem(`jolpica_cache_${key}`);
      if (!item) return null;
      const parsed = JSON.parse(item);
      if (Date.now() > parsed.expiry) {
        localStorage.removeItem(`jolpica_cache_${key}`);
        return null;
      }
      return parsed.data as T;
    } catch {
      return null;
    }
  }

  return null;
}

function setCache<T>(key: string, data: T, ttlMinutes = 2) {
  const expiry = Date.now() + ttlMinutes * 60 * 1000;
  memoryCache.set(key, { data, expiry });

  if (typeof window !== "undefined") {
    try {
      const payload = { data, expiry };
      localStorage.setItem(`jolpica_cache_${key}`, JSON.stringify(payload));
    } catch (err) {
      console.warn("Local storage cache write failed:", err);
    }
  }
}

async function fetchJolpica<T>(endpoint: string, ttlMinutes = 2): Promise<T> {
  const cacheKey = endpoint.replace(/[^a-zA-Z0-9]/g, "_");
  const cached = getCache<T>(cacheKey);
  if (cached) return cached;

  const normalized = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  // Browser requests proxy via Next.js server so Cloudflare does not block client User-Agent headers
  const url =
    typeof window !== "undefined"
      ? `/api/f1/jolpica?endpoint=${encodeURIComponent(normalized)}`
      : `${JOLPICA_BASE_URL}${normalized}`;
  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        ...(typeof window === "undefined"
          ? { "User-Agent": "Formula1Telemetry/1.0 (Next.js Application; +https://www.formula1telemetry.com)" }
          : {}),
      },
      ...(typeof window === "undefined" ? { next: { revalidate: ttlMinutes * 60 } } : {}),
    });

    if (res.status === 404) {
      return { MRData: { RaceTable: { Races: [] }, StandingsTable: { StandingsLists: [] }, DriverTable: { Drivers: [] } } } as unknown as T;
    }

    if (res.status === 429) {
      console.warn("Jolpica rate limit reached (429). Checking cache fallback.");
      const fallback = memoryCache.get(cacheKey);
      if (fallback) return fallback.data as T;
    }

    if (!res.ok) {
      throw new Error(`Timing feed error: ${res.status} ${res.statusText}`);
    }

    const data = (await res.json()) as T;
    setCache(cacheKey, data, ttlMinutes);
    return data;
  } catch (err) {
    const memFallback = memoryCache.get(cacheKey);
    if (memFallback) return memFallback.data as T;

    // If request fails, return cached even if expired as fallback
    if (typeof window !== "undefined") {
      try {
        const fallback = localStorage.getItem(`jolpica_cache_${cacheKey}`);
        if (fallback) {
          return JSON.parse(fallback).data as T;
        }
      } catch {}
    }
    throw err;
  }
}

export const jolpica = {
  /**
   * Get all races for a season (defaults to active season year)
   */
  async getRaces(season: string = DEFAULT_SEASON): Promise<Race[]> {
    const res = await fetchJolpica<JolpicaMRData<any>>(`/${season}.json`, 10);
    return res.MRData.RaceTable?.Races || [];
  },

  /**
   * Get race results for a round
   */
  async getRaceResults(season: string = DEFAULT_SEASON, round: string = "last"): Promise<Race | null> {
    const res = await fetchJolpica<JolpicaMRData<any>>(`/${season}/${round}/results.json`, 2);
    return res.MRData.RaceTable?.Races?.[0] || null;
  },

  /**
   * Get qualifying results for a round
   */
  async getQualifyingResults(season: string = DEFAULT_SEASON, round: string = "last"): Promise<Race | null> {
    const res = await fetchJolpica<JolpicaMRData<any>>(`/${season}/${round}/qualifying.json`, 2);
    return res.MRData.RaceTable?.Races?.[0] || null;
  },

  /**
   * Get driver championship standings
   */
  async getDriverStandings(season: string = DEFAULT_SEASON): Promise<DriverStanding[]> {
    const res = await fetchJolpica<JolpicaMRData<any>>(`/${season}/driverStandings.json`, 2);
    return res.MRData.StandingsTable?.StandingsLists?.[0]?.DriverStandings || [];
  },

  /**
   * Get constructor championship standings
   */
  async getConstructorStandings(season: string = DEFAULT_SEASON): Promise<ConstructorStanding[]> {
    const res = await fetchJolpica<JolpicaMRData<any>>(`/${season}/constructorStandings.json`, 2);
    return res.MRData.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings || [];
  },

  /**
   * Get pit stops for a round
   */
  async getPitStops(season: string = DEFAULT_SEASON, round: string = "last"): Promise<PitStop[]> {
    const res = await fetchJolpica<JolpicaMRData<any>>(`/${season}/${round}/pitstops.json?limit=100`, 5);
    return res.MRData.RaceTable?.Races?.[0]?.PitStops || [];
  },

  /**
   * Get laps for a round
   */
  async getLaps(season: string = DEFAULT_SEASON, round: string = "last", lapNumber?: number): Promise<RaceLap[]> {
    const endpoint = lapNumber
      ? `/${season}/${round}/laps/${lapNumber}.json?limit=100`
      : `/${season}/${round}/laps.json?limit=2000`;
    const res = await fetchJolpica<JolpicaMRData<any>>(endpoint, 5);
    return res.MRData.RaceTable?.Races?.[0]?.Laps || [];
  },

  /**
   * Get driver roster for a season
   */
  async getDrivers(season: string = DEFAULT_SEASON): Promise<Driver[]> {
    const res = await fetchJolpica<JolpicaMRData<any>>(`/${season}/drivers.json?limit=100`, 15);
    return res.MRData.DriverTable?.Drivers || [];
  },
};
