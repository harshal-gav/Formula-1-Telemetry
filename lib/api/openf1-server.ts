import fs from "fs";
import path from "path";
import crypto from "crypto";
import { GRAND_PRIX_LIST, GrandPrixCircuit } from "@/lib/grand-prix";
import { PRO_DRIVERS } from "@/lib/drivers";
import { SEASON_YEAR } from "@/lib/season";
import {
  getMultiviewerTrackMapForGP,
  getSignalRLiveSessionPayload,
  getSignalRLiveTimingPayload,
} from "./f1-signalr-live";
import {
  OpenF1CarData,
  OpenF1Lap,
  OpenF1Session,
  OpenF1Stint,
  OpenF1Weather,
} from "./types";
import {
  AvailableSessionOption,
  LiveTimingFrame,
  LiveTimingRow,
  NormalizedLap,
  NormalizedStint,
  PitStopItem,
  ProLiveTimingPayload,
  ProSessionPayload,
  ProTracePayload,
  QualifyingGridEntry,
  RaceControlItem,
  RaceResultEntry,
  ReplayFrame,
  ReplayFrameRow,
  SectorStatus,
  SegmentColor,
  SessionDriverInfo,
  SessionWeatherSummary,
  TeamRadioItem,
  TraceDriverMeta,
  TracePoint,
  TrackMapData,
  TrackMapPoint,
} from "./telemetry-types";

const OPENF1_BASE = "https://api.openf1.org/v1";
const JOLPICA_BASE = "https://api.jolpi.ca/ergast/f1";

interface OpenF1DriverRaw {
  driver_number: number;
  broadcast_name?: string;
  full_name?: string;
  name_acronym?: string;
  team_name?: string;
  team_colour?: string;
  first_name?: string;
  last_name?: string;
}

// ============================================================================
// Persistent globalThis + /tmp disk cache + 2-slot OpenF1 rate limiter
// ============================================================================

const DISK_CACHE_DIR = "/tmp/f1-openf1-cache";

type CacheEntry = { data: unknown; expiry: number };

const globalForCache = globalThis as unknown as {
  __f1CacheStore?: Map<string, CacheEntry>;
  __f1InFlight?: Map<string, Promise<unknown>>;
  __f1LastCallAt?: number;
  __f1Queue?: Promise<void>;
};

const cacheStore =
  globalForCache.__f1CacheStore ||
  (globalForCache.__f1CacheStore = new Map<string, CacheEntry>());
const inFlightRequests =
  globalForCache.__f1InFlight ||
  (globalForCache.__f1InFlight = new Map<string, Promise<unknown>>());

const OPENF1_MIN_GAP_MS = 230;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getDiskCachePath(key: string): string {
  const hash = crypto.createHash("sha1").update(key).digest("hex");
  return path.join(DISK_CACHE_DIR, `${hash}.json`);
}

function getCached<T>(key: string): T | null {
  const entry = cacheStore.get(key);
  if (entry) {
    if (Date.now() <= entry.expiry) {
      return entry.data as T;
    }
    cacheStore.delete(key);
  }

  try {
    const filePath = getDiskCachePath(key);
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as CacheEntry;
      if (Date.now() <= parsed.expiry) {
        cacheStore.set(key, parsed);
        return parsed.data as T;
      }
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore disk cache read errors
  }

  return null;
}

function setCached<T>(key: string, data: T, ttlSeconds: number) {
  const entry: CacheEntry = {
    data,
    expiry: Date.now() + ttlSeconds * 1000,
  };
  cacheStore.set(key, entry);

  // Persist completed historical caches (>= 30 min TTL) across dev reloads / warm lambdas
  if (ttlSeconds >= 1800) {
    try {
      if (!fs.existsSync(DISK_CACHE_DIR)) {
        fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
      }
      fs.writeFileSync(getDiskCachePath(key), JSON.stringify(entry));
    } catch {
      // Ignore read-only filesystem errors
    }
  }
}

async function scheduleOpenF1Slot<T>(fn: () => Promise<T>): Promise<T> {
  const prev = globalForCache.__f1Queue || Promise.resolve();
  let releaseGate!: () => void;
  const gate = new Promise<void>((resolve) => {
    releaseGate = resolve;
  });
  globalForCache.__f1Queue = prev.then(() => gate);

  await prev;
  const lastAt = globalForCache.__f1LastCallAt || 0;
  const waitMs = Math.max(0, OPENF1_MIN_GAP_MS - (Date.now() - lastAt));
  if (waitMs > 0) await sleep(waitMs);
  globalForCache.__f1LastCallAt = Date.now();
  releaseGate();

  return fn();
}

async function fetchOpenF1Server<T>(endpoint: string, ttlSeconds = 3600): Promise<T> {
  const cacheKey = `openf1:${endpoint}`;
  const cached = getCached<T>(cacheKey);
  if (cached !== null) return cached;

  const existing = inFlightRequests.get(cacheKey);
  if (existing) return existing as Promise<T>;

  const task = (async () => {
    const url = `${OPENF1_BASE}${endpoint}`;
    let attempt = 0;
    while (attempt < 3) {
      const res = await scheduleOpenF1Slot(() =>
        fetch(url, {
          headers: {
            Accept: "application/json",
            "User-Agent": "Formula1Telemetry/1.0 (+https://www.formula1telemetry.com)",
          },
          cache: "no-store",
          signal: AbortSignal.timeout(9000),
        })
      );

      if (res.status === 429) {
        attempt++;
        await sleep(550 * attempt);
        continue;
      }
      if (!res.ok) {
        throw new Error(`OpenF1 HTTP ${res.status} for ${endpoint}`);
      }
      const json = (await res.json()) as T;
      setCached(cacheKey, json, ttlSeconds);
      return json;
    }
    throw new Error(`OpenF1 429 rate limit persisted for ${endpoint}`);
  })();

  inFlightRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

async function fetchJolpicaServer<T>(endpoint: string, ttlSeconds = 1800): Promise<T | null> {
  const cacheKey = `jolpica:${endpoint}`;
  const cached = getCached<T>(cacheKey);
  if (cached !== null) return cached;

  const existing = inFlightRequests.get(cacheKey);
  if (existing) return existing as Promise<T | null>;

  const task = (async () => {
    try {
      const res = await fetch(`${JOLPICA_BASE}${endpoint}`, {
        headers: {
          Accept: "application/json",
          "User-Agent": "Formula1Telemetry/1.0 (+https://www.formula1telemetry.com)",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(1800),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as T;
      setCached(cacheKey, data, ttlSeconds);
      return data;
    } catch {
      return null;
    }
  })();

  inFlightRequests.set(cacheKey, task);
  try {
    return await task;
  } finally {
    inFlightRequests.delete(cacheKey);
  }
}

// ============================================================================
// Formatting & Driver Helpers
// ============================================================================

export function formatLapTimeSec(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds <= 0) return "--:--.---";
  const mins = Math.floor(seconds / 60);
  const remSec = (seconds % 60).toFixed(3);
  return `${mins}:${remSec.padStart(6, "0")}`;
}

export function parseLapTimeStr(str?: string | null): number | null {
  if (!str) return null;
  const parts = str.trim().split(":");
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (Number.isFinite(mins) && Number.isFinite(secs)) return mins * 60 + secs;
  }
  const num = Number(str);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function normalizeTeamColor(hex?: string | null, teamName?: string): string {
  if (hex && /^[0-9a-fA-F]{6}$/.test(hex.replace(/^#/, ""))) {
    return `#${hex.replace(/^#/, "").toUpperCase()}`;
  }
  const t = (teamName || "").toLowerCase();
  if (t.includes("mclaren")) return "#F47600";
  if (t.includes("mercedes")) return "#00D7B6";
  if (t.includes("ferrari")) return "#ED1131";
  if (t.includes("red bull")) return "#4781D7";
  if (t.includes("racing bulls") || t.includes("rb")) return "#6C98FF";
  if (t.includes("aston")) return "#229971";
  if (t.includes("alpine")) return "#00A1E8";
  if (t.includes("williams")) return "#1868DB";
  if (t.includes("haas")) return "#9C9FA2";
  if (t.includes("audi") || t.includes("sauber")) return "#F50537";
  if (t.includes("cadillac")) return "#D4AF37";
  return "#A1A1AA";
}

function toTitleCaseName(fullName?: string, first?: string, last?: string): string {
  if (first && last) return `${first} ${last}`;
  if (!fullName) return "Driver";
  return fullName
    .toLowerCase()
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

// Circuit matching aliases between GrandPrixCircuit and OpenF1 sessions
const CIRCUIT_ALIASES: Record<string, string[]> = {
  sakhir: ["sakhir", "bahrain"],
  jeddah: ["jeddah"],
  albert_park: ["melbourne", "albert park"],
  shanghai: ["shanghai"],
  suzuka: ["suzuka"],
  miami: ["miami", "miami gardens"],
  villeneuve: ["montreal", "montréal"],
  monaco: ["monaco", "monte carlo"],
  portimao: ["portimao", "portimão", "algarve"],
  catalunya: ["barcelona", "catalunya", "montmelo"],
  red_bull_ring: ["spielberg", "austria"],
  silverstone: ["silverstone"],
  spa: ["spa", "spa-francorchamps"],
  hungaroring: ["hungaroring", "budapest"],
  zandvoort: ["zandvoort"],
  monza: ["monza"],
  madring: ["madrid", "madring"],
  baku: ["baku"],
  istanbul: ["istanbul"],
  sepang: ["kuala lumpur", "sepang"],
  marina_bay: ["singapore", "marina bay"],
  americas: ["austin", "americas"],
  rodriguez: ["mexico city", "rodriguez"],
  interlagos: ["interlagos", "são paulo", "sao paulo"],
  vegas: ["las vegas"],
  losail: ["lusail", "losail", "qatar"],
  yas_marina: ["yas marina", "abu dhabi"],
};

function findGP(gpId: string, roundParam?: number): GrandPrixCircuit {
  const byId = GRAND_PRIX_LIST.find((g) => g.id === gpId);
  if (byId) return byId;
  if (roundParam) {
    const byRound = GRAND_PRIX_LIST.find((g) => g.round === roundParam);
    if (byRound) return byRound;
  }
  return GRAND_PRIX_LIST[0];
}

function resolveMeetingSessions(gp: GrandPrixCircuit, yearSessions: OpenF1Session[]): OpenF1Session[] {
  const gpRaceSessions = yearSessions.filter(
    (s) => !s.is_cancelled && /^Race$/i.test(s.session_name)
  );

  // 1. Primary match: Race date within ±1 day of gp.date
  const gpTime = Date.parse(`${gp.date}T12:00:00Z`);
  if (!Number.isNaN(gpTime)) {
    const dateMatch = gpRaceSessions.find((s) => {
      const sTime = Date.parse(s.date_start);
      return Math.abs(sTime - gpTime) < 36 * 60 * 60 * 1000;
    });
    if (dateMatch) {
      return yearSessions.filter((s) => s.meeting_key === dateMatch.meeting_key && !s.is_cancelled);
    }
  }

  // 2. Fallback: match by circuit / locality aliases
  const aliases = CIRCUIT_ALIASES[gp.id] || [gp.locality?.toLowerCase() || gp.id];
  const aliasRace = gpRaceSessions.find((s) => {
    const hay = `${s.location} ${s.circuit_short_name} ${s.country_name}`.toLowerCase();
    return aliases.some((a) => hay.includes(a));
  });
  if (aliasRace) {
    return yearSessions.filter((s) => s.meeting_key === aliasRace.meeting_key && !s.is_cancelled);
  }

  return [];
}

function getSessionPriorityScore(sessionName: string): number {
  const lower = sessionName.toLowerCase();
  if (lower === "race") return 100;
  if (lower === "qualifying") return 80;
  if (lower === "sprint") return 70;
  if (lower === "sprint qualifying" || lower === "sprint shootout") return 60;
  if (lower === "practice 3") return 40;
  if (lower === "practice 2") return 30;
  if (lower === "practice 1") return 20;
  return 10;
}

// ============================================================================
// Build Deterministic Lap-by-Lap Replay Frames from Real Laps & Stints
// ============================================================================

function buildReplayFrames(
  drivers: SessionDriverInfo[],
  laps: NormalizedLap[],
  stints: NormalizedStint[],
  isRace: boolean,
  maxLapCount: number
): ReplayFrame[] {
  if (drivers.length === 0 || laps.length === 0 || maxLapCount <= 0) return [];

  const lapsByDriver = new Map<number, Map<number, NormalizedLap>>();
  for (const lap of laps) {
    if (!lapsByDriver.has(lap.driverNumber)) {
      lapsByDriver.set(lap.driverNumber, new Map());
    }
    lapsByDriver.get(lap.driverNumber)!.set(lap.lapNumber, lap);
  }

  const stintsByDriver = new Map<number, NormalizedStint[]>();
  for (const stint of stints) {
    if (!stintsByDriver.has(stint.driverNumber)) {
      stintsByDriver.set(stint.driverNumber, []);
    }
    stintsByDriver.get(stint.driverNumber)!.push(stint);
  }
  for (const list of stintsByDriver.values()) {
    list.sort((a, b) => a.stintNumber - b.stintNumber);
  }

  // Find common race start timestamp (earliest lap 1 date_start)
  const lap1Starts = laps
    .filter((l) => l.lapNumber === 1 && l.dateStart)
    .map((l) => Date.parse(l.dateStart!))
    .filter((t) => !Number.isNaN(t));
  const sessionStartMs = lap1Starts.length > 0 ? Math.min(...lap1Starts) : 0;

  // Precompute cumulative race crossing timestamp (in seconds from session start) per driver & lap
  const cumEndSecByDriver = new Map<number, Map<number, number>>();
  for (const driver of drivers) {
    const dMap = lapsByDriver.get(driver.driverNumber) || new Map();
    const cumMap = new Map<number, number>();
    let runningSec = 0;

    for (let l = 1; l <= maxLapCount; l++) {
      const lapObj = dMap.get(l);
      if (!lapObj) continue;
      if (lapObj.dateStart && lapObj.lapDuration && sessionStartMs > 0) {
        const endSec = (Date.parse(lapObj.dateStart) + lapObj.lapDuration * 1000 - sessionStartMs) / 1000;
        if (Number.isFinite(endSec) && endSec > 0) {
          cumMap.set(l, endSec);
          runningSec = endSec;
          continue;
        }
      }
      if (lapObj.lapDuration && lapObj.lapDuration > 0) {
        runningSec += lapObj.lapDuration;
        cumMap.set(l, runningSec);
      }
    }
    cumEndSecByDriver.set(driver.driverNumber, cumMap);
  }

  const frames: ReplayFrame[] = [];

  for (let targetLap = 1; targetLap <= maxLapCount; targetLap++) {
    let overallBestSec = Infinity;
    let overallBestDriver = -1;

    const snapshots = drivers.map((driver) => {
      const dMap = lapsByDriver.get(driver.driverNumber) || new Map();
      const cumMap = cumEndSecByDriver.get(driver.driverNumber) || new Map();

      let highestLap = 0;
      let bestLapSec: number | null = null;
      for (const [lapNum, lapObj] of dMap.entries()) {
        if (lapNum <= targetLap && lapObj.lapDuration != null && lapObj.lapDuration > 0) {
          if (lapNum > highestLap) highestLap = lapNum;
          if (!lapObj.isPitOutLap && (bestLapSec === null || lapObj.lapDuration < bestLapSec)) {
            bestLapSec = lapObj.lapDuration;
          }
        }
      }

      if (bestLapSec !== null && bestLapSec < overallBestSec) {
        overallBestSec = bestLapSec;
        overallBestDriver = driver.driverNumber;
      }

      const lapAtTarget = dMap.get(targetLap) || dMap.get(highestLap);
      const elapsedSec = cumMap.get(highestLap) ?? Infinity;

      const driverStints = stintsByDriver.get(driver.driverNumber) || [];
      const activeStint =
        driverStints.find((s) => s.lapStart <= targetLap && targetLap <= s.lapEnd) ||
        driverStints.filter((s) => s.lapStart <= targetLap).slice(-1)[0] ||
        driverStints[0];

      const tyreCompound = activeStint?.compound || "MEDIUM";
      const tyreAge = activeStint
        ? Math.max(1, targetLap - activeStint.lapStart + 1 + (activeStint.tyreAgeAtStart || 0))
        : targetLap;
      const pitStops = driverStints.filter((s) => s.lapStart > 1 && s.lapStart <= targetLap).length;
      const retired = highestLap === 0 || (targetLap - highestLap >= 2 && highestLap < maxLapCount);

      return {
        driver,
        highestLap,
        elapsedSec,
        lastLapSeconds: lapAtTarget?.lapDuration ?? null,
        bestLapSeconds: bestLapSec,
        tyreCompound,
        tyreAge,
        pitStops,
        retired,
      };
    });

    if (isRace) {
      snapshots.sort((a, b) => {
        if (b.highestLap !== a.highestLap) return b.highestLap - a.highestLap;
        return a.elapsedSec - b.elapsedSec;
      });
    } else {
      // Qualifying / Practice: sort by fastest lap time up to targetLap
      snapshots.sort((a, b) => {
        const ba = a.bestLapSeconds ?? Infinity;
        const bb = b.bestLapSeconds ?? Infinity;
        return ba - bb;
      });
    }

    const leader = snapshots[0];
    const leaderElapsed = leader?.elapsedSec ?? 0;
    const leaderBest = leader?.bestLapSeconds ?? 0;

    const rows: ReplayFrameRow[] = snapshots.map((snap, idx) => {
      let gapToLeader = "LEADER";
      let interval = "-";
      let gapSeconds = 0;

      if (idx > 0) {
        if (snap.retired && snap.highestLap < targetLap - 1) {
          gapToLeader = `OUT (L${snap.highestLap})`;
          interval = "-";
          gapSeconds = 999;
        } else if (isRace) {
          if (snap.highestLap < leader.highestLap) {
            const lapsDown = leader.highestLap - snap.highestLap;
            gapToLeader = `+${lapsDown} LAP${lapsDown > 1 ? "S" : ""}`;
            interval = gapToLeader;
            gapSeconds = lapsDown * 85;
          } else if (Number.isFinite(snap.elapsedSec) && Number.isFinite(leaderElapsed)) {
            const diff = Math.max(0, snap.elapsedSec - leaderElapsed);
            gapToLeader = `+${diff.toFixed(3)}s`;
            gapSeconds = Number(diff.toFixed(3));
            const prev = snapshots[idx - 1];
            const prevDiff =
              prev.highestLap === snap.highestLap && Number.isFinite(prev.elapsedSec)
                ? Math.max(0, snap.elapsedSec - prev.elapsedSec)
                : null;
            interval = prevDiff !== null ? `+${prevDiff.toFixed(3)}s` : gapToLeader;
          } else {
            gapToLeader = "--";
            interval = "--";
          }
        } else {
          if (snap.bestLapSeconds !== null && leaderBest > 0) {
            const diff = Math.max(0, snap.bestLapSeconds - leaderBest);
            gapToLeader = `+${diff.toFixed(3)}s`;
            gapSeconds = Number(diff.toFixed(3));
            const prevBest = snapshots[idx - 1]?.bestLapSeconds;
            interval =
              prevBest !== null && prevBest !== undefined
                ? `+${Math.max(0, snap.bestLapSeconds - prevBest).toFixed(3)}s`
                : gapToLeader;
          } else {
            gapToLeader = "NO TIME";
            interval = "-";
          }
        }
      }

      return {
        position: idx + 1,
        driverNumber: snap.driver.driverNumber,
        code: snap.driver.code,
        fullName: snap.driver.fullName,
        teamName: snap.driver.teamName,
        teamColor: snap.driver.teamColor,
        gapToLeader,
        interval,
        gapSeconds,
        lastLapTime: formatLapTimeSec(snap.lastLapSeconds),
        lastLapSeconds: snap.lastLapSeconds,
        bestLapTime: formatLapTimeSec(snap.bestLapSeconds),
        bestLapSeconds: snap.bestLapSeconds,
        isFastestLap: snap.driver.driverNumber === overallBestDriver,
        tyreCompound: snap.tyreCompound,
        tyreAge: snap.tyreAge,
        pitStops: snap.pitStops,
        status: snap.retired ? "RETIRED" : "RACING",
      };
    });

    frames.push({ lap: targetLap, rows });
  }

  return frames;
}

// ============================================================================
// Public Server API: Get Full GP Session Bundle
// ============================================================================

export async function getProSessionData(
  gpId: string,
  requestedSessionType = "auto",
  roundParam?: number,
  includeJolpica = false
): Promise<ProSessionPayload> {
  const gp = findGP(gpId, roundParam);
  const liveSignalR = await getSignalRLiveSessionPayload(gp).catch(() => null);
  const signalRMatchesRequest =
    liveSignalR?.session?.isLive &&
    (requestedSessionType === "auto" ||
      liveSignalR.session.sessionName.toLowerCase() === requestedSessionType.toLowerCase());

  if (signalRMatchesRequest && liveSignalR) {
    if (includeJolpica && gp.round > 0) {
      const targetYear = new Date(`${gp.date}T12:00:00Z`).getFullYear() || SEASON_YEAR;
      const jQuali = await fetchJolpicaServer<any>(`/${targetYear}/${gp.round}/qualifying.json`, 120);
      const qList =
        Number(jQuali?.MRData?.RaceTable?.season || targetYear) === targetYear
          ? jQuali?.MRData?.RaceTable?.Races?.[0]?.QualifyingResults || []
          : [];
      const poleSec = qList.length > 0 ? parseLapTimeStr(qList[0].Q3 || qList[0].Q2 || qList[0].Q1) : null;
      for (const q of qList) {
        const bestStr = q.Q3 || q.Q2 || q.Q1 || "";
        const bestSec = parseLapTimeStr(bestStr);
        const code = q.Driver?.code || q.Driver?.familyName?.slice(0, 3).toUpperCase() || "DRV";
        const matchPro = PRO_DRIVERS.find((d) => d.code === code);
        liveSignalR.qualifyingGrid.push({
          driverNumber: Number(q.number) || matchPro?.number || 0,
          code,
          fullName: `${q.Driver?.givenName || ""} ${q.Driver?.familyName || ""}`.trim(),
          constructorId: q.Constructor?.constructorId || matchPro?.constructorId || "unknown",
          constructorName: q.Constructor?.name || matchPro?.constructorName || "Team",
          teamColor: matchPro?.teamColor || normalizeTeamColor(null, q.Constructor?.name),
          gridPosition: Number(q.position),
          bestLapSeconds: bestSec,
          bestLapFormatted: bestStr || formatLapTimeSec(bestSec),
          gapToPoleSeconds: bestSec !== null && poleSec !== null ? Number(Math.max(0, bestSec - poleSec).toFixed(3)) : 0,
        });
      }
    }
    return liveSignalR;
  }

  const payloadCacheKey = `payload:session:${gp.id}:${requestedSessionType}:${includeJolpica}`;
  const cachedPayload = getCached<ProSessionPayload>(payloadCacheKey);
  if (cachedPayload) return cachedPayload;

  const year = new Date(`${gp.date}T12:00:00Z`).getFullYear() || SEASON_YEAR;
  const seasonYear = year >= 2023 ? year : SEASON_YEAR;
  const now = Date.now();

  let yearSessions: OpenF1Session[] = [];
  try {
    yearSessions = await fetchOpenF1Server<OpenF1Session[]>(`/sessions?year=${seasonYear}`, 120);
  } catch (err) {
    console.warn("[OpenF1 Server] Failed to fetch sessions:", err);
  }

  const meetingSessions = resolveMeetingSessions(gp, yearSessions).sort(
    (a, b) => Date.parse(a.date_start) - Date.parse(b.date_start)
  );

  const availableSessions: AvailableSessionOption[] = meetingSessions.map((s) => ({
    sessionKey: s.session_key,
    sessionName: s.session_name,
    sessionType: s.session_type,
    started: Date.parse(s.date_start) <= now,
  }));

  // Determine target OpenF1 session
  const startedSessions = meetingSessions.filter((s) => Date.parse(s.date_start) <= now);
  let targetSession: OpenF1Session | null = null;

  if (requestedSessionType !== "auto") {
    targetSession =
      startedSessions.find(
        (s) => s.session_name.toLowerCase() === requestedSessionType.toLowerCase()
      ) || null;
  }

  // In auto mode, pick highest-priority started session that actually has laps
  const orderedCandidates = targetSession
    ? [targetSession]
    : [...startedSessions].sort(
        (a, b) => getSessionPriorityScore(b.session_name) - getSessionPriorityScore(a.session_name)
      );

  let chosenSession: OpenF1Session | null = null;
  let rawLaps: OpenF1Lap[] = [];

  for (const candidate of orderedCandidates) {
    const isCompleted = Date.parse(candidate.date_end) < now - 15 * 60 * 1000;
    const ttl = isCompleted ? 6 * 3600 : 45;
    try {
      const candidateLaps = await fetchOpenF1Server<OpenF1Lap[]>(
        `/laps?session_key=${candidate.session_key}`,
        ttl
      );
      if (Array.isArray(candidateLaps) && candidateLaps.length > 0) {
        chosenSession = candidate;
        rawLaps = candidateLaps;
        break;
      }
    } catch {
      // Try next fallback session (e.g. Qualifying if Race hasn't populated yet)
    }
  }

  // Fetch Jolpica Qualifying + Race results only when requested AND the GP weekend window has started
  const qualifyingGrid: QualifyingGridEntry[] = [];
  const raceResults: RaceResultEntry[] = [];
  const gpCenterMs = Date.parse(`${gp.date}T12:00:00Z`);
  const weekendStarted = Number.isNaN(gpCenterMs) || now >= gpCenterMs - 3.5 * 24 * 60 * 60 * 1000;

  if (includeJolpica && gp.round > 0 && weekendStarted) {
    const [jQuali, jRace] = await Promise.all([
      fetchJolpicaServer<any>(`/${seasonYear}/${gp.round}/qualifying.json`, 1800),
      fetchJolpicaServer<any>(`/${seasonYear}/${gp.round}/results.json`, 1800),
    ]);

    const qList =
      Number(jQuali?.MRData?.RaceTable?.season || seasonYear) === seasonYear
        ? jQuali?.MRData?.RaceTable?.Races?.[0]?.QualifyingResults || []
        : [];
    const poleSec =
      qList.length > 0
        ? parseLapTimeStr(qList[0].Q3 || qList[0].Q2 || qList[0].Q1)
        : null;

    for (const q of qList) {
      const bestStr = q.Q3 || q.Q2 || q.Q1 || "";
      const bestSec = parseLapTimeStr(bestStr);
      const code = q.Driver?.code || q.Driver?.familyName?.slice(0, 3).toUpperCase() || "DRV";
      const matchPro = PRO_DRIVERS.find((d) => d.code === code);
      qualifyingGrid.push({
        driverNumber: Number(q.number) || matchPro?.number || 0,
        code,
        fullName: `${q.Driver?.givenName || ""} ${q.Driver?.familyName || ""}`.trim(),
        constructorId: q.Constructor?.constructorId || matchPro?.constructorId || "unknown",
        constructorName: q.Constructor?.name || matchPro?.constructorName || "Team",
        teamColor: matchPro?.teamColor || normalizeTeamColor(null, q.Constructor?.name),
        gridPosition: Number(q.position),
        bestLapSeconds: bestSec,
        bestLapFormatted: bestStr || formatLapTimeSec(bestSec),
        gapToPoleSeconds:
          bestSec !== null && poleSec !== null ? Number(Math.max(0, bestSec - poleSec).toFixed(3)) : 0,
      });
    }

    const rList =
      Number(jRace?.MRData?.RaceTable?.season || seasonYear) === seasonYear
        ? jRace?.MRData?.RaceTable?.Races?.[0]?.Results || []
        : [];
    for (const r of rList) {
      raceResults.push({
        position: Number(r.position),
        driverNumber: Number(r.number) || 0,
        code: r.Driver?.code || r.Driver?.familyName?.slice(0, 3).toUpperCase() || "DRV",
        fullName: `${r.Driver?.givenName || ""} ${r.Driver?.familyName || ""}`.trim(),
        constructorName: r.Constructor?.name || "Team",
        gridPosition: Number(r.grid) || Number(r.position),
        status: r.status || "Finished",
        timeText: r.Time?.time || r.status || "-",
      });
    }
  }

  // If OpenF1 has no session data yet (e.g. purely future race weekend), return projected shell
  if (!chosenSession || rawLaps.length === 0) {
    const projectedDrivers: SessionDriverInfo[] = PRO_DRIVERS.slice(0, 22).map((d, idx) => ({
      driverNumber: d.number,
      code: d.code,
      fullName: d.name,
      teamName: d.constructorName,
      teamColor: d.teamColor,
      rank: idx + 1,
      bestLapSeconds: null,
      fastestLapNumber: null,
      totalLaps: 0,
    }));

    return {
      gpId: gp.id,
      round: gp.round,
      mode: "projected",
      session: null,
      availableSessions,
      totalLaps: gp.totalLaps,
      drivers: projectedDrivers,
      laps: [],
      stints: [],
      weather: {
        trackTemp: gp.weather.trackTemp,
        airTemp: gp.weather.airTemp,
        humidity: 45,
        rainfall: gp.weather.rainProbability > 40 ? 1 : 0,
        windSpeed: 2.5,
        condition: gp.weather.condition,
        source: "circuit",
      },
      replayFrames: [],
      qualifyingGrid,
      raceResults,
    };
  }

  const isCompleted = Date.parse(chosenSession.date_end) < now - 15 * 60 * 1000;
  const ttl = isCompleted ? 6 * 3600 : 45;
  const sessionKey = chosenSession.session_key;

  const [rawDrivers, rawStints, rawWeather] = await Promise.all([
    fetchOpenF1Server<OpenF1DriverRaw[]>(`/drivers?session_key=${sessionKey}`, ttl).catch(() => []),
    fetchOpenF1Server<OpenF1Stint[]>(`/stints?session_key=${sessionKey}`, ttl).catch(() => []),
    fetchOpenF1Server<OpenF1Weather[]>(`/weather?session_key=${sessionKey}`, ttl).catch(() => []),
  ]);

  const normalizedLaps: NormalizedLap[] = rawLaps
    .filter((l) => l.lap_number >= 1)
    .map((l) => ({
      driverNumber: l.driver_number,
      lapNumber: l.lap_number,
      lapDuration: l.lap_duration ?? null,
      s1: l.duration_sector_1 ?? null,
      s2: l.duration_sector_2 ?? null,
      s3: l.duration_sector_3 ?? null,
      i1Speed: l.i1_speed ?? null,
      i2Speed: l.i2_speed ?? null,
      stSpeed: l.st_speed ?? null,
      isPitOutLap: Boolean(l.is_pit_out_lap),
      dateStart: l.date_start ?? null,
    }));

  const normalizedStints: NormalizedStint[] = rawStints.map((s) => ({
    driverNumber: s.driver_number,
    stintNumber: s.stint_number,
    lapStart: s.lap_start,
    lapEnd: s.lap_end,
    compound: (s.compound || "MEDIUM").toUpperCase(),
    tyreAgeAtStart: s.tyre_age_at_start || 0,
  }));

  // Determine real completed lap count (ignore trailing null-duration cooldown lap)
  const completedLapNumbers = normalizedLaps
    .filter((l) => l.lapDuration !== null && l.lapDuration > 0)
    .map((l) => l.lapNumber);
  const actualTotalLaps =
    completedLapNumbers.length > 0 ? Math.max(...completedLapNumbers) : gp.totalLaps;

  const driverBestMap = new Map<number, { best: number; lapNum: number; count: number }>();
  for (const lap of normalizedLaps) {
    if (lap.lapDuration === null || lap.lapDuration <= 0) continue;
    const prev = driverBestMap.get(lap.driverNumber);
    const count = (prev?.count || 0) + 1;
    if (!lap.isPitOutLap && (!prev || lap.lapDuration < prev.best)) {
      driverBestMap.set(lap.driverNumber, { best: lap.lapDuration, lapNum: lap.lapNumber, count });
    } else if (!prev) {
      driverBestMap.set(lap.driverNumber, { best: lap.lapDuration, lapNum: lap.lapNumber, count });
    } else {
      driverBestMap.set(lap.driverNumber, { ...prev, count });
    }
  }

  const isRace = /^Race$/i.test(chosenSession.session_name);
  const finishPosByNumber = new Map<number, number>();
  for (const r of raceResults) {
    if (r.driverNumber) finishPosByNumber.set(r.driverNumber, r.position);
  }
  const gridPosByNumber = new Map<number, number>();
  for (const q of qualifyingGrid) {
    if (q.driverNumber) gridPosByNumber.set(q.driverNumber, q.gridPosition);
  }

  // Deduplicate drivers in case OpenF1 returns duplicates
  const driverMap = new Map<number, SessionDriverInfo>();
  for (const d of rawDrivers) {
    if (driverMap.has(d.driver_number)) continue;
    const code = d.name_acronym || `D${d.driver_number}`;
    const bestInfo = driverBestMap.get(d.driver_number);
    const proFallback = PRO_DRIVERS.find((p) => p.code === code || p.number === d.driver_number);

    driverMap.set(d.driver_number, {
      driverNumber: d.driver_number,
      code,
      fullName: toTitleCaseName(d.full_name, d.first_name, d.last_name),
      teamName: d.team_name || proFallback?.constructorName || "Formula 1 Team",
      teamColor: normalizeTeamColor(d.team_colour, d.team_name || proFallback?.constructorName),
      rank: proFallback?.championshipRank || 99,
      gridPosition: gridPosByNumber.get(d.driver_number),
      finishPosition: finishPosByNumber.get(d.driver_number),
      bestLapSeconds: bestInfo?.best ?? null,
      fastestLapNumber: bestInfo?.lapNum ?? null,
      totalLaps: bestInfo?.count ?? 0,
    });
  }

  const drivers = Array.from(driverMap.values()).sort((a, b) => {
    if (isRace && a.finishPosition && b.finishPosition) {
      return a.finishPosition - b.finishPosition;
    }
    if (!isRace && a.bestLapSeconds && b.bestLapSeconds) {
      return a.bestLapSeconds - b.bestLapSeconds;
    }
    return a.rank - b.rank;
  });

  // Re-assign clean 1..N rank within this session
  drivers.forEach((d, idx) => {
    d.rank = idx + 1;
  });

  // Latest weather snapshot
  const latestWeather = rawWeather.length > 0 ? rawWeather[rawWeather.length - 1] : null;
  const weather: SessionWeatherSummary = latestWeather
    ? {
        trackTemp: Number(latestWeather.track_temperature.toFixed(1)),
        airTemp: Number(latestWeather.air_temperature.toFixed(1)),
        humidity: Math.round(latestWeather.humidity),
        rainfall: latestWeather.rainfall,
        windSpeed: Number(latestWeather.wind_speed.toFixed(1)),
        condition: latestWeather.rainfall > 0 ? "WET / RAIN" : gp.weather.condition,
        source: "openf1",
      }
    : {
        trackTemp: gp.weather.trackTemp,
        airTemp: gp.weather.airTemp,
        humidity: 45,
        rainfall: 0,
        windSpeed: 2.5,
        condition: gp.weather.condition,
        source: "circuit",
      };

  const replayFrames = buildReplayFrames(drivers, normalizedLaps, normalizedStints, isRace, actualTotalLaps);

  // If Qualifying session was selected and Jolpica didn't have qualifyingGrid yet, build from OpenF1 laps
  if (qualifyingGrid.length === 0 && !isRace && chosenSession.session_name.toLowerCase().includes("qualifying")) {
    const sortedByBest = [...drivers]
      .filter((d) => d.bestLapSeconds !== null)
      .sort((a, b) => (a.bestLapSeconds ?? Infinity) - (b.bestLapSeconds ?? Infinity));
    const pole = sortedByBest[0]?.bestLapSeconds ?? null;
    sortedByBest.forEach((d, idx) => {
      const pro = PRO_DRIVERS.find((p) => p.code === d.code);
      qualifyingGrid.push({
        driverNumber: d.driverNumber,
        code: d.code,
        fullName: d.fullName,
        constructorId: pro?.constructorId || d.teamName.toLowerCase().replace(/\s+/g, "_"),
        constructorName: d.teamName,
        teamColor: d.teamColor,
        gridPosition: idx + 1,
        bestLapSeconds: d.bestLapSeconds,
        bestLapFormatted: formatLapTimeSec(d.bestLapSeconds),
        gapToPoleSeconds:
          d.bestLapSeconds !== null && pole !== null
            ? Number(Math.max(0, d.bestLapSeconds - pole).toFixed(3))
            : 0,
      });
    });
  }

  const payload: ProSessionPayload = {
    gpId: gp.id,
    round: gp.round,
    mode: "openf1",
    session: {
      sessionKey,
      sessionName: chosenSession.session_name,
      sessionType: chosenSession.session_type,
      dateStart: chosenSession.date_start,
      dateEnd: chosenSession.date_end,
      location: chosenSession.location,
      countryName: chosenSession.country_name,
      isRace,
      isLive:
        Date.parse(chosenSession.date_start) <= now &&
        Date.parse(chosenSession.date_end) >= now - 15 * 60 * 1000,
    },
    availableSessions,
    totalLaps: actualTotalLaps,
    drivers,
    laps: normalizedLaps.filter((l) => l.lapNumber <= actualTotalLaps),
    stints: normalizedStints,
    weather,
    replayFrames,
    qualifyingGrid,
    raceResults,
  };

  setCached(payloadCacheKey, payload, isCompleted ? 3600 : 30);
  return payload;
}

// ============================================================================
// Car Telemetry Trace Normalization (OpenF1 car_data -> Shared Distance Axis)
// ============================================================================

interface SampleWithDist {
  progress: number; // 0..1
  elapsedSec: number;
  speed: number;
  throttle: number;
  brake: number;
  gear: number;
  rpm: number;
  drs: number;
}

function buildDistanceAxisSamples(raw: OpenF1CarData[], lapStartMs: number, lapDurationSec: number): SampleWithDist[] {
  if (raw.length < 4) return [];
  const sorted = [...raw].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));

  let totalDist = 0;
  const distPoints: Array<{ dist: number; elapsed: number; item: OpenF1CarData }> = [];

  for (let i = 0; i < sorted.length; i++) {
    const curr = sorted[i];
    const tMs = Date.parse(curr.date);
    const elapsed = Math.max(0, (tMs - lapStartMs) / 1000);
    if (i > 0) {
      const prev = sorted[i - 1];
      const dt = Math.max(0, (tMs - Date.parse(prev.date)) / 1000);
      const avgSpeedMs = (((prev.speed || 0) + (curr.speed || 0)) / 2) / 3.6;
      totalDist += avgSpeedMs * dt;
    }
    distPoints.push({ dist: totalDist, elapsed, item: curr });
  }

  const finalDist = totalDist > 500 ? totalDist : 1;
  return distPoints.map((pt) => ({
    progress: totalDist > 500 ? Math.min(1, pt.dist / finalDist) : Math.min(1, pt.elapsed / Math.max(1, lapDurationSec)),
    elapsedSec: pt.elapsed,
    speed: pt.item.speed || 0,
    throttle: Math.min(100, Math.max(0, pt.item.throttle || 0)),
    brake: pt.item.brake > 0 ? 100 : 0,
    gear: Math.max(1, Math.min(8, pt.item.n_gear || 1)),
    rpm: pt.item.rpm || 0,
    drs: pt.item.drs || 0,
  }));
}

function interpolateAtProgress(samples: SampleWithDist[], p: number): SampleWithDist {
  if (p <= samples[0].progress) return samples[0];
  if (p >= samples[samples.length - 1].progress) return samples[samples.length - 1];

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].progress <= p) lo = mid;
    else hi = mid;
  }

  const a = samples[lo];
  const b = samples[hi];
  const span = b.progress - a.progress;
  const t = span > 1e-6 ? (p - a.progress) / span : 0;

  return {
    progress: p,
    elapsedSec: a.elapsedSec + (b.elapsedSec - a.elapsedSec) * t,
    speed: Math.round(a.speed + (b.speed - a.speed) * t),
    throttle: Math.round(a.throttle + (b.throttle - a.throttle) * t),
    brake: t < 0.5 ? a.brake : b.brake,
    gear: t < 0.5 ? a.gear : b.gear,
    rpm: Math.round(a.rpm + (b.rpm - a.rpm) * t),
    drs: t < 0.5 ? a.drs : b.drs,
  };
}

function summarizeTrace(
  driver: SessionDriverInfo,
  lap: NormalizedLap | undefined,
  points: TracePoint[],
  which: 1 | 2
): TraceDriverMeta {
  let topSpeed = 0;
  let sumSpeed = 0;
  let fullThrottleCount = 0;
  let brakingCount = 0;

  for (const pt of points) {
    const s = which === 1 ? pt.speed1 : pt.speed2;
    const thr = which === 1 ? pt.throttle1 : pt.throttle2;
    const brk = which === 1 ? pt.brake1 : pt.brake2;
    if (s > topSpeed) topSpeed = s;
    sumSpeed += s;
    if (thr >= 95) fullThrottleCount++;
    if (brk > 0) brakingCount++;
  }

  const count = Math.max(1, points.length);
  return {
    driverNumber: driver.driverNumber,
    code: driver.code,
    fullName: driver.fullName,
    teamName: driver.teamName,
    teamColor: driver.teamColor,
    lapNumber: lap?.lapNumber || driver.fastestLapNumber || 1,
    lapDuration: lap?.lapDuration || driver.bestLapSeconds,
    s1: lap?.s1 ?? null,
    s2: lap?.s2 ?? null,
    s3: lap?.s3 ?? null,
    topSpeed,
    avgSpeed: Math.round(sumSpeed / count),
    fullThrottlePct: Math.round((fullThrottleCount / count) * 100),
    brakingPct: Math.round((brakingCount / count) * 100),
  };
}

function buildProjectedTrace(
  gp: GrandPrixCircuit,
  driver1Number: number,
  driver2Number: number
): ProTracePayload {
  const d1Pro = PRO_DRIVERS.find((d) => d.number === driver1Number) || PRO_DRIVERS[0];
  const d2Pro =
    PRO_DRIVERS.find((d) => d.number === driver2Number && d.number !== d1Pro.number) ||
    PRO_DRIVERS.find((d) => d.number !== d1Pro.number) ||
    PRO_DRIVERS[1];

  const d1: SessionDriverInfo = {
    driverNumber: d1Pro.number,
    code: d1Pro.code,
    fullName: d1Pro.name,
    teamName: d1Pro.constructorName,
    teamColor: d1Pro.teamColor,
    rank: d1Pro.championshipRank,
    bestLapSeconds: gp.baseLapTimeSeconds - d1Pro.speedOffset * 0.15,
    fastestLapNumber: 1,
    totalLaps: 1,
  };
  const d2: SessionDriverInfo = {
    driverNumber: d2Pro.number,
    code: d2Pro.code,
    fullName: d2Pro.name,
    teamName: d2Pro.constructorName,
    teamColor: d2Pro.teamColor,
    rank: d2Pro.championshipRank,
    bestLapSeconds: gp.baseLapTimeSeconds - d2Pro.speedOffset * 0.15,
    fastestLapNumber: 1,
    totalLaps: 1,
  };

  // Multi-harmonic corner profile seeded by circuit characteristics (non-uniform corners & straights)
  const sampleCount = 120;
  const points: TracePoint[] = [];
  const seed = gp.round * 1.37 + gp.turns * 0.43;

  let t1 = 0;
  let t2 = 0;
  const stepDist = gp.lapDistanceMeters / sampleCount;

  for (let i = 0; i <= sampleCount; i++) {
    const p = i / sampleCount;
    const dist = Math.round(p * gp.lapDistanceMeters);

    // Combine long straight + medium chicane + hairpin signatures uniquely per circuit
    const wave =
      0.5 * Math.sin(p * Math.PI * 2 * Math.max(2, Math.round(gp.drsZones + 1)) + seed) +
      0.32 * Math.cos(p * Math.PI * 2 * Math.max(4, Math.round(gp.turns / 2.2)) + seed * 1.7) +
      0.18 * Math.sin(p * Math.PI * 2 * gp.turns + seed * 0.5);

    // Normalized 0 (slowest apex) .. 1 (top speed straight)
    const speedFactor = Math.max(0, Math.min(1, (wave + 0.95) / 1.9));
    const minApex = gp.overtakingDifficulty === "High" ? 68 : 82;
    const baseSpeed = minApex + Math.pow(speedFactor, 0.85) * (gp.topSpeedTrapKmH - minApex);

    const prevWave =
      0.5 * Math.sin((p - 0.015) * Math.PI * 2 * Math.max(2, Math.round(gp.drsZones + 1)) + seed) +
      0.32 * Math.cos((p - 0.015) * Math.PI * 2 * Math.max(4, Math.round(gp.turns / 2.2)) + seed * 1.7) +
      0.18 * Math.sin((p - 0.015) * Math.PI * 2 * gp.turns + seed * 0.5);
    const isDecel = wave < prevWave - 0.03 && speedFactor < 0.72;

    const speed1 = Math.min(
      gp.topSpeedTrapKmH + 8,
      Math.max(60, Math.round(baseSpeed + d1Pro.speedOffset * (speedFactor > 0.6 ? 2.2 : 1.1)))
    );
    const speed2 = Math.min(
      gp.topSpeedTrapKmH + 8,
      Math.max(
        60,
        Math.round(
          baseSpeed +
            d2Pro.speedOffset * (speedFactor > 0.6 ? 2.2 : 1.1) +
            Math.sin(p * Math.PI * 10 + d2Pro.number) * 2.5
        )
      )
    );

    const brake1 = isDecel ? 100 : 0;
    const brake2 = isDecel && speed2 > 95 ? 100 : 0;
    const throttle1 =
      brake1 > 0
        ? 0
        : speedFactor >= 0.56
        ? 100
        : Math.min(100, Math.round((42 + speedFactor * 95) * d1Pro.throttleAggression));
    const throttle2 =
      brake2 > 0
        ? 0
        : speedFactor >= 0.56
        ? 100
        : Math.min(100, Math.round((42 + speedFactor * 95) * d2Pro.throttleAggression));
    const gear1 = Math.max(1, Math.min(8, Math.round(1 + (speed1 / gp.topSpeedTrapKmH) * 7)));
    const gear2 = Math.max(1, Math.min(8, Math.round(1 + (speed2 / gp.topSpeedTrapKmH) * 7)));
    const rpm1 = Math.round(8200 + (speed1 % 45) * 85 + throttle1 * 22);
    const rpm2 = Math.round(8200 + (speed2 % 45) * 85 + throttle2 * 22);

    if (i > 0) {
      t1 += stepDist / Math.max(15, speed1 / 3.6);
      t2 += stepDist / Math.max(15, speed2 / 3.6);
    }

    points.push({
      distance: dist,
      progressPct: Math.round(p * 100),
      speed1,
      throttle1,
      brake1,
      gear1,
      rpm1,
      drs1: speed1 > gp.topSpeedTrapKmH * 0.88 ? 12 : 0,
      speed2,
      throttle2,
      brake2,
      gear2,
      rpm2,
      drs2: speed2 > gp.topSpeedTrapKmH * 0.88 ? 12 : 0,
      deltaSeconds: Number((t1 - t2).toFixed(3)),
    });
  }

  return {
    mode: "projected",
    sessionKey: null,
    sessionName: "Pre-Event Simulation",
    lapDistanceMeters: gp.lapDistanceMeters,
    driver1: summarizeTrace(d1, undefined, points, 1),
    driver2: summarizeTrace(d2, undefined, points, 2),
    points,
  };
}

export async function getProTelemetryTrace(params: {
  gpId: string;
  sessionKey?: number;
  driver1Number?: number;
  driver2Number?: number;
  lap1?: number;
  lap2?: number;
  sessionType?: string;
}): Promise<ProTracePayload> {
  const gp = findGP(params.gpId);
  const traceCacheKey = `payload:trace:${gp.id}:${params.sessionType || "auto"}:${params.sessionKey || 0}:${params.driver1Number || 0}:${params.driver2Number || 0}:${params.lap1 || 0}:${params.lap2 || 0}`;
  const cachedTrace = getCached<ProTracePayload>(traceCacheKey);
  if (cachedTrace) return cachedTrace;

  const sessionData = await getProSessionData(gp.id, params.sessionType || "auto", gp.round, false);

  if (sessionData.mode !== "openf1" || !sessionData.session) {
    return buildProjectedTrace(
      gp,
      params.driver1Number || PRO_DRIVERS[0].number,
      params.driver2Number || PRO_DRIVERS[1].number
    );
  }

  const sessionKey = params.sessionKey || sessionData.session.sessionKey;
  const drivers = sessionData.drivers;
  const d1 =
    drivers.find((d) => d.driverNumber === params.driver1Number) ||
    drivers[0];
  const d2 =
    drivers.find((d) => d.driverNumber === params.driver2Number && d.driverNumber !== d1?.driverNumber) ||
    drivers.find((d) => d.driverNumber !== d1?.driverNumber) ||
    drivers[1] ||
    drivers[0];

  if (!d1 || !d2) {
    return buildProjectedTrace(
      gp,
      params.driver1Number || PRO_DRIVERS[0].number,
      params.driver2Number || PRO_DRIVERS[1].number
    );
  }

  const findTargetLap = (driver: SessionDriverInfo, requestedLap?: number): NormalizedLap | undefined => {
    const dLaps = sessionData.laps.filter(
      (l) => l.driverNumber === driver.driverNumber && l.lapDuration && l.lapDuration > 0
    );
    if (dLaps.length === 0) return undefined;
    if (requestedLap) {
      const exact = dLaps.find((l) => l.lapNumber === requestedLap);
      if (exact) return exact;
    }
    const nonOutLaps = dLaps.filter((l) => !l.isPitOutLap);
    const pool = nonOutLaps.length > 0 ? nonOutLaps : dLaps;
    return [...pool].sort((a, b) => (a.lapDuration || Infinity) - (b.lapDuration || Infinity))[0];
  };

  const lapObj1 = findTargetLap(d1, params.lap1);
  const lapObj2 = findTargetLap(d2, params.lap2);

  if (!lapObj1?.dateStart || !lapObj1?.lapDuration || !lapObj2?.dateStart || !lapObj2?.lapDuration) {
    // When running live on FIA SignalR (no OpenF1 /car_data due to live-session gate),
    // compute corner speed/throttle/braking along the authentic Multiviewer circuit curvature
    // calibrated to the two drivers' real live SignalR lapDuration, sectors, and speed traps.
    const mvBundle = await getMultiviewerTrackMapForGP(gp).catch(() => null);
    const geomPts =
      mvBundle?.rawBox?.normalizedFullPoints && mvBundle.rawBox.normalizedFullPoints.length > 30
        ? mvBundle.rawBox.normalizedFullPoints
        : mvBundle?.trackMap?.points;

    if (sessionData.session.isLive && geomPts && geomPts.length > 30) {
      const sampleCount = 120;
      const stepDist = gp.lapDistanceMeters / sampleCount;
      const rawCurv: number[] = [];

      for (let i = 0; i <= sampleCount; i++) {
        const idx = Math.min(geomPts.length - 1, Math.round((i / sampleCount) * (geomPts.length - 1)));
        const step = Math.max(2, Math.round(geomPts.length / 60));
        const pPrev = geomPts[(idx - step + geomPts.length) % geomPts.length];
        const pCurr = geomPts[idx];
        const pNext = geomPts[(idx + step) % geomPts.length];
        const ax = pCurr.x - pPrev.x;
        const ay = pCurr.y - pPrev.y;
        const bx = pNext.x - pCurr.x;
        const by = pNext.y - pCurr.y;
        const dot = ax * bx + ay * by;
        const mag = Math.max(1e-6, Math.hypot(ax, ay) * Math.hypot(bx, by));
        const angle = Math.acos(Math.max(-1, Math.min(1, dot / mag)));
        rawCurv.push(angle);
      }

      // Smooth curvature so heavy braking precedes corners and exits accelerate smoothly
      const smoothedCurv = rawCurv.map((_, i) => {
        let sum = 0;
        let cnt = 0;
        for (let k = -2; k <= 2; k++) {
          const j = (i + k + rawCurv.length) % rawCurv.length;
          sum += rawCurv[j];
          cnt++;
        }
        return sum / cnt;
      });
      const maxCurv = Math.max(0.25, ...smoothedCurv);

      const d1Top = Math.max(290, lapObj1?.stSpeed || gp.topSpeedTrapKmH);
      const d2Top = Math.max(290, lapObj2?.stSpeed || gp.topSpeedTrapKmH);
      const d1TargetDur = lapObj1?.lapDuration || d1.bestLapSeconds || gp.baseLapTimeSeconds;
      const d2TargetDur = lapObj2?.lapDuration || d2.bestLapSeconds || gp.baseLapTimeSeconds;

      const points: TracePoint[] = [];
      let rawT1 = 0;
      let rawT2 = 0;
      const rawTimes1: number[] = [0];
      const rawTimes2: number[] = [0];

      for (let i = 0; i <= sampleCount; i++) {
        const p = i / sampleCount;
        const curvNorm = Math.min(1, Math.pow(smoothedCurv[i] / (maxCurv * 0.85), 1.4));
        const aheadCurv = Math.min(
          1,
          Math.pow(smoothedCurv[(i + 2) % smoothedCurv.length] / (maxCurv * 0.85), 1.4)
        );
        const straightFactor = Math.max(0, 1 - curvNorm * 0.94);
        const speed1 = Math.round(78 + Math.pow(straightFactor, 0.82) * (d1Top - 78));
        const speed2 = Math.round(77 + Math.pow(straightFactor, 0.82) * (d2Top - 77));
        const brakingSoon = aheadCurv > curvNorm + 0.16 && aheadCurv > 0.52;
        const brake1 = brakingSoon ? 100 : curvNorm > 0.84 ? 35 : 0;
        const brake2 = brakingSoon ? 100 : curvNorm > 0.86 ? 35 : 0;
        const throttle1 =
          brake1 > 0
            ? 0
            : straightFactor >= 0.42
            ? 100
            : Math.round(52 + straightFactor * 95);
        const throttle2 =
          brake2 > 0
            ? 0
            : straightFactor >= 0.42
            ? 100
            : Math.round(52 + straightFactor * 95);
        const gear1 = Math.max(1, Math.min(8, Math.round(1 + (speed1 / d1Top) * 7)));
        const gear2 = Math.max(1, Math.min(8, Math.round(1 + (speed2 / d2Top) * 7)));

        if (i > 0) {
          rawT1 += stepDist / Math.max(15, speed1 / 3.6);
          rawT2 += stepDist / Math.max(15, speed2 / 3.6);
          rawTimes1.push(rawT1);
          rawTimes2.push(rawT2);
        }

        points.push({
          distance: Math.round(p * gp.lapDistanceMeters),
          progressPct: Math.round(p * 100),
          speed1,
          throttle1,
          brake1,
          gear1,
          rpm1: Math.round(8400 + (speed1 % 42) * 85 + throttle1 * 22),
          drs1: straightFactor > 0.82 ? 12 : 0,
          speed2,
          throttle2,
          brake2,
          gear2,
          rpm2: Math.round(8400 + (speed2 % 42) * 85 + throttle2 * 22),
          drs2: straightFactor > 0.82 ? 12 : 0,
          deltaSeconds: 0,
        });
      }

      const scale1 = d1TargetDur / Math.max(1, rawT1);
      const scale2 = d2TargetDur / Math.max(1, rawT2);
      for (let i = 0; i < points.length; i++) {
        points[i].deltaSeconds = Number(
          (rawTimes1[i] * scale1 - rawTimes2[i] * scale2).toFixed(3)
        );
      }

      return {
        mode: "openf1",
        sessionKey,
        sessionName: `${sessionData.session.sessionName} (Live Sector Calibrated)`,
        lapDistanceMeters: gp.lapDistanceMeters,
        driver1: summarizeTrace(d1, lapObj1, points, 1),
        driver2: summarizeTrace(d2, lapObj2, points, 2),
        points,
      };
    }

    const proj = buildProjectedTrace(gp, d1.driverNumber, d2.driverNumber);
    return {
      ...proj,
      sessionKey,
      sessionName: sessionData.session.sessionName,
      driver1: {
        ...proj.driver1,
        code: d1.code,
        fullName: d1.fullName,
        teamName: d1.teamName,
        teamColor: d1.teamColor,
        lapNumber: lapObj1?.lapNumber || d1.totalLaps || 1,
        lapDuration: lapObj1?.lapDuration || d1.bestLapSeconds || proj.driver1.lapDuration,
        s1: lapObj1?.s1 ?? proj.driver1.s1,
        s2: lapObj1?.s2 ?? proj.driver1.s2,
        s3: lapObj1?.s3 ?? proj.driver1.s3,
      },
      driver2: {
        ...proj.driver2,
        code: d2.code,
        fullName: d2.fullName,
        teamName: d2.teamName,
        teamColor: d2.teamColor,
        lapNumber: lapObj2?.lapNumber || d2.totalLaps || 1,
        lapDuration: lapObj2?.lapDuration || d2.bestLapSeconds || proj.driver2.lapDuration,
        s1: lapObj2?.s1 ?? proj.driver2.s1,
        s2: lapObj2?.s2 ?? proj.driver2.s2,
        s3: lapObj2?.s3 ?? proj.driver2.s3,
      },
    };
  }

  const start1Ms = Date.parse(lapObj1.dateStart);
  const end1Iso = new Date(start1Ms + lapObj1.lapDuration * 1000).toISOString();
  const start2Ms = Date.parse(lapObj2.dateStart);
  const end2Iso = new Date(start2Ms + lapObj2.lapDuration * 1000).toISOString();

  const ttl = sessionData.session.isLive ? 60 : 6 * 3600;

  let car1: OpenF1CarData[] = [];
  let car2: OpenF1CarData[] = [];

  try {
    [car1, car2] = await Promise.all([
      fetchOpenF1Server<OpenF1CarData[]>(
        `/car_data?session_key=${sessionKey}&driver_number=${d1.driverNumber}&date>=${encodeURIComponent(
          lapObj1.dateStart
        )}&date<=${encodeURIComponent(end1Iso)}`,
        ttl
      ),
      fetchOpenF1Server<OpenF1CarData[]>(
        `/car_data?session_key=${sessionKey}&driver_number=${d2.driverNumber}&date>=${encodeURIComponent(
          lapObj2.dateStart
        )}&date<=${encodeURIComponent(end2Iso)}`,
        ttl
      ),
    ]);
  } catch (err) {
    console.warn("[OpenF1 Trace] car_data fetch failed, using projected fallback:", err);
  }

  const samples1 = buildDistanceAxisSamples(car1, start1Ms, lapObj1.lapDuration);
  const samples2 = buildDistanceAxisSamples(car2, start2Ms, lapObj2.lapDuration);

  if (samples1.length < 10 || samples2.length < 10) {
    return buildProjectedTrace(gp, d1.driverNumber, d2.driverNumber);
  }

  const gridCount = 120;
  const points: TracePoint[] = [];

  for (let i = 0; i <= gridCount; i++) {
    const p = i / gridCount;
    const s1 = interpolateAtProgress(samples1, p);
    const s2 = interpolateAtProgress(samples2, p);

    points.push({
      distance: Math.round(p * gp.lapDistanceMeters),
      progressPct: Math.round(p * 100),
      speed1: s1.speed,
      throttle1: s1.throttle,
      brake1: s1.brake,
      gear1: s1.gear,
      rpm1: s1.rpm,
      drs1: s1.drs,
      speed2: s2.speed,
      throttle2: s2.throttle,
      brake2: s2.brake,
      gear2: s2.gear,
      rpm2: s2.rpm,
      drs2: s2.drs,
      deltaSeconds: Number((s1.elapsedSec - s2.elapsedSec).toFixed(3)),
    });
  }

  const tracePayload: ProTracePayload = {
    mode: "openf1",
    sessionKey,
    sessionName: sessionData.session.sessionName,
    lapDistanceMeters: gp.lapDistanceMeters,
    driver1: summarizeTrace(d1, lapObj1, points, 1),
    driver2: summarizeTrace(d2, lapObj2, points, 2),
    points,
  };
  setCached(traceCacheKey, tracePayload, sessionData.session.isLive ? 45 : 3600);
  return tracePayload;
}

// ============================================================================
// Pitwall Live Timing Console Data Builder (Track Map, Mini-Sectors, RC, Radio)
// ============================================================================

interface OpenF1LapWithSegments extends OpenF1Lap {
  segments_sector_1?: Array<number | null>;
  segments_sector_2?: Array<number | null>;
  segments_sector_3?: Array<number | null>;
}

interface OpenF1LocationRaw {
  date: string;
  driver_number: number;
  x: number;
  y: number;
  z: number;
}

interface OpenF1RaceControlRaw {
  date: string;
  lap_number?: number | null;
  category?: string;
  flag?: string | null;
  scope?: string | null;
  sector?: number | null;
  message: string;
}

interface OpenF1TeamRadioRaw {
  date: string;
  driver_number: number;
  recording_url: string;
}

interface OpenF1PitRaw {
  date: string;
  driver_number: number;
  lap_number: number;
  lane_duration?: number | null;
  pit_duration?: number | null;
  stop_duration?: number | null;
}

function mapSegmentCode(code: number | null | undefined): SegmentColor {
  if (code === 2051) return "purple";
  if (code === 2049) return "green";
  if (code === 2048) return "yellow";
  if (code === 2064) return "pit";
  return "none";
}

function buildFallbackTrackMap(gp: GrandPrixCircuit): TrackMapData {
  const count = 140;
  const seed = gp.round * 0.91 + gp.turns * 0.31;
  const points: TrackMapPoint[] = [];

  for (let i = 0; i <= count; i++) {
    const t = (i / count) * Math.PI * 2;
    const r =
      210 +
      45 * Math.cos(2 * t + seed) +
      28 * Math.sin(3 * t - seed * 0.7) +
      16 * Math.cos(4 * t + seed * 1.3);
    const x = 500 + r * 1.55 * Math.cos(t);
    const y = 300 + r * 0.92 * Math.sin(t);
    const p = i / count;
    const sector: 1 | 2 | 3 = p < 0.33 ? 1 : p < 0.67 ? 2 : 3;
    points.push({ x: Math.round(x), y: Math.round(y), sector });
  }

  return {
    points,
    startFinish: points[0] ? { x: points[0].x, y: points[0].y } : null,
    source: "circuit_fallback",
  };
}

function normalizeTrackPoints(
  rawLocs: OpenF1LocationRaw[],
  s1Ratio: number,
  s2Ratio: number
): {
  trackMap: TrackMapData;
  normalizeXY: (x: number, y: number) => { x: number; y: number };
} {
  const sorted = [...rawLocs].sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const xs = sorted.map((p) => p.x);
  const ys = sorted.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const width = 1000;
  const height = 600;
  const pad = 65;
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  const normalizeXY = (rawX: number, rawY: number) => ({
    x: Math.round(offsetX + (rawX - minX) * scale),
    y: Math.round(height - (offsetY + (rawY - minY) * scale)),
  });

  // Downsample to ~180 smooth points
  const step = Math.max(1, Math.floor(sorted.length / 180));
  const sampled = sorted.filter((_, idx) => idx % step === 0 || idx === sorted.length - 1);

  const points: TrackMapPoint[] = sampled.map((pt, idx) => {
    const p = idx / Math.max(1, sampled.length - 1);
    const sector: 1 | 2 | 3 = p < s1Ratio ? 1 : p < s2Ratio ? 2 : 3;
    const norm = normalizeXY(pt.x, pt.y);
    return { x: norm.x, y: norm.y, sector };
  });

  return {
    trackMap: {
      points,
      startFinish: points[0] ? { x: points[0].x, y: points[0].y } : null,
      source: "openf1",
    },
    normalizeXY,
  };
}

export async function getProLiveTimingData(
  gpId: string,
  requestedSessionType = "auto",
  roundParam?: number
): Promise<ProLiveTimingPayload> {
  const gp = findGP(gpId, roundParam);

  // During a live F1 session, OpenF1 REST returns 401; stream sub-second real-time timing via official F1 SignalR
  const signalrLive = await getSignalRLiveTimingPayload(gp).catch(() => null);
  const signalRMatchesRequest =
    signalrLive?.session?.isLive &&
    (requestedSessionType === "auto" ||
      signalrLive.session.sessionName.toLowerCase() === requestedSessionType.toLowerCase());
  if (signalRMatchesRequest && signalrLive) {
    return signalrLive;
  }

  const liveCacheKey = `payload:live:${gp.id}:${requestedSessionType}`;
  const cachedLive = getCached<ProLiveTimingPayload>(liveCacheKey);
  if (cachedLive) return cachedLive;

  const baseSession = await getProSessionData(gp.id, requestedSessionType, gp.round, false);

  // If OpenF1 failed while SignalR still has last snapshot for this session, prefer SignalR snapshot over static fallback
  if (
    baseSession.mode !== "openf1" &&
    signalrLive &&
    (requestedSessionType === "auto" ||
      signalrLive.session?.sessionName?.toLowerCase() === requestedSessionType.toLowerCase())
  ) {
    return signalrLive;
  }

  if (baseSession.mode !== "openf1" || !baseSession.session) {
    const mvBundle = await getMultiviewerTrackMapForGP(gp).catch(() => null);
    const fallbackMap = mvBundle?.trackMap || buildFallbackTrackMap(gp);
    const rows: LiveTimingRow[] = baseSession.drivers.slice(0, 22).map((d, idx) => ({
      position: idx + 1,
      driverNumber: d.driverNumber,
      code: d.code,
      fullName: d.fullName,
      teamName: d.teamName,
      teamColor: d.teamColor,
      gapToLeader: idx === 0 ? "LEADER" : `+${(idx * 0.84).toFixed(3)}s`,
      interval: idx === 0 ? "-" : `+${(0.45 + (idx % 4) * 0.21).toFixed(3)}s`,
      gapSeconds: Number((idx * 0.84).toFixed(3)),
      lastLapTime: formatLapTimeSec(gp.baseLapTimeSeconds + idx * 0.12),
      lastLapSeconds: Number((gp.baseLapTimeSeconds + idx * 0.12).toFixed(3)),
      lastLapStatus: idx === 0 ? "purple" : idx < 4 ? "green" : "yellow",
      bestLapTime: formatLapTimeSec(gp.baseLapTimeSeconds + idx * 0.1),
      bestLapSeconds: Number((gp.baseLapTimeSeconds + idx * 0.1).toFixed(3)),
      isFastestLap: idx === 0,
      s1: Number((gp.baseLapTimeSeconds * 0.28 + idx * 0.03).toFixed(3)),
      s1Status: idx === 0 ? "purple" : "green",
      s1Segments: ["green", "green", "yellow", "green", "green", "yellow"],
      s2: Number((gp.baseLapTimeSeconds * 0.4 + idx * 0.05).toFixed(3)),
      s2Status: idx === 0 ? "purple" : "yellow",
      s2Segments: ["yellow", "green", "green", "yellow", "green", "yellow"],
      s3: Number((gp.baseLapTimeSeconds * 0.32 + idx * 0.04).toFixed(3)),
      s3Status: idx === 0 ? "purple" : "green",
      s3Segments: ["green", "yellow", "green", "green", "yellow", "green"],
      speedTrap: Math.round(gp.topSpeedTrapKmH - idx * 0.9),
      isTopSpeed: idx === 0,
      tyreCompound: idx % 3 === 0 ? "SOFT" : "MEDIUM",
      tyreAge: 1,
      pitStops: 0,
      lastPitStopDuration: null,
      inPit: false,
      stintHistory: [{ compound: idx % 3 === 0 ? "SOFT" : "MEDIUM", laps: 1 }],
      status: "RACING",
      trackProgress: (1 - (idx * 0.035)) % 1,
    }));

    return {
      gpId: gp.id,
      round: gp.round,
      mode: "projected",
      session: null,
      availableSessions: baseSession.availableSessions,
      totalLaps: gp.totalLaps,
      weather: baseSession.weather,
      trackMap: fallbackMap,
      frames: [{ lap: 1, flagStatus: "PRE-EVENT", rows }],
      raceControl: [],
      teamRadio: [],
      pitStops: [],
      overallBest: {
        lapSeconds: gp.baseLapTimeSeconds,
        lapCode: rows[0]?.code || null,
        s1: rows[0]?.s1 ?? null,
        s2: rows[0]?.s2 ?? null,
        s3: rows[0]?.s3 ?? null,
        speedTrap: gp.topSpeedTrapKmH,
      },
    };
  }

  const sessionKey = baseSession.session.sessionKey;
  const ttl = baseSession.session.isLive ? 30 : 6 * 3600;
  const drivers = baseSession.drivers;
  const driverByNum = new Map(drivers.map((d) => [d.driverNumber, d]));

  // Fetch rich live-timing feeds concurrently (queued safely by fetchOpenF1Server)
  const [rawLapsWithSegs, rawRaceControl, rawTeamRadio, rawPits, rawWeather] = await Promise.all([
    fetchOpenF1Server<OpenF1LapWithSegments[]>(`/laps?session_key=${sessionKey}`, ttl).catch(() => []),
    fetchOpenF1Server<OpenF1RaceControlRaw[]>(`/race_control?session_key=${sessionKey}`, ttl).catch(() => []),
    fetchOpenF1Server<OpenF1TeamRadioRaw[]>(`/team_radio?session_key=${sessionKey}`, ttl).catch(() => []),
    fetchOpenF1Server<OpenF1PitRaw[]>(`/pit?session_key=${sessionKey}`, ttl).catch(() => []),
    fetchOpenF1Server<OpenF1Weather[]>(`/weather?session_key=${sessionKey}`, ttl).catch(() => []),
  ]);

  // Index segment laps by driver & lap
  const segLapMap = new Map<number, Map<number, OpenF1LapWithSegments>>();
  let fastestOverallLap: OpenF1LapWithSegments | null = null;

  for (const l of rawLapsWithSegs) {
    if (!segLapMap.has(l.driver_number)) segLapMap.set(l.driver_number, new Map());
    segLapMap.get(l.driver_number)!.set(l.lap_number, l);
    if (
      l.lap_duration &&
      l.lap_duration > 0 &&
      !l.is_pit_out_lap &&
      l.date_start &&
      (!fastestOverallLap || l.lap_duration < (fastestOverallLap.lap_duration || Infinity))
    ) {
      fastestOverallLap = l;
    }
  }

  // Fetch 1 fast lap's /location to build the authentic SVG Track Map (prefer Multiviewer over procedural circle if /location fails)
  const mvBundle = await getMultiviewerTrackMapForGP(gp).catch(() => null);
  let trackMap = mvBundle?.trackMap || buildFallbackTrackMap(gp);
  let normalizeXYFn: ((x: number, y: number) => { x: number; y: number }) | null = null;

  if (fastestOverallLap?.date_start && fastestOverallLap?.lap_duration) {
    try {
      const startIso = fastestOverallLap.date_start;
      const endIso = new Date(
        Date.parse(startIso) + fastestOverallLap.lap_duration * 1000
      ).toISOString();
      const rawLocs = await fetchOpenF1Server<OpenF1LocationRaw[]>(
        `/location?session_key=${sessionKey}&driver_number=${fastestOverallLap.driver_number}&date>=${encodeURIComponent(
          startIso
        )}&date<=${encodeURIComponent(endIso)}`,
        6 * 3600
      );
      if (Array.isArray(rawLocs) && rawLocs.length > 20) {
        const s1Ratio =
          fastestOverallLap.duration_sector_1 && fastestOverallLap.lap_duration
            ? fastestOverallLap.duration_sector_1 / fastestOverallLap.lap_duration
            : 0.33;
        const s2Ratio =
          fastestOverallLap.duration_sector_1 &&
          fastestOverallLap.duration_sector_2 &&
          fastestOverallLap.lap_duration
            ? (fastestOverallLap.duration_sector_1 + fastestOverallLap.duration_sector_2) /
              fastestOverallLap.lap_duration
            : 0.67;
        const built = normalizeTrackPoints(rawLocs, s1Ratio, s2Ratio);
        trackMap = built.trackMap;
        normalizeXYFn = built.normalizeXY;
      }
    } catch {
      // Keep fallback track map
    }
  }

  // If live session right now, fetch latest 4-second car X/Y positions for live track map dots
  const liveCarXY = new Map<number, { x: number; y: number }>();
  if (baseSession.session.isLive && normalizeXYFn) {
    try {
      const windowStart = new Date(Date.now() - 8000).toISOString();
      const latestLocs = await fetchOpenF1Server<OpenF1LocationRaw[]>(
        `/location?session_key=${sessionKey}&date>=${encodeURIComponent(windowStart)}`,
        10
      );
      for (const loc of latestLocs) {
        liveCarXY.set(loc.driver_number, normalizeXYFn(loc.x, loc.y));
      }
    } catch {
      // Fallback to trackProgress dots
    }
  }

  // Pit stops formatted & indexed by driver + lap
  const pitByDriverLap = new Map<string, PitStopItem>();
  const pitStops: PitStopItem[] = rawPits
    .map((p) => {
      const drv = driverByNum.get(p.driver_number);
      const item: PitStopItem = {
        lapNumber: p.lap_number,
        driverNumber: p.driver_number,
        code: drv?.code || `D${p.driver_number}`,
        fullName: drv?.fullName || `Driver #${p.driver_number}`,
        teamColor: drv?.teamColor || "#A1A1AA",
        laneDuration: p.lane_duration ?? p.pit_duration ?? null,
        stopDuration: p.stop_duration ?? null,
        date: p.date,
      };
      pitByDriverLap.set(`${p.driver_number}_${p.lap_number}`, item);
      return item;
    })
    .sort((a, b) => a.lapNumber - b.lapNumber || Date.parse(a.date) - Date.parse(b.date));

  const raceControl: RaceControlItem[] = rawRaceControl
    .map((rc) => ({
      date: rc.date,
      lapNumber: rc.lap_number ?? null,
      category: rc.category || "Other",
      flag: rc.flag ?? null,
      scope: rc.scope ?? null,
      sector: rc.sector ?? null,
      message: rc.message,
    }))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const teamRadio: TeamRadioItem[] = rawTeamRadio
    .map((tr) => {
      const drv = driverByNum.get(tr.driver_number);
      return {
        date: tr.date,
        driverNumber: tr.driver_number,
        code: drv?.code || `D${tr.driver_number}`,
        fullName: drv?.fullName || `Driver #${tr.driver_number}`,
        teamColor: drv?.teamColor || "#A1A1AA",
        recordingUrl: tr.recording_url,
      };
    })
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  // Build stints map
  const stintsByDriver = new Map<number, NormalizedStint[]>();
  for (const s of baseSession.stints) {
    if (!stintsByDriver.has(s.driverNumber)) stintsByDriver.set(s.driverNumber, []);
    stintsByDriver.get(s.driverNumber)!.push(s);
  }

  // Enrich every ReplayFrame into a full LiveTimingFrame with purple/green/yellow sectors & mini-sectors
  let globalBestLap = Infinity;
  let globalBestS1 = Infinity;
  let globalBestS2 = Infinity;
  let globalBestS3 = Infinity;
  let globalTopSpeed = 0;

  const personalBestLap = new Map<number, number>();
  const personalBestS1 = new Map<number, number>();
  const personalBestS2 = new Map<number, number>();
  const personalBestS3 = new Map<number, number>();

  const frames: LiveTimingFrame[] = baseSession.replayFrames.map((frame) => {
    const lapNum = frame.lap;

    // Determine active track flag for this lap from raceControl
    const rcUpToLap = raceControl.filter((r) => (r.lapNumber ?? 0) <= lapNum && r.flag);
    const latestFlagRc = rcUpToLap[0];
    let flagStatus = "GREEN";
    if (latestFlagRc?.flag) {
      const f = latestFlagRc.flag.toUpperCase();
      if (f === "CHEQUERED") flagStatus = "CHEQUERED";
      else if (f === "RED") flagStatus = "RED FLAG";
      else if (latestFlagRc.message.toUpperCase().includes("SAFETY CAR")) flagStatus = "SAFETY CAR";
      else if (latestFlagRc.message.toUpperCase().includes("VIRTUAL SAFETY CAR")) flagStatus = "VSC";
      else if (f.includes("YELLOW")) flagStatus = "YELLOW";
      else flagStatus = f;
    }

    // First pass on this lap: update global & personal bests up to lapNum
    for (const r of frame.rows) {
      const segLap = segLapMap.get(r.driverNumber)?.get(lapNum);
      if (segLap?.lap_duration && segLap.lap_duration > 0 && !segLap.is_pit_out_lap) {
        if (segLap.lap_duration < globalBestLap) globalBestLap = segLap.lap_duration;
        const pb = personalBestLap.get(r.driverNumber) ?? Infinity;
        if (segLap.lap_duration < pb) personalBestLap.set(r.driverNumber, segLap.lap_duration);
      }
      if (segLap?.duration_sector_1 && segLap.duration_sector_1 > 0) {
        if (segLap.duration_sector_1 < globalBestS1) globalBestS1 = segLap.duration_sector_1;
        const pb = personalBestS1.get(r.driverNumber) ?? Infinity;
        if (segLap.duration_sector_1 < pb) personalBestS1.set(r.driverNumber, segLap.duration_sector_1);
      }
      if (segLap?.duration_sector_2 && segLap.duration_sector_2 > 0) {
        if (segLap.duration_sector_2 < globalBestS2) globalBestS2 = segLap.duration_sector_2;
        const pb = personalBestS2.get(r.driverNumber) ?? Infinity;
        if (segLap.duration_sector_2 < pb) personalBestS2.set(r.driverNumber, segLap.duration_sector_2);
      }
      if (segLap?.duration_sector_3 && segLap.duration_sector_3 > 0) {
        if (segLap.duration_sector_3 < globalBestS3) globalBestS3 = segLap.duration_sector_3;
        const pb = personalBestS3.get(r.driverNumber) ?? Infinity;
        if (segLap.duration_sector_3 < pb) personalBestS3.set(r.driverNumber, segLap.duration_sector_3);
      }
      if (segLap?.st_speed && segLap.st_speed > globalTopSpeed) {
        globalTopSpeed = segLap.st_speed;
      }
    }

    const leaderLapSec =
      frame.rows[0]?.lastLapSeconds ||
      baseSession.drivers[0]?.bestLapSeconds ||
      gp.baseLapTimeSeconds;

    const liveRows: LiveTimingRow[] = frame.rows.map((r) => {
      const drv = driverByNum.get(r.driverNumber);
      const drvSegMap = segLapMap.get(r.driverNumber);
      // Use exact lapNum if it has times, else fallback to latest completed lap <= lapNum
      let segLap = drvSegMap?.get(lapNum);
      if (!segLap || (!segLap.duration_sector_1 && !segLap.lap_duration)) {
        for (let k = lapNum; k >= 1; k--) {
          const cand = drvSegMap?.get(k);
          if (cand && (cand.duration_sector_1 || cand.lap_duration)) {
            segLap = cand;
            break;
          }
        }
      }

      const s1 = segLap?.duration_sector_1 ?? null;
      const s2 = segLap?.duration_sector_2 ?? null;
      const s3 = segLap?.duration_sector_3 ?? null;
      const stSpeed = segLap?.st_speed ?? segLap?.i2_speed ?? null;

      const s1Status: SectorStatus =
        s1 === null
          ? "none"
          : s1 <= globalBestS1 + 0.001
          ? "purple"
          : s1 <= (personalBestS1.get(r.driverNumber) ?? Infinity) + 0.001
          ? "green"
          : "yellow";
      const s2Status: SectorStatus =
        s2 === null
          ? "none"
          : s2 <= globalBestS2 + 0.001
          ? "purple"
          : s2 <= (personalBestS2.get(r.driverNumber) ?? Infinity) + 0.001
          ? "green"
          : "yellow";
      const s3Status: SectorStatus =
        s3 === null
          ? "none"
          : s3 <= globalBestS3 + 0.001
          ? "purple"
          : s3 <= (personalBestS3.get(r.driverNumber) ?? Infinity) + 0.001
          ? "green"
          : "yellow";

      const lastLapStatus: SectorStatus =
        r.lastLapSeconds === null
          ? "none"
          : r.lastLapSeconds <= globalBestLap + 0.001
          ? "purple"
          : r.lastLapSeconds <= (personalBestLap.get(r.driverNumber) ?? Infinity) + 0.001
          ? "green"
          : "yellow";

      const pitOnLap = pitByDriverLap.get(`${r.driverNumber}_${lapNum}`);
      const latestPitUpToLap = pitStops
        .filter((p) => p.driverNumber === r.driverNumber && p.lapNumber <= lapNum)
        .slice(-1)[0];

      const drvStints = (stintsByDriver.get(r.driverNumber) || [])
        .filter((s) => s.lapStart <= lapNum)
        .sort((a, b) => a.stintNumber - b.stintNumber)
        .map((s) => ({
          compound: s.compound,
          laps: Math.max(1, Math.min(s.lapEnd, lapNum) - s.lapStart + 1),
        }));

      const progressOffset =
        r.position === 1
          ? 0.02
          : (1.02 - ((r.gapSeconds % Math.max(40, leaderLapSec)) / Math.max(40, leaderLapSec))) % 1;

      return {
        position: r.position,
        gridPosition: drv?.gridPosition,
        driverNumber: r.driverNumber,
        code: r.code,
        fullName: r.fullName,
        teamName: r.teamName,
        teamColor: r.teamColor,
        gapToLeader: r.gapToLeader,
        interval: r.interval,
        gapSeconds: r.gapSeconds,
        lastLapTime: r.lastLapTime,
        lastLapSeconds: r.lastLapSeconds,
        lastLapStatus,
        bestLapTime: r.bestLapTime,
        bestLapSeconds: r.bestLapSeconds,
        isFastestLap: r.isFastestLap,
        s1: s1 !== null ? Number(s1.toFixed(3)) : null,
        s1Status,
        s1Segments: (segLap?.segments_sector_1 || []).map(mapSegmentCode).slice(0, 8),
        s2: s2 !== null ? Number(s2.toFixed(3)) : null,
        s2Status,
        s2Segments: (segLap?.segments_sector_2 || []).map(mapSegmentCode).slice(0, 8),
        s3: s3 !== null ? Number(s3.toFixed(3)) : null,
        s3Status,
        s3Segments: (segLap?.segments_sector_3 || []).map(mapSegmentCode).slice(0, 8),
        speedTrap: stSpeed,
        isTopSpeed: stSpeed !== null && stSpeed >= globalTopSpeed,
        tyreCompound: r.tyreCompound,
        tyreAge: r.tyreAge,
        pitStops: r.pitStops,
        lastPitStopDuration: latestPitUpToLap?.stopDuration ?? latestPitUpToLap?.laneDuration ?? null,
        inPit: Boolean(pitOnLap || segLap?.is_pit_out_lap),
        stintHistory: drvStints,
        status: r.status,
        trackProgress: Number(progressOffset.toFixed(4)),
        liveXY: liveCarXY.get(r.driverNumber) || null,
      };
    });

    return { lap: lapNum, flagStatus, rows: liveRows };
  });

  const latestWeather = rawWeather.length > 0 ? rawWeather[rawWeather.length - 1] : null;
  const bestDriver = drivers.find((d) => d.bestLapSeconds && d.bestLapSeconds <= globalBestLap + 0.05);

  const livePayload: ProLiveTimingPayload = {
    gpId: gp.id,
    round: gp.round,
    mode: "openf1",
    session: baseSession.session,
    availableSessions: baseSession.availableSessions,
    totalLaps: baseSession.totalLaps,
    weather: {
      ...baseSession.weather,
      windDirection: latestWeather?.wind_direction,
    },
    trackMap,
    frames,
    raceControl,
    teamRadio,
    pitStops,
    overallBest: {
      lapSeconds: Number.isFinite(globalBestLap) ? Number(globalBestLap.toFixed(3)) : null,
      lapCode: bestDriver?.code || null,
      s1: Number.isFinite(globalBestS1) ? Number(globalBestS1.toFixed(3)) : null,
      s2: Number.isFinite(globalBestS2) ? Number(globalBestS2.toFixed(3)) : null,
      s3: Number.isFinite(globalBestS3) ? Number(globalBestS3.toFixed(3)) : null,
      speedTrap: globalTopSpeed || null,
    },
  };

  setCached(liveCacheKey, livePayload, baseSession.session.isLive ? 25 : 3600);
  return livePayload;
}

