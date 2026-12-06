import {
  GRAND_PRIX_LIST,
  GrandPrixCircuit,
  GrandPrixSessionWindow,
  GrandPrixWeekendInfo,
  getDynamicGrandPrixList,
  getGrandPrixWeekendInfo,
} from "@/lib/grand-prix";
import { PRO_DRIVERS, ProDriver } from "@/lib/drivers";
import { getTeamColor } from "@/lib/utils";
import { ConstructorStanding, DriverStanding, Race, RaceResult, QualifyingResult } from "./types";

const OPENF1_BASE = "https://api.openf1.org/v1";
const JOLPICA_BASE = "https://api.jolpi.ca/ergast/f1";

interface FreeCacheEntry<T> {
  data: T;
  expiresAt: number;
}

const globalForFreeCache = globalThis as unknown as {
  __f1FreeCache?: Map<string, FreeCacheEntry<unknown>>;
  __f1FreeInFlight?: Map<string, Promise<unknown>>;
};

const cacheStore =
  globalForFreeCache.__f1FreeCache ?? (globalForFreeCache.__f1FreeCache = new Map());
const inFlightStore =
  globalForFreeCache.__f1FreeInFlight ?? (globalForFreeCache.__f1FreeInFlight = new Map());

function getCachedValue<T>(key: string): T | null {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cacheStore.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCachedValue<T>(key: string, data: T, ttlSeconds: number) {
  cacheStore.set(key, {
    data,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

async function fetchCachedJson<T>(
  cacheKey: string,
  url: string,
  ttlSeconds: number,
  timeoutMs = 5000,
  fresh = false
): Promise<T> {
  const cached = getCachedValue<T>(cacheKey);
  if (cached !== null) return cached;

  const existing = inFlightStore.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const task = (async () => {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Formula1Telemetry/1.0 (Next.js Application; +https://www.formula1telemetry.com)",
      },
      // Avoid `cache: "no-store"` in ISR Server Components (which forces dynamic SSR per request).
      // Dynamic API routes pass `fresh = true` while public ISR pages cache upstream fetches for 1 hour.
      ...(fresh ? { cache: "no-store" as const } : { next: { revalidate: 3600 } }),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      throw new Error(`Upstream HTTP ${res.status} for ${url}`);
    }

    const json = (await res.json()) as T;
    setCachedValue(cacheKey, json, ttlSeconds);
    return json;
  })();

  inFlightStore.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightStore.delete(cacheKey);
  }
}

export async function fetchJolpicaLive<T>(
  endpoint: string,
  ttlSeconds = 300,
  fresh = false
): Promise<T> {
  const normalized = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  return fetchCachedJson<T>(
    `jolpica:${normalized}`,
    `${JOLPICA_BASE}${normalized}`,
    ttlSeconds,
    5000,
    fresh
  );
}

export async function fetchOpenF1Live<T>(
  endpoint: string,
  ttlSeconds = 120,
  fresh = false
): Promise<T> {
  const normalized = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  return fetchCachedJson<T>(
    `openf1:${normalized}`,
    `${OPENF1_BASE}${normalized}`,
    ttlSeconds,
    5000,
    fresh
  );
}

interface OpenF1SessionRaw {
  session_key: number;
  session_name: string;
  session_type: string;
  date_start: string;
  date_end: string;
  location?: string;
  circuit_short_name?: string;
  country_name?: string;
  year: number;
}

const CIRCUIT_LOCATION_ALIASES: Record<string, string[]> = {
  albert_park: ["melbourne", "albert park", "australia"],
  shanghai: ["shanghai", "china"],
  suzuka: ["suzuka", "japan"],
  miami: ["miami", "miami gardens"],
  villeneuve: ["montreal", "montréal", "canada"],
  monaco: ["monaco", "monte carlo"],
  catalunya: ["barcelona", "catalunya"],
  red_bull_ring: ["spielberg", "austria"],
  silverstone: ["silverstone"],
  spa: ["spa", "spa-francorchamps", "stavelot"],
  hungaroring: ["budapest", "hungaroring", "mogyoród"],
  zandvoort: ["zandvoort"],
  monza: ["monza"],
  madring: ["madrid", "madring"],
  baku: ["baku"],
  sepang: ["sepang", "kuala lumpur"],
  marina_bay: ["singapore", "marina bay"],
  americas: ["austin", "americas"],
  rodriguez: ["mexico city", "ciudad de méxico"],
  interlagos: ["são paulo", "sao paulo", "interlagos"],
  vegas: ["las vegas"],
  losail: ["lusail", "losail", "qatar"],
  yas_marina: ["yas marina", "yas island", "abu dhabi"],
};

function resolveGpIdForOpenF1Session(s: OpenF1SessionRaw): string | null {
  const haystacks = [s.location, s.circuit_short_name, s.country_name]
    .filter(Boolean)
    .map((v) => v!.toLowerCase());

  for (const [gpId, aliases] of Object.entries(CIRCUIT_LOCATION_ALIASES)) {
    if (aliases.some((alias) => haystacks.some((h) => h.includes(alias) || alias.includes(h)))) {
      return gpId;
    }
  }
  return null;
}

/**
 * Fetches 2026 OpenF1 sessions and maps each session to its Grand Prix ID and locality keys.
 */
export async function getOpenF1SessionsByGP(
  year = 2026,
  fresh = false
): Promise<Map<string, GrandPrixSessionWindow[]>> {
  const map = new Map<string, GrandPrixSessionWindow[]>();
  try {
    const sessions = await fetchOpenF1Live<OpenF1SessionRaw[]>(`/sessions?year=${year}`, 90, fresh);
    if (!Array.isArray(sessions)) return map;

    for (const s of sessions) {
      if (!s.date_start || !s.date_end) continue;
      const win: GrandPrixSessionWindow = {
        sessionKey: s.session_key,
        name: s.session_name,
        type: s.session_type,
        dateStart: s.date_start,
        dateEnd: s.date_end,
      };

      const keys = new Set<string>();
      const mappedGpId = resolveGpIdForOpenF1Session(s);
      if (mappedGpId) keys.add(mappedGpId);
      if (s.location) keys.add(s.location.toLowerCase());
      if (s.circuit_short_name) keys.add(s.circuit_short_name.toLowerCase());

      for (const k of keys) {
        const list = map.get(k) || [];
        list.push(win);
        map.set(k, list);
      }
    }
  } catch {
    // Soft fallback when OpenF1 sessions list is temporarily unavailable
  }
  return map;
}

export interface LiveStandingsSnapshot {
  drivers: ProDriver[];
  constructors: Array<{
    position: string;
    id: string;
    name: string;
    points: string;
    wins: string;
    color: string;
  }>;
  source: "jolpica" | "fallback";
}

export const FALLBACK_CONSTRUCTORS_2026 = [
  { position: "1", id: "mercedes", name: "Mercedes", points: "709", wins: "13", color: "#27F4D2" },
  { position: "2", id: "ferrari", name: "Ferrari", points: "531", wins: "2", color: "#E80020" },
  { position: "3", id: "red_bull", name: "Red Bull Racing", points: "456", wins: "4", color: "#3671C6" },
  { position: "4", id: "mclaren", name: "McLaren", points: "456", wins: "3", color: "#FF8000" },
  { position: "5", id: "rb", name: "RB F1 Team", points: "116", wins: "0", color: "#6692FF" },
  { position: "6", id: "alpine", name: "Alpine", points: "87", wins: "0", color: "#FF87BC" },
  { position: "7", id: "haas", name: "Haas F1 Team", points: "31", wins: "0", color: "#B6BABD" },
  { position: "8", id: "audi", name: "Audi", points: "29", wins: "0", color: "#52E252" },
  { position: "9", id: "williams", name: "Williams", points: "16", wins: "0", color: "#64C4FF" },
  { position: "10", id: "aston_martin", name: "Aston Martin", points: "7", wins: "0", color: "#229971" },
  { position: "11", id: "cadillac", name: "Cadillac F1 Team", points: "0", wins: "0", color: "#C8102E" },
];

export function matchDriverProfile(code?: string, familyName?: string, driverId?: string): ProDriver | undefined {
  const c = (code || "").toLowerCase();
  const fam = (familyName || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const did = (driverId || "").toLowerCase();

  return PRO_DRIVERS.find((d) => {
    const localFam = d.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .split(" ")
      .pop();
    return (
      (c && d.code.toLowerCase() === c) ||
      (did && d.id.toLowerCase() === did) ||
      (fam && localFam === fam)
    );
  });
}

export async function getLiveStandingsSnapshot(): Promise<LiveStandingsSnapshot> {
  try {
    const [dData, cData] = await Promise.all([
      fetchJolpicaLive<any>("/current/driverStandings.json", 300),
      fetchJolpicaLive<any>("/current/constructorStandings.json", 300),
    ]);

    const rawDrivers: DriverStanding[] =
      dData?.MRData?.StandingsTable?.StandingsLists?.[0]?.DriverStandings || [];
    const rawConstructors: ConstructorStanding[] =
      cData?.MRData?.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings || [];

    const drivers: ProDriver[] =
      rawDrivers.length > 0
        ? rawDrivers.map((d, idx) => {
            const matched = matchDriverProfile(
              d.Driver.code,
              d.Driver.familyName,
              d.Driver.driverId
            );
            const constructorId =
              d.Constructors?.[0]?.constructorId || matched?.constructorId || "";
            return {
              id: matched?.id || d.Driver.driverId,
              code: d.Driver.code || matched?.code || d.Driver.familyName.slice(0, 3).toUpperCase(),
              name: `${d.Driver.givenName} ${d.Driver.familyName}`,
              number: parseInt(d.Driver.permanentNumber || `${matched?.number || 0}`, 10),
              constructorId,
              constructorName: d.Constructors?.[0]?.name || matched?.constructorName || "Unknown",
              teamColor: getTeamColor(constructorId) || matched?.teamColor || "#71717a",
              country: d.Driver.nationality || matched?.country || "",
              seasonPoints: parseFloat(d.points),
              championshipRank: parseInt(d.position, 10) || idx + 1,
              wins: parseInt(d.wins, 10) || 0,
              speedOffset: matched?.speedOffset ?? 0,
              throttleAggression: matched?.throttleAggression ?? 0.95,
            };
          })
        : PRO_DRIVERS;

    const constructors =
      rawConstructors.length > 0
        ? rawConstructors.map((c) => ({
            position: c.position,
            id: c.Constructor.constructorId,
            name: c.Constructor.name,
            points: c.points,
            wins: c.wins,
            color: getTeamColor(c.Constructor.constructorId),
          }))
        : FALLBACK_CONSTRUCTORS_2026;

    return {
      drivers,
      constructors,
      source: rawDrivers.length > 0 || rawConstructors.length > 0 ? "jolpica" : "fallback",
    };
  } catch {
    return {
      drivers: PRO_DRIVERS,
      constructors: FALLBACK_CONSTRUCTORS_2026,
      source: "fallback",
    };
  }
}

export async function getSeasonRacesEnriched(
  now: Date = new Date(),
  options?: { fresh?: boolean }
): Promise<{
  races: GrandPrixCircuit[];
  liveGP: GrandPrixCircuit | null;
  latestCompletedGP: GrandPrixCircuit | null;
  nextUpcomingGP: GrandPrixCircuit | null;
}> {
  const fresh = options?.fresh ?? false;
  const [scheduleRes, lastResultRes, sessionsByGP] = await Promise.all([
    fetchJolpicaLive<any>("/current.json", 600, fresh).catch(() => null),
    fetchJolpicaLive<any>("/current/last/results.json", 180, fresh).catch(() => null),
    getOpenF1SessionsByGP(2026, fresh),
  ]);

  const scheduleRaces: Race[] = scheduleRes?.MRData?.RaceTable?.Races || [];
  const lastRaceWithResults: Race | undefined = lastResultRes?.MRData?.RaceTable?.Races?.[0];

  // Merge latest Race Results into matching round so completed results reflect immediately
  const mergedLiveRaces = scheduleRaces.map((r) =>
    lastRaceWithResults && lastRaceWithResults.round?.toString() === r.round?.toString()
      ? { ...r, Results: lastRaceWithResults.Results }
      : r
  );
  if (
    lastRaceWithResults &&
    !mergedLiveRaces.some((r) => r.round?.toString() === lastRaceWithResults.round?.toString())
  ) {
    mergedLiveRaces.push(lastRaceWithResults);
  }

  const all = getDynamicGrandPrixList(mergedLiveRaces, now, sessionsByGP).filter(
    (gp) => gp.round > 0
  );

  const liveGP = all.find((gp) => gp.status === "live") || null;
  const completed = all.filter((gp) => gp.status === "completed");
  const latestCompletedGP = completed.length > 0 ? completed[completed.length - 1] : null;
  const nextUpcomingGP = all.find((gp) => gp.status === "upcoming") || null;

  return {
    races: all,
    liveGP,
    latestCompletedGP,
    nextUpcomingGP,
  };
}

export interface RoundSessionDisplay {
  name: string;
  type: string;
  dateStart: string;
  dateEnd?: string;
  status: "completed" | "live" | "upcoming";
}

export interface RoundLiveDetails {
  gp: GrandPrixCircuit;
  weekendInfo: GrandPrixWeekendInfo;
  sessions: RoundSessionDisplay[];
  raceResults: RaceResult[];
  qualifyingResults: QualifyingResult[];
  effectiveResult?: GrandPrixCircuit["result"];
}

function buildFallbackSessions(
  gp: GrandPrixCircuit,
  jolpicaRace?: any
): GrandPrixSessionWindow[] {
  const raceStart = `${gp.date}T${gp.time || jolpicaRace?.time || "14:00:00Z"}`;
  const raceEnd = new Date(new Date(raceStart).getTime() + 2 * 60 * 60 * 1000).toISOString();

  const out: GrandPrixSessionWindow[] = [];
  if (jolpicaRace?.FirstPractice?.date) {
    const start = `${jolpicaRace.FirstPractice.date}T${jolpicaRace.FirstPractice.time || "10:30:00Z"}`;
    out.push({
      name: "Practice 1",
      type: "Practice",
      dateStart: start,
      dateEnd: new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString(),
    });
  }
  if (jolpicaRace?.SecondPractice?.date) {
    const start = `${jolpicaRace.SecondPractice.date}T${jolpicaRace.SecondPractice.time || "14:00:00Z"}`;
    out.push({
      name: "Practice 2",
      type: "Practice",
      dateStart: start,
      dateEnd: new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString(),
    });
  }
  if (jolpicaRace?.ThirdPractice?.date) {
    const start = `${jolpicaRace.ThirdPractice.date}T${jolpicaRace.ThirdPractice.time || "10:30:00Z"}`;
    out.push({
      name: "Practice 3",
      type: "Practice",
      dateStart: start,
      dateEnd: new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString(),
    });
  }
  if (jolpicaRace?.Sprint?.date) {
    const start = `${jolpicaRace.Sprint.date}T${jolpicaRace.Sprint.time || "11:00:00Z"}`;
    out.push({
      name: "Sprint",
      type: "Race",
      dateStart: start,
      dateEnd: new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString(),
    });
  }
  if (jolpicaRace?.Qualifying?.date) {
    const start = `${jolpicaRace.Qualifying.date}T${jolpicaRace.Qualifying.time || "14:00:00Z"}`;
    out.push({
      name: "Qualifying",
      type: "Qualifying",
      dateStart: start,
      dateEnd: new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString(),
    });
  }
  out.push({
    name: "Race",
    type: "Race",
    dateStart: raceStart,
    dateEnd: raceEnd,
  });
  return out;
}

export async function getRoundLiveDetails(
  gp: GrandPrixCircuit,
  now: Date = new Date(),
  options?: { fresh?: boolean }
): Promise<RoundLiveDetails> {
  const fresh = options?.fresh ?? false;
  const [raceResData, qualiResData, scheduleData, sessionsByGP] = await Promise.all([
    fetchJolpicaLive<any>(`/current/${gp.round}/results.json`, 180, fresh).catch(() => null),
    fetchJolpicaLive<any>(`/current/${gp.round}/qualifying.json`, 180, fresh).catch(() => null),
    fetchJolpicaLive<any>("/current.json", 600, fresh).catch(() => null),
    getOpenF1SessionsByGP(2026, fresh),
  ]);

  const scheduleRaces: any[] = scheduleData?.MRData?.RaceTable?.Races || [];
  const jolpicaMatch = scheduleRaces.find((r) => r.round?.toString() === gp.round.toString());

  const openf1Sessions =
    sessionsByGP.get(gp.id.toLowerCase()) ||
    sessionsByGP.get((gp.locality || gp.country).toLowerCase()) ||
    [];

  const rawWindows =
    openf1Sessions.length > 0 ? openf1Sessions : buildFallbackSessions(gp, jolpicaMatch);

  const nowMs = now.getTime();
  const sessions: RoundSessionDisplay[] = [...rawWindows]
    .sort((a, b) => new Date(a.dateStart).getTime() - new Date(b.dateStart).getTime())
    .map((s) => {
      const sStart = new Date(s.dateStart).getTime();
      const sEnd = new Date(s.dateEnd).getTime();
      const status: RoundSessionDisplay["status"] =
        nowMs > sEnd ? "completed" : nowMs >= sStart ? "live" : "upcoming";
      return {
        name: s.name,
        type: s.type,
        dateStart: s.dateStart,
        dateEnd: s.dateEnd,
        status,
      };
    });

  const raceResults: RaceResult[] =
    raceResData?.MRData?.RaceTable?.Races?.[0]?.Results || [];
  const qualifyingResults: QualifyingResult[] =
    qualiResData?.MRData?.RaceTable?.Races?.[0]?.QualifyingResults || [];

  let effectiveResult = gp.result;
  if (raceResults.length > 0) {
    const p1 = raceResults[0];
    const p2 = raceResults[1];
    const p3 = raceResults[2];
    const fl = raceResults.find((r) => r.FastestLap?.rank === "1");
    effectiveResult = {
      winner: `${p1.Driver.givenName} ${p1.Driver.familyName}`,
      team: p1.Constructor.name,
      winningTime: p1.Time?.time || "Finished",
      p2: p2
        ? `${p2.Driver.givenName} ${p2.Driver.familyName} (${p2.Constructor.name})`
        : gp.result?.p2 || "Official Classification",
      p3: p3
        ? `${p3.Driver.givenName} ${p3.Driver.familyName} (${p3.Constructor.name})`
        : gp.result?.p3 || "Official Classification",
      fastestLap: fl
        ? `${fl.Driver.givenName} ${fl.Driver.familyName} (${fl.FastestLap?.Time?.time || ""})`
        : gp.result?.fastestLap || "Recorded",
    };
  }

  const effectiveTime = gp.time || jolpicaMatch?.time;
  const weekendInfo = getGrandPrixWeekendInfo(
    {
      date: gp.date,
      time: effectiveTime,
      result: effectiveResult,
      status: gp.status,
      weekendSessions: rawWindows,
      firstPracticeDate: jolpicaMatch?.FirstPractice?.date,
      firstPracticeTime: jolpicaMatch?.FirstPractice?.time,
    },
    now
  );

  return {
    gp: {
      ...gp,
      time: effectiveTime,
      status: weekendInfo.status,
      weekendInfo,
      result: effectiveResult,
    },
    weekendInfo,
    sessions,
    raceResults,
    qualifyingResults,
    effectiveResult,
  };
}
