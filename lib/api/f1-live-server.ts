import {
  GrandPrixCircuit,
  GrandPrixSessionWindow,
  GrandPrixWeekendInfo,
  getDynamicGrandPrixList,
  getGrandPrixWeekendInfo,
} from "@/lib/grand-prix";
import { PRO_DRIVERS, ProDriver } from "@/lib/drivers";
import { SEASON_YEAR } from "@/lib/season";
import { getTeamColor } from "@/lib/utils";
import { ConstructorStanding, DriverStanding, Race, RaceResult, QualifyingResult } from "./types";

const OPENF1_BASE = "https://api.openf1.org/v1";
const JOLPICA_BASE = "https://api.jolpi.ca/ergast/f1";

interface FreeCacheEntry<T> {
  data: T;
  fetchedAt: number;
  expiresAt: number;
  staleUntil: number;
}

const globalForFreeCache = globalThis as unknown as {
  __f1FreeCache?: Map<string, FreeCacheEntry<unknown>>;
  __f1FreeInFlight?: Map<string, Promise<unknown>>;
  __f1FreeQueues?: Record<string, { queue: Promise<void>; lastAt: number }>;
};

const cacheStore =
  globalForFreeCache.__f1FreeCache ?? (globalForFreeCache.__f1FreeCache = new Map());
const inFlightStore =
  globalForFreeCache.__f1FreeInFlight ?? (globalForFreeCache.__f1FreeInFlight = new Map());
const laneQueues =
  globalForFreeCache.__f1FreeQueues ?? (globalForFreeCache.__f1FreeQueues = {});

function pauseMs(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function scheduleLaneSlot<T>(lane: "openf1" | "jolpica", minGapMs: number, fn: () => Promise<T>): Promise<T> {
  const state = laneQueues[lane] || (laneQueues[lane] = { queue: Promise.resolve(), lastAt: 0 });
  const prev = state.queue;
  let release!: () => void;
  state.queue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await prev;
  const wait = Math.max(0, minGapMs - (Date.now() - state.lastAt));
  if (wait > 0) await pauseMs(wait);
  state.lastAt = Date.now();
  release();
  return fn();
}

function getCachedEntry<T>(key: string): FreeCacheEntry<T> | null {
  const entry = cacheStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.staleUntil) {
    cacheStore.delete(key);
    return null;
  }
  return entry as FreeCacheEntry<T>;
}

function setCachedValue<T>(key: string, data: T, ttlSeconds: number) {
  const now = Date.now();
  cacheStore.set(key, {
    data,
    fetchedAt: now,
    expiresAt: now + ttlSeconds * 1000,
    staleUntil: now + 12 * 3600 * 1000,
  });
}

async function fetchCachedJson<T>(
  cacheKey: string,
  url: string,
  ttlSeconds: number,
  timeoutMs = 5000,
  fresh = false
): Promise<T> {
  const existingEntry = getCachedEntry<T>(cacheKey);
  if (existingEntry) {
    const isFreshEnough = fresh
      ? Date.now() - existingEntry.fetchedAt < 20_000
      : Date.now() <= existingEntry.expiresAt;
    if (isFreshEnough) {
      return existingEntry.data;
    }
  }

  const inflightKey = cacheKey;
  const existing = inFlightStore.get(inflightKey);
  if (existing) return existing as Promise<T>;

  const lane: "openf1" | "jolpica" = url.includes("openf1.org") ? "openf1" : "jolpica";
  const minGapMs = lane === "openf1" ? 380 : 420;

  const task = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await scheduleLaneSlot(lane, minGapMs, () =>
          fetch(url, {
            headers: {
              Accept: "application/json",
              "User-Agent": "Formula1Telemetry/1.0 (Next.js Application; +https://www.formula1telemetry.com)",
            },
            ...(fresh
              ? { cache: "no-store" as const }
              : { next: { revalidate: Math.max(60, Math.min(ttlSeconds, 300)) } }),
            signal: AbortSignal.timeout(timeoutMs),
          })
        );

        if ((res.status === 429 || res.status === 403) && attempt === 0) {
          await pauseMs(600);
          continue;
        }

        if (!res.ok) {
          throw new Error(`Upstream HTTP ${res.status} for ${url}`);
        }

        const json = (await res.json()) as T;
        setCachedValue(cacheKey, json, ttlSeconds);
        return json;
      } catch (err) {
        lastError = err;
      }
    }

    if (existingEntry) {
      return existingEntry.data;
    }
    throw lastError;
  })();

  inFlightStore.set(inflightKey, task);
  try {
    return await task;
  } finally {
    inFlightStore.delete(inflightKey);
  }
}

export async function fetchJolpicaLive<T>(
  endpoint: string,
  ttlSeconds = 120,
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
  ttlSeconds = 90,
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
  meeting_key?: number;
  session_name: string;
  session_type: string;
  date_start: string;
  date_end: string;
  location?: string;
  circuit_short_name?: string;
  country_name?: string;
  year: number;
  is_cancelled?: boolean;
}

const CIRCUIT_LOCATION_ALIASES: Record<string, string[]> = {
  sakhir: ["sakhir", "bahrain"],
  jeddah: ["jeddah", "saudi arabia"],
  albert_park: ["melbourne", "albert park", "australia"],
  shanghai: ["shanghai", "china"],
  suzuka: ["suzuka", "japan"],
  miami: ["miami", "miami gardens"],
  villeneuve: ["montreal", "montréal", "canada"],
  monaco: ["monaco", "monte carlo"],
  portimao: ["portimao", "portimão", "algarve", "portugal"],
  catalunya: ["barcelona", "catalunya"],
  red_bull_ring: ["spielberg", "austria"],
  silverstone: ["silverstone"],
  spa: ["spa", "spa-francorchamps", "stavelot"],
  hungaroring: ["budapest", "hungaroring", "mogyoród"],
  zandvoort: ["zandvoort"],
  monza: ["monza"],
  madring: ["madrid", "madring"],
  baku: ["baku"],
  istanbul: ["istanbul", "turkey", "türkiye"],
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
 * Fetches OpenF1 sessions for a given season (defaults to SEASON_YEAR) and maps each GP meeting
 * to its Grand Prix ID and locality keys, filtering out non-GP pre-season test days.
 */
export async function getOpenF1SessionsByGP(
  year = SEASON_YEAR,
  fresh = false
): Promise<Map<string, GrandPrixSessionWindow[]>> {
  const map = new Map<string, GrandPrixSessionWindow[]>();
  try {
    const sessions = await fetchOpenF1Live<OpenF1SessionRaw[]>(`/sessions?year=${year}`, 90, fresh);
    if (!Array.isArray(sessions)) return map;

    // Group by meeting_key so pre-season test meetings (Day 1..4 without Race/Qualifying) are excluded
    const byMeeting = new Map<number, OpenF1SessionRaw[]>();
    for (const s of sessions) {
      if (s.is_cancelled || !s.date_start || !s.date_end) continue;
      const mk = s.meeting_key ?? s.session_key;
      const arr = byMeeting.get(mk) || [];
      arr.push(s);
      byMeeting.set(mk, arr);
    }

    for (const meetingSessions of byMeeting.values()) {
      const hasCompetitiveSession = meetingSessions.some((s) =>
        /^(race|qualifying|sprint|practice 1)$/i.test(s.session_name.trim())
      );
      if (!hasCompetitiveSession) continue;

      const rep = meetingSessions.find((s) => /^race$/i.test(s.session_name.trim())) || meetingSessions[0];
      const mappedGpId = resolveGpIdForOpenF1Session(rep);

      for (const s of meetingSessions) {
        if (/^day\s+\d+$/i.test(s.session_name.trim())) continue;
        const win: GrandPrixSessionWindow = {
          sessionKey: s.session_key,
          name: s.session_name,
          type: s.session_type,
          dateStart: s.date_start,
          dateEnd: s.date_end,
        };

        const keys = new Set<string>();
        if (mappedGpId) keys.add(mappedGpId);
        if (s.location) keys.add(s.location.toLowerCase());
        if (s.circuit_short_name) keys.add(s.circuit_short_name.toLowerCase());

        for (const k of keys) {
          const list = map.get(k) || [];
          list.push(win);
          map.set(k, list);
        }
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

export const FALLBACK_CONSTRUCTORS_2027 = [
  { position: "1", id: "mercedes", name: "Mercedes", points: "0", wins: "0", color: "#27F4D2" },
  { position: "2", id: "ferrari", name: "Ferrari", points: "0", wins: "0", color: "#E80020" },
  { position: "3", id: "red_bull", name: "Red Bull Racing", points: "0", wins: "0", color: "#3671C6" },
  { position: "4", id: "mclaren", name: "McLaren", points: "0", wins: "0", color: "#FF8000" },
  { position: "5", id: "rb", name: "RB F1 Team", points: "0", wins: "0", color: "#6692FF" },
  { position: "6", id: "alpine", name: "Alpine", points: "0", wins: "0", color: "#FF87BC" },
  { position: "7", id: "haas", name: "Haas F1 Team", points: "0", wins: "0", color: "#B6BABD" },
  { position: "8", id: "audi", name: "Audi", points: "0", wins: "0", color: "#F50537" },
  { position: "9", id: "williams", name: "Williams", points: "0", wins: "0", color: "#64C4FF" },
  { position: "10", id: "aston_martin", name: "Aston Martin", points: "0", wins: "0", color: "#229971" },
  { position: "11", id: "cadillac", name: "Cadillac F1 Team", points: "0", wins: "0", color: "#D4AF37" },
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

export async function getLiveStandingsSnapshot(
  options?: { fresh?: boolean }
): Promise<LiveStandingsSnapshot> {
  const fresh = options?.fresh ?? false;
  try {
    const [dData, cData] = await Promise.all([
      fetchJolpicaLive<any>(`/${SEASON_YEAR}/driverStandings.json`, 60, fresh),
      fetchJolpicaLive<any>(`/${SEASON_YEAR}/constructorStandings.json`, 60, fresh),
    ]);

    const dSeason = Number(dData?.MRData?.StandingsTable?.season || SEASON_YEAR);
    const cSeason = Number(cData?.MRData?.StandingsTable?.season || SEASON_YEAR);

    const rawDrivers: DriverStanding[] =
      dSeason === SEASON_YEAR
        ? dData?.MRData?.StandingsTable?.StandingsLists?.[0]?.DriverStandings || []
        : [];
    const rawConstructors: ConstructorStanding[] =
      cSeason === SEASON_YEAR
        ? cData?.MRData?.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings || []
        : [];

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
        : FALLBACK_CONSTRUCTORS_2027;

    return {
      drivers,
      constructors,
      source: rawDrivers.length > 0 || rawConstructors.length > 0 ? "jolpica" : "fallback",
    };
  } catch {
    return {
      drivers: PRO_DRIVERS,
      constructors: FALLBACK_CONSTRUCTORS_2027,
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
  scheduleRaces: Race[];
  sessionsByGP: Map<string, GrandPrixSessionWindow[]>;
}> {
  const fresh = options?.fresh ?? false;
  const [scheduleRes, allResultsRes, lastResultRes, sessionsByGP] = await Promise.all([
    fetchJolpicaLive<any>(`/${SEASON_YEAR}.json`, 300, fresh).catch(() => null),
    fetchJolpicaLive<any>(`/${SEASON_YEAR}/results.json?limit=1000`, 60, fresh).catch(() => null),
    fetchJolpicaLive<any>(`/${SEASON_YEAR}/last/results.json`, 60, fresh).catch(() => null),
    getOpenF1SessionsByGP(SEASON_YEAR, fresh),
  ]);

  const scheduleRaces: Race[] =
    Number(scheduleRes?.MRData?.RaceTable?.season || SEASON_YEAR) === SEASON_YEAR
      ? scheduleRes?.MRData?.RaceTable?.Races || []
      : [];
  const allSeasonResults: Race[] =
    Number(allResultsRes?.MRData?.RaceTable?.season || SEASON_YEAR) === SEASON_YEAR
      ? allResultsRes?.MRData?.RaceTable?.Races || []
      : [];
  const lastRaceWithResults: Race | undefined =
    Number(lastResultRes?.MRData?.RaceTable?.season || SEASON_YEAR) === SEASON_YEAR
      ? lastResultRes?.MRData?.RaceTable?.Races?.[0]
      : undefined;

  const resultsByRound = new Map<string, Race>();
  for (const r of allSeasonResults) {
    if (r?.round && Array.isArray(r.Results) && r.Results.length > 0) {
      resultsByRound.set(r.round.toString(), r);
    }
  }
  if (lastRaceWithResults?.round && Array.isArray(lastRaceWithResults.Results) && lastRaceWithResults.Results.length > 0) {
    resultsByRound.set(lastRaceWithResults.round.toString(), lastRaceWithResults);
  }

  // Merge all completed Race Results into matching rounds so earlier winners never disappear
  const mergedLiveRaces: Race[] = scheduleRaces.map((r) => {
    const resMatch = r.round ? resultsByRound.get(r.round.toString()) : undefined;
    return resMatch ? { ...r, Results: resMatch.Results } : r;
  });
  for (const [roundKey, resRace] of resultsByRound.entries()) {
    if (!mergedLiveRaces.some((r) => r.round?.toString() === roundKey)) {
      mergedLiveRaces.push(resRace);
    }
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
    scheduleRaces,
    sessionsByGP,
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
  const raceStartMs = new Date(raceStart).getTime();
  const raceEnd = new Date(raceStartMs + 2 * 60 * 60 * 1000).toISOString();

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

  // If Jolpica did not provide session windows yet, derive the standard 5-session weekend structure
  if (out.length === 0 && !Number.isNaN(raceStartMs)) {
    const H = 60 * 60 * 1000;
    const fp1Start = raceStartMs - 51.5 * H;
    out.push({
      name: "Practice 1",
      type: "Practice",
      dateStart: new Date(fp1Start).toISOString(),
      dateEnd: new Date(fp1Start + H).toISOString(),
    });
    if (gp.sprintWeekend) {
      const sqStart = raceStartMs - 47.5 * H;
      const spStart = raceStartMs - 27 * H;
      const qStart = raceStartMs - 23 * H;
      out.push(
        {
          name: "Sprint Qualifying",
          type: "Qualifying",
          dateStart: new Date(sqStart).toISOString(),
          dateEnd: new Date(sqStart + 44 * 60 * 1000).toISOString(),
        },
        {
          name: "Sprint",
          type: "Race",
          dateStart: new Date(spStart).toISOString(),
          dateEnd: new Date(spStart + H).toISOString(),
        },
        {
          name: "Qualifying",
          type: "Qualifying",
          dateStart: new Date(qStart).toISOString(),
          dateEnd: new Date(qStart + H).toISOString(),
        }
      );
    } else {
      const fp2Start = raceStartMs - 48 * H;
      const fp3Start = raceStartMs - 27.5 * H;
      const qStart = raceStartMs - 24 * H;
      out.push(
        {
          name: "Practice 2",
          type: "Practice",
          dateStart: new Date(fp2Start).toISOString(),
          dateEnd: new Date(fp2Start + H).toISOString(),
        },
        {
          name: "Practice 3",
          type: "Practice",
          dateStart: new Date(fp3Start).toISOString(),
          dateEnd: new Date(fp3Start + H).toISOString(),
        },
        {
          name: "Qualifying",
          type: "Qualifying",
          dateStart: new Date(qStart).toISOString(),
          dateEnd: new Date(qStart + H).toISOString(),
        }
      );
    }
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
  options?: {
    fresh?: boolean;
    preloadedScheduleRaces?: Race[];
    preloadedSessionsByGP?: Map<string, GrandPrixSessionWindow[]>;
  }
): Promise<RoundLiveDetails> {
  const fresh = options?.fresh ?? false;
  const seasonYear = new Date(`${gp.date}T12:00:00Z`).getFullYear() || SEASON_YEAR;
  const gpCenterMs = new Date(`${gp.date}T12:00:00Z`).getTime();
  const weekendWindowReached =
    !Number.isNaN(gpCenterMs) && now.getTime() >= gpCenterMs - 3.5 * 24 * 60 * 60 * 1000;

  const [raceResData, qualiResData, scheduleData, fetchedSessionsByGP] = await Promise.all([
    weekendWindowReached
      ? fetchJolpicaLive<any>(`/${seasonYear}/${gp.round}/results.json`, 60, fresh).catch(() => null)
      : Promise.resolve(null),
    weekendWindowReached
      ? fetchJolpicaLive<any>(`/${seasonYear}/${gp.round}/qualifying.json`, 60, fresh).catch(() => null)
      : Promise.resolve(null),
    options?.preloadedScheduleRaces
      ? Promise.resolve(null)
      : fetchJolpicaLive<any>(`/${seasonYear}.json`, 300, fresh).catch(() => null),
    options?.preloadedSessionsByGP
      ? Promise.resolve(options.preloadedSessionsByGP)
      : getOpenF1SessionsByGP(seasonYear, fresh),
  ]);

  const scheduleRaces: any[] =
    options?.preloadedScheduleRaces || scheduleData?.MRData?.RaceTable?.Races || [];
  const sessionsByGP = fetchedSessionsByGP;
  const jolpicaMatch = scheduleRaces.find(
    (r) =>
      r.round?.toString() === gp.round.toString() &&
      (!r.season || Number(r.season) === seasonYear)
  );

  const rawOpenF1Sessions =
    sessionsByGP.get(gp.id.toLowerCase()) ||
    sessionsByGP.get((gp.locality || gp.country).toLowerCase()) ||
    [];

  const openf1Sessions = rawOpenF1Sessions.filter((s) => {
    const ms = new Date(s.dateStart).getTime();
    return Math.abs(ms - gpCenterMs) <= 6 * 24 * 60 * 60 * 1000;
  });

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
    Number(raceResData?.MRData?.RaceTable?.season || seasonYear) === seasonYear
      ? raceResData?.MRData?.RaceTable?.Races?.[0]?.Results || []
      : [];
  const qualifyingResults: QualifyingResult[] =
    Number(qualiResData?.MRData?.RaceTable?.season || seasonYear) === seasonYear
      ? qualiResData?.MRData?.RaceTable?.Races?.[0]?.QualifyingResults || []
      : [];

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

  const raceWin = rawWindows.find((s) => s.name.toLowerCase() === "race");
  const effectiveDate =
    jolpicaMatch?.date ||
    (raceWin?.dateStart ? raceWin.dateStart.slice(0, 10) : gp.date);
  const effectiveTime =
    jolpicaMatch?.time ||
    (raceWin?.dateStart && raceWin.dateStart.length >= 19 ? `${raceWin.dateStart.slice(11, 19)}Z` : gp.time);

  const weekendInfo = getGrandPrixWeekendInfo(
    {
      date: effectiveDate,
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
      date: effectiveDate,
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
