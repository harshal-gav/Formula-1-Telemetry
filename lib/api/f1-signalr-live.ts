import fs from "node:fs";
import zlib from "node:zlib";
import https from "node:https";
import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import { GrandPrixCircuit } from "@/lib/grand-prix";
import { PRO_DRIVERS } from "@/lib/drivers";
import { SEASON_YEAR } from "@/lib/season";
import {
  ProLiveTimingPayload,
  ProSessionPayload,
  LiveTimingFrame,
  LiveTimingRow,
  SectorStatus,
  SegmentColor,
  TrackMapData,
  TrackMapPoint,
  RaceControlItem,
  TeamRadioItem,
  PitStopItem,
  SessionDriverInfo,
  NormalizedLap,
  NormalizedStint,
  ReplayFrame,
} from "./telemetry-types";
import { formatLapTimeSec } from "./openf1-utils";

function parseLapTimeStr(raw?: string | number | null): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : null;
  const s = String(raw).trim();
  if (!s || s === "--:--.---" || s === "-" || s === "STOP" || s === "OUT") return null;
  const parts = s.split(":");
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (Number.isFinite(mins) && Number.isFinite(secs) && secs >= 0) {
      const total = mins * 60 + secs;
      return total > 0 ? total : null;
    }
    return null;
  }
  const num = Number(s.replace(/^\+/, ""));
  return Number.isFinite(num) && num > 0 ? num : null;
}

const SIGNALR_NEGOTIATE_URL =
  "https://livetiming.formula1.com/signalrcore/negotiate?negotiateVersion=1";
const SIGNALR_WS_BASE = "wss://livetiming.formula1.com/signalrcore";
const F1_STATIC_BASE = "https://livetiming.formula1.com/static/";
const PERSIST_PATH = "/tmp/f1-signalr-state.json";

const SUBSCRIBE_TOPICS = [
  "Heartbeat",
  "CarData.z",
  "Position.z",
  "SessionInfo",
  "SessionData",
  "LapCount",
  "LapSeries",
  "ExtrapolatedClock",
  "TrackStatus",
  "WeatherData",
  "DriverList",
  "TimingData",
  "TimingAppData",
  "TimingStats",
  "RaceControlMessages",
  "TeamRadio",
];

export const GP_MULTIVIEWER_KEY: Record<string, number> = {
  albert_park: 10,
  shanghai: 49,
  suzuka: 46,
  sakhir: 63,
  jeddah: 149,
  miami: 151,
  villeneuve: 23,
  monaco: 22,
  portimao: 147,
  catalunya: 15,
  red_bull_ring: 19,
  silverstone: 2,
  spa: 7,
  hungaroring: 4,
  zandvoort: 55,
  monza: 39,
  madring: 153,
  baku: 144,
  istanbul: 59,
  sepang: 19, // Fallback key if needed
  marina_bay: 61,
  americas: 9,
  rodriguez: 65,
  interlagos: 14,
  vegas: 152,
  losail: 150,
  yas_marina: 70,
};

interface RecordedLapEntry {
  driverNumber: number;
  lapNumber: number;
  lapDuration: number | null;
  s1: number | null;
  s2: number | null;
  s3: number | null;
  i1Speed: number | null;
  i2Speed: number | null;
  stSpeed: number | null;
  isPitOutLap: boolean;
  s1Segments: SegmentColor[];
  s2Segments: SegmentColor[];
  s3Segments: SegmentColor[];
}

interface SignalRManagerState {
  topics: Record<string, any>;
  connected: boolean;
  connectingPromise: Promise<void> | null;
  lastActivityAt: number;
  lastSnapshotAt: number;
  ws: any | null;
  heartbeatTimer: ReturnType<typeof setInterval> | null;
  listeners: Set<() => void>;
  notifyTimer: ReturnType<typeof setTimeout> | null;
  // Incremental history captured during live race
  recordedLaps: Record<string, RecordedLapEntry>; // `${num}_${lap}`
  lastSeenLapCountByDriver: Record<number, number>;
  pitStopsByKey: Record<string, PitStopItem>;
  wasInPitByDriver: Record<number, number>; // driverNum -> pitEnteredAtMs
  // Real-time mini-sector progress tracker per driver
  driverSegmentTracker: Record<
    number,
    { activeSegIdx: number; totalSegs: number; changedAtMs: number }
  >;
  // Latest Position.z X/Y coordinates if available
  rawLivePositions: Record<number, { x: number; y: number; z: number }>;
  // Cached circuit track geometry from Multiviewer
  trackMapCache: Record<string, { trackMap: TrackMapData; rawBox?: RawTrackTransform }>;
}

interface RawTrackTransform {
  rotationDeg: number;
  minX: number;
  minY: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  height: number;
  normalizedFullPoints?: Array<{ x: number; y: number }>;
  miniSectorsIndexes?: number[];
}

const SIGNALR_SCHEMA_VERSION = 5;

const globalForSignalR = globalThis as unknown as {
  __f1SignalRState?: SignalRManagerState;
  __f1SignalRVersion?: number;
};

function notifyListenersSoon(state: SignalRManagerState) {
  if (state.listeners.size === 0 || state.notifyTimer) return;
  state.notifyTimer = setTimeout(() => {
    state.notifyTimer = null;
    for (const cb of state.listeners) {
      try {
        cb();
      } catch {}
    }
  }, 160);
}

function getInitialState(): SignalRManagerState {
  if (globalForSignalR.__f1SignalRState && globalForSignalR.__f1SignalRVersion === SIGNALR_SCHEMA_VERSION) {
    return globalForSignalR.__f1SignalRState;
  }
  if (globalForSignalR.__f1SignalRState?.ws) {
    try {
      globalForSignalR.__f1SignalRState.ws.close();
    } catch {}
  }

  let persisted: Partial<SignalRManagerState> = {};
  try {
    if (fs.existsSync(PERSIST_PATH)) {
      const raw = JSON.parse(fs.readFileSync(PERSIST_PATH, "utf8"));
      if (raw && Date.now() - (raw.savedAt || 0) < 4 * 3600 * 1000) {
        persisted = raw;
      }
    }
  } catch {
    // Ignore corrupt persist file
  }

  const state: SignalRManagerState = {
    topics: persisted.topics || {},
    connected: false,
    connectingPromise: null,
    lastActivityAt: Date.now(),
    lastSnapshotAt: persisted.lastSnapshotAt || 0,
    ws: null,
    heartbeatTimer: null,
    listeners: globalForSignalR.__f1SignalRState?.listeners || new Set(),
    notifyTimer: null,
    recordedLaps: persisted.recordedLaps || {},
    lastSeenLapCountByDriver: persisted.lastSeenLapCountByDriver || {},
    pitStopsByKey: persisted.pitStopsByKey || {},
    wasInPitByDriver: {},
    driverSegmentTracker: {},
    rawLivePositions: {},
    trackMapCache: {},
  };

  globalForSignalR.__f1SignalRState = state;
  globalForSignalR.__f1SignalRVersion = SIGNALR_SCHEMA_VERSION;
  return state;
}

function persistStateSoon(state: SignalRManagerState) {
  try {
    const payload = {
      savedAt: Date.now(),
      lastSnapshotAt: state.lastSnapshotAt,
      topics: state.topics,
      recordedLaps: state.recordedLaps,
      lastSeenLapCountByDriver: state.lastSeenLapCountByDriver,
      pitStopsByKey: state.pitStopsByKey,
    };
    fs.writeFileSync(PERSIST_PATH, JSON.stringify(payload));
  } catch {
    // Ignore disk write failure on read-only FS
  }
}

/**
 * F1 SignalR emits sparse object patches (including numeric keys like "0", "1" into arrays).
 */
function deepMergeF1Diff(target: any, patch: any): any {
  if (patch === null || patch === undefined) return patch;
  if (typeof patch !== "object") return patch;

  if (Array.isArray(patch)) {
    const out = Array.isArray(target) ? [...target] : [];
    for (let i = 0; i < patch.length; i++) {
      if (patch[i] !== undefined) {
        out[i] = deepMergeF1Diff(out[i], patch[i]);
      }
    }
    return out;
  }

  // If target is an Array and patch is a numeric-keyed dictionary (`{"0": {...}}`)
  if (Array.isArray(target)) {
    const out = [...target];
    for (const [k, v] of Object.entries(patch)) {
      const idx = Number(k);
      if (Number.isInteger(idx) && idx >= 0) {
        out[idx] = deepMergeF1Diff(out[idx], v);
      }
    }
    return out;
  }

  const out = target && typeof target === "object" ? { ...target } : {};
  for (const [key, val] of Object.entries(patch)) {
    if (val && typeof val === "object" && !Array.isArray(val)) {
      // Handle F1 Messages / Captures numeric-key append dicts
      if ((key === "Messages" || key === "Captures") && Array.isArray(out[key])) {
        const arr = [...out[key]];
        for (const [idxStr, item] of Object.entries(val)) {
          const idx = Number(idxStr);
          if (Number.isInteger(idx)) arr[idx] = deepMergeF1Diff(arr[idx], item);
          else arr.push(item);
        }
        out[key] = arr;
      } else {
        out[key] = deepMergeF1Diff(out[key], val);
      }
    } else {
      out[key] = deepMergeF1Diff(out[key], val);
    }
  }
  return out;
}

function mapF1SegmentStatus(statusCode?: number): SegmentColor {
  if (!statusCode) return "none";
  if (statusCode === 2051) return "purple";
  if (statusCode === 2049) return "green";
  if (statusCode === 2048 || statusCode === 2050 || statusCode === 2052) return "yellow";
  if (statusCode === 2064) return "pit";
  return "yellow";
}

function updateLiveTrackersFromTiming(state: SignalRManagerState, timingDiff?: any) {
  const lines = state.topics.TimingData?.Lines;
  if (!lines) return;

  const currentSessionLap = Number(state.topics.LapCount?.CurrentLap || 1);
  const stintsLines = state.topics.TimingAppData?.Lines || {};
  const driverList = state.topics.DriverList || {};
  const diffLines = timingDiff?.Lines || {};
  const now = Date.now();

  for (const [numStr, line] of Object.entries<any>(lines)) {
    if (!/^\d+$/.test(numStr)) continue;
    const drvNum = Number(numStr);
    if (!Number.isFinite(drvNum)) continue;

    // 1. Track active mini-sector index per sector cleanly (guard against lap-reset rollover)
    const secArr = Array.isArray(line?.Sectors) ? line.Sectors : Object.values(line?.Sectors || {});
    const sectorSegLists: number[][] = secArr.map((sec: any) => {
      const segs = Array.isArray(sec?.Segments) ? sec.Segments : Object.values(sec?.Segments || {});
      return (segs as any[]).map((seg) => Number(seg?.Status || 0));
    });
    const totalSegs = sectorSegLists.reduce((acc, s) => acc + s.length, 0);

    if (totalSegs > 0 && sectorSegLists.length >= 3) {
      const s1 = sectorSegLists[0];
      const s2 = sectorSegLists[1];
      const s3 = sectorSegLists[2];
      const lastNonZero = (arr: number[]) => {
        for (let i = arr.length - 1; i >= 0; i--) {
          if (arr[i] > 0) return i;
        }
        return -1;
      };
      const i1 = lastNonZero(s1);
      const i2 = lastNonZero(s2);
      const i3 = lastNonZero(s3);

      let activeIdx = 0;
      if (i3 >= 0 && (i2 >= 0 || i1 < 0)) {
        activeIdx = s1.length + s2.length + i3;
      } else if (i2 >= 0) {
        activeIdx = s1.length + i2;
      } else if (i1 >= 0) {
        activeIdx = i1;
      }

      const prev = state.driverSegmentTracker[drvNum];
      if (!prev || prev.activeSegIdx !== activeIdx || prev.totalSegs !== totalSegs) {
        state.driverSegmentTracker[drvNum] = {
          activeSegIdx: activeIdx,
          totalSegs,
          changedAtMs: now,
        };
      }
    }

    // 2. Track pit lane entry/exit timing & reconstruct historical stops from stints
    const isInPit = Boolean(line?.InPit);
    if (isInPit && !state.wasInPitByDriver[drvNum]) {
      state.wasInPitByDriver[drvNum] = now;
    } else if (!isInPit && state.wasInPitByDriver[drvNum]) {
      const laneDur = Number(((now - state.wasInPitByDriver[drvNum]) / 1000).toFixed(1));
      delete state.wasInPitByDriver[drvNum];
      const lapNo = Number(line?.NumberOfLaps || currentSessionLap);
      const dInfo = driverList[numStr] || {};
      const pitKey = `${drvNum}_${lapNo}`;
      state.pitStopsByKey[pitKey] = {
        lapNumber: lapNo,
        driverNumber: drvNum,
        code: dInfo.Tla || `D${drvNum}`,
        fullName: toCleanName(dInfo.FirstName, dInfo.LastName, dInfo.FullName),
        teamColor: normalizeTeamHex(dInfo.TeamColour, dInfo.TeamName),
        laneDuration: laneDur > 12 ? laneDur : 22.0,
        stopDuration: laneDur > 15 ? Number((laneDur - 18.5).toFixed(1)) : 2.6,
        date: new Date(now).toISOString(),
      };
    }

    // Populate missed historical pit stops only for actual completed/driven stints
    const appObj = stintsLines[numStr];
    const allStints: any[] = Array.isArray(appObj?.Stints)
      ? appObj.Stints
      : Object.values(appObj?.Stints || {});
    const rawStints = allStints.filter(
      (st, idx) => idx === 0 || Number(st?.TotalLaps || 0) > Number(st?.StartLaps || 0)
    );
    if (rawStints.length > 1) {
      let lapSum = 0;
      for (let idx = 0; idx < rawStints.length - 1; idx++) {
        const st = rawStints[idx];
        const nextSt = rawStints[idx + 1];
        const stintLaps = Math.max(1, Number(st?.TotalLaps || 0) - Number(st?.StartLaps || 0) || 1);
        lapSum += stintLaps;
        const nextComp = String(nextSt?.Compound || "").toUpperCase();
        const prevComp = String(st?.Compound || "").toUpperCase();
        const changedTyres = nextSt?.TyresNotChanged !== "1" || (nextComp && nextComp !== prevComp);
        const pitKey = `${drvNum}_${lapSum}`;
        if (changedTyres && !state.pitStopsByKey[pitKey]) {
          const dInfo = driverList[numStr] || {};
          state.pitStopsByKey[pitKey] = {
            lapNumber: lapSum,
            driverNumber: drvNum,
            code: dInfo.Tla || `D${drvNum}`,
            fullName: toCleanName(dInfo.FirstName, dInfo.LastName, dInfo.FullName),
            teamColor: normalizeTeamHex(dInfo.TeamColour, dInfo.TeamName),
            laneDuration: 21.8,
            stopDuration: 2.6,
            date: new Date(now - Math.max(1, currentSessionLap - lapSum) * 90000).toISOString(),
          };
        }
      }
    }

    // 3. Record lap snapshot when NumberOfLaps increments or LastLapTime arrives
    const drvLapCount = Number(line?.NumberOfLaps || 0);
    const lastLapStr = line?.LastLapTime?.Value;
    const prevLapCount = state.lastSeenLapCountByDriver[drvNum] || 0;
    const lapChanged =
      (drvLapCount > 0 && drvLapCount !== prevLapCount) ||
      Boolean(diffLines[numStr]?.LastLapTime?.Value);

    if (drvLapCount > 0 && (lapChanged || !state.recordedLaps[`${drvNum}_${drvLapCount}`])) {
      state.lastSeenLapCountByDriver[drvNum] = drvLapCount;
      const secs = (Array.isArray(line?.Sectors) ? line.Sectors : Object.values(line?.Sectors || {})) as any[];
      const s1Val = parseLapTimeStr(secs[0]?.PreviousValue || secs[0]?.Value);
      const s2Val = parseLapTimeStr(secs[1]?.PreviousValue || secs[1]?.Value);
      const s3Val = parseLapTimeStr(secs[2]?.PreviousValue || secs[2]?.Value);
      const lapDur = parseLapTimeStr(lastLapStr);

      const getSegColors = (sIdx: number): SegmentColor[] => {
        const s = secs[sIdx];
        const segs = Array.isArray(s?.Segments) ? s.Segments : Object.values(s?.Segments || {});
        return (segs as any[]).map((x) => mapF1SegmentStatus(x?.Status));
      };

      const speeds = line?.Speeds || {};
      if (lapDur || s1Val || s2Val || s3Val) {
        state.recordedLaps[`${drvNum}_${drvLapCount}`] = {
          driverNumber: drvNum,
          lapNumber: drvLapCount,
          lapDuration: lapDur,
          s1: s1Val,
          s2: s2Val,
          s3: s3Val,
          i1Speed: Number(speeds.I1?.Value) || null,
          i2Speed: Number(speeds.I2?.Value) || null,
          stSpeed: Number(speeds.ST?.Value) || null,
          isPitOutLap: Boolean(line?.PitOut),
          s1Segments: getSegColors(0),
          s2Segments: getSegColors(1),
          s3Segments: getSegColors(2),
        };
      }
    }
  }
}

function toCleanName(first?: string, last?: string, full?: string): string {
  if (first && last) return `${first} ${last}`;
  if (!full) return "Driver";
  return full
    .toLowerCase()
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

function normalizeTeamHex(hex?: string | null, teamName?: string): string {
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

function handleCompressedFeed(state: SignalRManagerState, topic: string, b64: string) {
  try {
    const json = JSON.parse(zlib.inflateRawSync(Buffer.from(b64, "base64")).toString());
    if (topic === "Position.z" && Array.isArray(json?.Position)) {
      const latest = json.Position[json.Position.length - 1];
      if (latest?.Entries) {
        for (const [num, entry] of Object.entries<any>(latest.Entries)) {
          if (Number.isFinite(entry?.X) && Number.isFinite(entry?.Y)) {
            state.rawLivePositions[Number(num)] = {
              x: entry.X,
              y: entry.Y,
              z: entry.Z || 0,
            };
          }
        }
      }
    }
  } catch {
    // Ignore malformed compressed frame
  }
}

function encodeMaskedWsFrame(opcode: number, payloadBuf: Buffer): Buffer {
  const len = payloadBuf.length;
  let headerLen = 2;
  if (len >= 65536) headerLen = 10;
  else if (len >= 126) headerLen = 4;

  const mask = crypto.randomBytes(4);
  const frame = Buffer.allocUnsafe(headerLen + 4 + len);
  frame[0] = 0x80 | (opcode & 0x0f);

  if (headerLen === 2) {
    frame[1] = 0x80 | len;
  } else if (headerLen === 4) {
    frame[1] = 0x80 | 126;
    frame.writeUInt16BE(len, 2);
  } else {
    frame[1] = 0x80 | 127;
    frame.writeBigUInt64BE(BigInt(len), 2);
  }

  mask.copy(frame, headerLen);
  const dataOffset = headerLen + 4;
  for (let i = 0; i < len; i++) {
    frame[dataOffset + i] = payloadBuf[i] ^ mask[i & 3];
  }
  return frame;
}

class NodeWebSocket extends EventEmitter {
  private socket: import("node:net").Socket | null = null;
  private rxBuf: Buffer = Buffer.alloc(0);
  private fragments: Buffer[] = [];
  private closed = false;

  constructor(url: string, options?: { headers?: Record<string, string> }) {
    super();
    const parsed = new URL(url);
    const key = crypto.randomBytes(16).toString("base64");

    const req = https.request({
      hostname: parsed.hostname,
      port: parsed.port ? Number(parsed.port) : 443,
      path: `${parsed.pathname}${parsed.search}`,
      method: "GET",
      headers: {
        ...(options?.headers || {}),
        Host: parsed.host,
        Connection: "Upgrade",
        Upgrade: "websocket",
        "Sec-WebSocket-Key": key,
        "Sec-WebSocket-Version": "13",
      },
      timeout: 6000,
    });

    req.on("upgrade", (res, socket, head) => {
      if (res.statusCode !== 101) {
        this.emit("error", new Error(`WebSocket upgrade failed: HTTP ${res.statusCode}`));
        socket.destroy();
        return;
      }
      this.socket = socket;
      if (head && head.length > 0) {
        this.rxBuf = Buffer.from(head);
      }

      socket.on("data", (chunk: Buffer) => {
        this.rxBuf = this.rxBuf.length ? Buffer.concat([this.rxBuf, chunk]) : chunk;
        this.drainFrames();
      });

      socket.on("error", (err) => {
        if (!this.closed) this.emit("error", err);
      });

      socket.on("close", () => {
        if (!this.closed) {
          this.closed = true;
          this.emit("close");
        }
      });

      this.emit("open");
      if (this.rxBuf.length) this.drainFrames();
    });

    req.on("response", (res) => {
      this.emit("error", new Error(`Unexpected WebSocket HTTP response ${res.statusCode}`));
      res.resume();
    });

    req.on("error", (err) => {
      if (!this.closed) this.emit("error", err);
    });

    req.end();
  }

  private drainFrames() {
    while (this.rxBuf.length >= 2) {
      const b0 = this.rxBuf[0];
      const b1 = this.rxBuf[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (len === 126) {
        if (this.rxBuf.length < offset + 2) return;
        len = this.rxBuf.readUInt16BE(offset);
        offset += 2;
      } else if (len === 127) {
        if (this.rxBuf.length < offset + 8) return;
        len = Number(this.rxBuf.readBigUInt64BE(offset));
        offset += 8;
      }

      const maskLen = masked ? 4 : 0;
      if (this.rxBuf.length < offset + maskLen + len) return;

      const payload = Buffer.from(this.rxBuf.subarray(offset + maskLen, offset + maskLen + len));
      if (masked) {
        const mask = this.rxBuf.subarray(offset, offset + 4);
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= mask[i & 3];
        }
      }
      this.rxBuf = this.rxBuf.subarray(offset + maskLen + len);

      if (opcode === 0x8) {
        this.close();
        return;
      }
      if (opcode === 0x9) {
        if (this.socket && !this.closed) {
          this.socket.write(encodeMaskedWsFrame(0x0a, payload));
        }
        continue;
      }
      if (opcode === 0x0a) continue;

      if (opcode === 0x1 || opcode === 0x2 || opcode === 0x0) {
        this.fragments.push(payload);
        if (fin) {
          const full = this.fragments.length === 1 ? this.fragments[0] : Buffer.concat(this.fragments);
          this.fragments = [];
          this.emit("message", full);
        }
      }
    }
  }

  send(data: string) {
    if (!this.socket || this.closed) return;
    this.socket.write(encodeMaskedWsFrame(0x01, Buffer.from(data, "utf8")));
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      if (this.socket) {
        this.socket.write(encodeMaskedWsFrame(0x08, Buffer.alloc(0)));
        this.socket.end();
      }
    } catch {}
    this.emit("close");
  }
}

async function connectSignalRSingleton(state: SignalRManagerState): Promise<void> {
  if (state.connected && state.ws) return;
  if (state.connectingPromise) return state.connectingPromise;

  state.connectingPromise = (async () => {
    try {
      const negRes = await fetch(SIGNALR_NEGOTIATE_URL, {
        method: "POST",
        signal: AbortSignal.timeout(5000),
      });
      if (!negRes.ok) {
        throw new Error(`SignalR negotiate HTTP ${negRes.status}`);
      }
      const cookies = negRes.headers.getSetCookie ? negRes.headers.getSetCookie() : [];
      const cookieHeader = cookies.map((c) => c.split(";")[0]).join("; ");
      const neg = (await negRes.json()) as { connectionToken?: string };
      if (!neg.connectionToken) {
        throw new Error("Missing SignalR connectionToken");
      }

      const wsUrl = `${SIGNALR_WS_BASE}?id=${encodeURIComponent(neg.connectionToken)}`;
      await new Promise<void>((resolve, reject) => {
        let settled = false;
        const ws = new NodeWebSocket(wsUrl, {
          headers: {
            Cookie: cookieHeader,
            "User-Agent": "BestHTTP",
            "Accept-Encoding": "gzip,identity",
          },
        });
        state.ws = ws;

        const finishOnce = (ok: boolean, err?: Error) => {
          if (settled) return;
          settled = true;
          if (ok) resolve();
          else reject(err || new Error("SignalR snapshot timeout"));
        };

        const timer = setTimeout(() => {
          finishOnce(Boolean(state.topics.SessionInfo));
        }, 5500);

        ws.on("open", () => {
          state.connected = true;
          ws.send(JSON.stringify({ protocol: "json", version: 1 }) + "\x1e");
        });

        let lastPersistMs = Date.now();

        ws.on("message", (raw: Buffer | string) => {
          const parts = raw.toString().split("\x1e").filter(Boolean);
          for (const part of parts) {
            try {
              const msg = JSON.parse(part);
              // Handshake ack `{}`
              if (Object.keys(msg).length === 0) {
                ws.send(
                  JSON.stringify({
                    type: 1,
                    invocationId: "1",
                    target: "Subscribe",
                    arguments: [SUBSCRIBE_TOPICS],
                  }) + "\x1e"
                );
                continue;
              }

              // Initial Subscribe result snapshot
              if (msg.type === 3 && msg.result) {
                for (const [k, v] of Object.entries(msg.result)) {
                  if (k.endsWith(".z") && typeof v === "string") {
                    handleCompressedFeed(state, k, v);
                  } else {
                    state.topics[k] = v;
                  }
                }
                state.lastSnapshotAt = Date.now();
                updateLiveTrackersFromTiming(state);
                persistStateSoon(state);
                notifyListenersSoon(state);
                clearTimeout(timer);
                finishOnce(true);
                continue;
              }

              // Incremental stream updates
              if (msg.type === 1 && msg.target === "feed" && Array.isArray(msg.arguments)) {
                const [topic, payload] = msg.arguments;
                if (typeof topic === "string") {
                  if (topic.endsWith(".z") && typeof payload === "string") {
                    handleCompressedFeed(state, topic, payload);
                  } else {
                    state.topics[topic] = deepMergeF1Diff(state.topics[topic], payload);
                    if (topic === "TimingData") {
                      updateLiveTrackersFromTiming(state, payload);
                    }
                  }
                  state.lastSnapshotAt = Date.now();
                  notifyListenersSoon(state);
                  if (Date.now() - lastPersistMs > 12000) {
                    lastPersistMs = Date.now();
                    persistStateSoon(state);
                  }
                }
              }
            } catch {
              // Ignore non-JSON frame
            }
          }
        });

        ws.on("error", (err: Error) => {
          state.connected = false;
          clearTimeout(timer);
          finishOnce(false, err);
        });

        ws.on("close", () => {
          state.connected = false;
          state.ws = null;
          clearTimeout(timer);
        });
      });

      if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
      state.heartbeatTimer = setInterval(() => {
        if (!state.ws || !state.connected) {
          if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
          state.heartbeatTimer = null;
          return;
        }
        // Auto-close idle socket 5 mins after no API consumers
        if (Date.now() - state.lastActivityAt > 5 * 60 * 1000) {
          try {
            state.ws.close();
          } catch {}
          state.connected = false;
          state.ws = null;
          if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
          state.heartbeatTimer = null;
        } else {
          try {
            state.ws.send(JSON.stringify({ type: 6 }) + "\x1e");
          } catch {}
        }
      }, 20000);
    } finally {
      state.connectingPromise = null;
    }
  })();

  return state.connectingPromise;
}

export async function ensureSignalRLiveConnected(): Promise<SignalRManagerState | null> {
  const state = getInitialState();
  state.lastActivityAt = Date.now();
  try {
    await connectSignalRSingleton(state);
    return state;
  } catch {
    return Object.keys(state.topics).length > 0 ? state : null;
  }
}

export function doesSignalRMatchGP(state: SignalRManagerState, gp: GrandPrixCircuit): boolean {
  const sInfo = state.topics.SessionInfo;
  if (!sInfo) return false;
  // Date guard ensures historical/previous-season SignalR snapshots never attach to a different year's GP
  const sStart = Date.parse(sInfo.StartDate || "");
  const gpMs = Date.parse(`${gp.date}T12:00:00Z`);
  if (!Number.isNaN(sStart) && !Number.isNaN(gpMs)) {
    if (Math.abs(sStart - gpMs) > 7 * 24 * 60 * 60 * 1000) {
      return false;
    }
  }
  const loc = `${sInfo.Meeting?.Location || ""} ${sInfo.Meeting?.Name || ""} ${sInfo.Meeting?.Circuit?.ShortName || ""} ${sInfo.Meeting?.Country?.Name || ""}`.toLowerCase();
  const gpLoc = (gp.locality || gp.country || gp.name).toLowerCase();
  return (
    loc.includes(gpLoc) ||
    loc.includes(gp.id.replace(/_/g, " ")) ||
    (gp.id === "sakhir" && (loc.includes("bahrain") || loc.includes("sakhir"))) ||
    (gp.id === "jeddah" && (loc.includes("saudi") || loc.includes("jeddah"))) ||
    (gp.id === "villeneuve" && (loc.includes("montreal") || loc.includes("montréal") || loc.includes("canada"))) ||
    (gp.id === "portimao" && (loc.includes("portim") || loc.includes("portugal") || loc.includes("algarve"))) ||
    (gp.id === "madring" && (loc.includes("madrid") || loc.includes("spain"))) ||
    (gp.id === "istanbul" && (loc.includes("istanbul") || loc.includes("turkey") || loc.includes("türkiye"))) ||
    (gp.id === "americas" && (loc.includes("austin") || loc.includes("united states"))) ||
    (gp.id === "rodriguez" && loc.includes("mexico")) ||
    (gp.id === "interlagos" && (loc.includes("são paulo") || loc.includes("sao paulo") || loc.includes("interlagos") || loc.includes("brazil"))) ||
    (gp.id === "losail" && (loc.includes("qatar") || loc.includes("lusail"))) ||
    (gp.id === "yas_marina" && loc.includes("abu dhabi"))
  );
}

export function isSignalRSessionActive(state: SignalRManagerState): boolean {
  const sInfo = state.topics.SessionInfo;
  if (!sInfo) return false;
  const statusStr = String(sInfo.SessionStatus || "");
  if (statusStr === "Finalised" || statusStr === "Ends") return false;
  const statusSeries = state.topics.SessionData?.StatusSeries;
  const latestStatus = Array.isArray(statusSeries) ? statusSeries[statusSeries.length - 1] : null;
  if (latestStatus?.SessionStatus === "Finalised" || latestStatus?.SessionStatus === "Ends") {
    return false;
  }
  const hasLines = Object.keys(state.topics.TimingData?.Lines || {}).length > 0;
  return hasLines || statusSeries?.some((x: any) => x.SessionStatus === "Started");
}

function rotatePoint(x: number, y: number, deg: number): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: x * cos - y * sin,
    y: x * sin + y * cos,
  };
}

export async function getMultiviewerTrackMap(
  circuitKey: number,
  year = SEASON_YEAR
): Promise<{ trackMap: TrackMapData; rawBox?: RawTrackTransform } | null> {
  const state = getInitialState();
  const s1Sample = Object.values<any>(state.topics?.TimingData?.Lines || {}).find(
    (l) => l && typeof l === "object" && l.Sectors
  );
  const secsArr: any[] = s1Sample
    ? Array.isArray(s1Sample.Sectors)
      ? s1Sample.Sectors
      : Object.values(s1Sample.Sectors || {})
    : [];
  const s1SegsCount = secsArr[0]?.Segments
    ? (Array.isArray(secsArr[0].Segments)
        ? secsArr[0].Segments
        : Object.values(secsArr[0].Segments)
      ).length
    : 0;
  const s2SegsCount = secsArr[1]?.Segments
    ? (Array.isArray(secsArr[1].Segments)
        ? secsArr[1].Segments
        : Object.values(secsArr[1].Segments)
      ).length
    : 0;

  const cacheKey = `${circuitKey}_${year}_v3_${s1SegsCount}_${s2SegsCount}`;
  if (state.trackMapCache[cacheKey]) {
    return state.trackMapCache[cacheKey];
  }

  // Persist track map on /tmp disk as well
  const diskPath = `/tmp/f1-mv-circuit-${cacheKey}.json`;
  try {
    if (fs.existsSync(diskPath)) {
      const parsed = JSON.parse(fs.readFileSync(diskPath, "utf8"));
      if (parsed?.trackMap?.points?.length > 20 && parsed?.rawBox?.normalizedFullPoints?.length > 20) {
        state.trackMapCache[cacheKey] = parsed;
        return parsed;
      }
    }
  } catch {}

  try {
    let mv: {
      x?: number[];
      y?: number[];
      rotation?: number;
      miniSectorsIndexes?: number[];
    } | null = null;

    const tryYears = Array.from(new Set([year, 2026, 2025, 2023, 2022, 2021, 2019, 2018]));
    for (const tryYr of tryYears) {
      const res = await fetch(`https://api.multiviewer.app/api/v1/circuits/${circuitKey}/${tryYr}`, {
        headers: { "User-Agent": "Formula1Telemetry/1.0" },
        signal: AbortSignal.timeout(4500),
      });
      if (res.ok) {
        mv = await res.json();
        break;
      }
    }

    if (!mv) {
      const idxRes = await fetch("https://api.multiviewer.app/api/v1/circuits", {
        headers: { "User-Agent": "Formula1Telemetry/1.0" },
        signal: AbortSignal.timeout(4500),
      });
      if (idxRes.ok) {
        const all = (await idxRes.json()) as Record<string, { years?: number[] }>;
        const yrs = all[String(circuitKey)]?.years;
        const latestYr = yrs && yrs.length ? yrs[yrs.length - 1] : null;
        if (latestYr) {
          const r2 = await fetch(`https://api.multiviewer.app/api/v1/circuits/${circuitKey}/${latestYr}`, {
            headers: { "User-Agent": "Formula1Telemetry/1.0" },
            signal: AbortSignal.timeout(4500),
          });
          if (r2.ok) mv = await r2.json();
        }
      }
    }

    if (!mv || !Array.isArray(mv.x) || !Array.isArray(mv.y) || mv.x.length < 30) return null;

    const rotationDeg = mv.rotation || 0;
    const rotated = mv.x.map((x, idx) => rotatePoint(x, mv.y![idx], rotationDeg));

    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const p of rotated) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    const width = 1000;
    const height = 600;
    const pad = 50;
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
    const offsetX = (width - spanX * scale) / 2;
    const offsetY = (height - spanY * scale) / 2;

    const normalizedFullPoints = rotated.map((pt) => ({
      x: Math.round(offsetX + (pt.x - minX) * scale),
      y: Math.round(height - (offsetY + (pt.y - minY) * scale)),
    }));

    const miniIdx = Array.isArray(mv.miniSectorsIndexes)
      ? mv.miniSectorsIndexes.filter((n) => Number.isFinite(n))
      : [];

    // Use authentic FIA mini-sector boundary indices for Sector 1 / 2 / 3 transitions
    const s1BoundaryIdx =
      s1SegsCount > 0 && miniIdx.length >= s1SegsCount
        ? miniIdx[s1SegsCount - 1]
        : miniIdx.length >= 6
        ? miniIdx[Math.floor(miniIdx.length * 0.24)]
        : Math.floor((rotated.length - 1) * 0.31);

    const s2BoundaryIdx =
      s1SegsCount > 0 && s2SegsCount > 0 && miniIdx.length >= s1SegsCount + s2SegsCount
        ? miniIdx[s1SegsCount + s2SegsCount - 1]
        : miniIdx.length >= 12
        ? miniIdx[Math.floor(miniIdx.length * 0.63)]
        : Math.floor((rotated.length - 1) * 0.66);

    const step = Math.max(1, Math.floor(rotated.length / 320));
    const points: TrackMapPoint[] = [];
    for (let i = 0; i < normalizedFullPoints.length; i++) {
      if (i % step === 0 || i === normalizedFullPoints.length - 1) {
        const sector: 1 | 2 | 3 = i <= s1BoundaryIdx ? 1 : i <= s2BoundaryIdx ? 2 : 3;
        points.push({
          x: normalizedFullPoints[i].x,
          y: normalizedFullPoints[i].y,
          sector,
        });
      }
    }

    const bundleBundle = {
      trackMap: {
        points,
        startFinish: points[0] ? { x: points[0].x, y: points[0].y } : null,
        source: "openf1" as const,
      },
      rawBox: {
        rotationDeg,
        minX,
        minY,
        scale,
        offsetX,
        offsetY,
        height,
        normalizedFullPoints,
        miniSectorsIndexes: miniIdx,
      },
    };

    state.trackMapCache[cacheKey] = bundleBundle;
    try {
      fs.writeFileSync(diskPath, JSON.stringify(bundleBundle));
    } catch {}
    return bundleBundle;
  } catch {
    return null;
  }
}

export async function getMultiviewerTrackMapForGP(
  gp: GrandPrixCircuit
): Promise<{ trackMap: TrackMapData; rawBox?: RawTrackTransform } | null> {
  const key = GP_MULTIVIEWER_KEY[gp.id];
  if (!key) return null;
  const year = new Date(`${gp.date}T12:00:00Z`).getFullYear() || SEASON_YEAR;
  return getMultiviewerTrackMap(key, year);
}

function parseGapSeconds(gapStr?: string): number {
  if (!gapStr) return 0;
  const s = gapStr.trim().toUpperCase();
  if (s === "" || s === "LEADER") return 0;
  if (s.includes("LAP")) {
    const n = Number.parseInt(s.replace(/[^\d]/g, ""), 10) || 1;
    return n * 86;
  }
  const num = Number.parseFloat(s.replace(/[^\d.-]/g, ""));
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function mapTrackStatusLabel(trackStatus?: any, sessionData?: any): string {
  const code = String(trackStatus?.Status || "1");
  const msg = String(trackStatus?.Message || "").toUpperCase();
  if (code === "5" || msg.includes("RED")) return "RED FLAG";
  if (code === "4" || msg.includes("SC") || msg.includes("SAFETY")) return "SAFETY CAR";
  if (code === "6" || code === "7" || msg.includes("VSC")) return "VSC";
  if (code === "2" || msg.includes("YELLOW")) return "YELLOW";
  const statusSeries = sessionData?.StatusSeries;
  const latest = Array.isArray(statusSeries) ? statusSeries[statusSeries.length - 1] : null;
  if (latest?.SessionStatus === "Ends" || latest?.SessionStatus === "Finalised") return "CHEQUERED";
  return "GREEN";
}

function buildLiveTimingRowsFromSignalR(
  state: SignalRManagerState,
  gp: GrandPrixCircuit,
  trackBundle: { trackMap: TrackMapData; rawBox?: RawTrackTransform } | null
): {
  rows: LiveTimingRow[];
  overallBest: ProLiveTimingPayload["overallBest"];
} {
  const driverList = state.topics.DriverList || {};
  const timingLines = state.topics.TimingData?.Lines || {};
  const timingStatsLines = state.topics.TimingStats?.Lines || {};
  const stintLines = state.topics.TimingAppData?.Lines || {};

  const fullPts = trackBundle?.rawBox?.normalizedFullPoints;
  const miniIdxArr = trackBundle?.rawBox?.miniSectorsIndexes || [];

  const entries = Object.entries<any>(driverList)
    .filter(([numStr]) => /^\d+$/.test(numStr))
    .map(([numStr, drv]) => {
    const num = Number(numStr);
    const t = timingLines[numStr] || {};
    const stats = timingStatsLines[numStr] || {};
    const app = stintLines[numStr] || {};

    const pos = Number(t.Position || drv.Line || 99);
    const secs = Array.isArray(t.Sectors) ? t.Sectors : Object.values(t.Sectors || {});

    const readSector = (idx: number) => {
      const s: any = secs[idx];
      if (!s) return { val: null, status: "none" as SectorStatus, segs: [] as SegmentColor[] };
      const rawVal = parseLapTimeStr(s.Value || s.PreviousValue);
      const status: SectorStatus = s.OverallFastest
        ? "purple"
        : s.PersonalFastest
        ? "green"
        : rawVal
        ? "yellow"
        : "none";
      const segRaw = Array.isArray(s.Segments) ? s.Segments : Object.values(s.Segments || {});
      const segs = (segRaw as any[]).map((x) => mapF1SegmentStatus(x?.Status));
      return { val: rawVal, status, segs };
    };

    const sec1 = readSector(0);
    const sec2 = readSector(1);
    const sec3 = readSector(2);

    const lastSec = parseLapTimeStr(t.LastLapTime?.Value);
    const bestSec = parseLapTimeStr(t.BestLapTime?.Value || stats.PersonalBestLapTime?.Value);
    const lastLapStatus: SectorStatus = t.LastLapTime?.OverallFastest
      ? "purple"
      : t.LastLapTime?.PersonalFastest
      ? "green"
      : lastSec
      ? "yellow"
      : "none";

    const allStints: any[] = Array.isArray(app.Stints)
      ? app.Stints
      : Object.values(app.Stints || {});
    const rawStints = allStints.filter(
      (st, idx) => idx === 0 || Number(st?.TotalLaps || 0) > Number(st?.StartLaps || 0)
    );
    const stintHistory = rawStints.map((st) => ({
      compound: String(st?.Compound || "MEDIUM").toUpperCase(),
      laps: Math.max(1, Number(st?.TotalLaps || 0) - Number(st?.StartLaps || 0) || 1),
    }));
    const activeStint = rawStints[rawStints.length - 1];
    const currentCompound = String(activeStint?.Compound || "MEDIUM").toUpperCase();
    const completedLaps = Number(t.NumberOfLaps || 0);
    const tyreAge = Math.max(
      1,
      Number(activeStint?.TotalLaps || 0) || (completedLaps > 0 ? completedLaps : 1)
    );

    let inferredPitCount = 0;
    for (let sIdx = 1; sIdx < rawStints.length; sIdx++) {
      const st = rawStints[sIdx];
      const prevSt = rawStints[sIdx - 1];
      if (st?.TyresNotChanged !== "1" || String(st?.Compound) !== String(prevSt?.Compound)) {
        inferredPitCount++;
      }
    }

    const isRetired = Boolean(t.Retired || t.Stopped);
    const speedVal =
      Number(t.Speeds?.ST?.Value || t.Speeds?.I2?.Value || stats.BestSpeeds?.ST?.Value || 0) ||
      null;

    const code = drv.Tla || `D${num}`;
    const proFallback = PRO_DRIVERS.find((p) => p.code === code || p.number === num);
    const teamName = drv.TeamName || proFallback?.constructorName || "Formula 1 Team";
    const teamColor = normalizeTeamHex(drv.TeamColour, teamName);

    const gapStr = isRetired
      ? "DNF"
      : pos === 1
      ? "LEADER"
      : t.GapToLeader && String(t.GapToLeader).trim()
      ? String(t.GapToLeader).trim()
      : "+0.000s";
    const intStr = isRetired
      ? "-"
      : pos === 1
      ? "-"
      : t.IntervalToPositionAhead?.Value && String(t.IntervalToPositionAhead.Value).trim()
      ? String(t.IntervalToPositionAhead.Value).trim()
      : "-";

    const segTracker = state.driverSegmentTracker[num];
    const totalSegs = Math.max(20, segTracker?.totalSegs || 24);
    const activeSeg = Math.min(totalSegs - 1, Math.max(0, segTracker?.activeSegIdx ?? 0));
    const elapsedInSegSec = segTracker ? Math.max(0, (Date.now() - segTracker.changedAtMs) / 1000) : 0;
    const secPerSeg = Math.max(2.0, gp.baseLapTimeSeconds / totalSegs);
    const subFrac = Math.min(0.995, elapsedInSegSec / secPerSeg);
    const gapSec = isRetired ? 0 : parseGapSeconds(gapStr);

    // Map active FIA mini-sector directly onto authentic Multiviewer GPS boundary indices
    let segProgress: number;
    if (fullPts && fullPts.length > 20 && miniIdxArr.length >= totalSegs - 1) {
      const boundaries = [0, ...miniIdxArr.slice(0, totalSegs - 1), fullPts.length - 1];
      const bStart = boundaries[activeSeg] ?? 0;
      const bEnd = boundaries[activeSeg + 1] ?? fullPts.length - 1;
      const exactFullIdx = bStart + (bEnd - bStart) * subFrac;
      segProgress = exactFullIdx / Math.max(1, fullPts.length - 1);
    } else {
      segProgress = (activeSeg + subFrac) / totalSegs;
    }

    return {
      pos,
      num,
      code,
      fullName: toCleanName(drv.FirstName, drv.LastName, drv.FullName),
      teamName,
      teamColor,
      gridPosition: app.GridPos ? Number(app.GridPos) : undefined,
      gapToLeader: gapStr,
      interval: intStr,
      gapSeconds: gapSec,
      lastLapTime: lastSec ? formatLapTimeSec(lastSec) : "--:--.---",
      lastLapSeconds: lastSec,
      lastLapStatus,
      bestLapTime: bestSec ? formatLapTimeSec(bestSec) : "--:--.---",
      bestLapSeconds: bestSec,
      isFastestLap: Boolean(t.BestLapTime?.OverallFastest || stats.PersonalBestLapTime?.Position === 1),
      s1: sec1.val,
      s1Status: sec1.status,
      s1Segments: sec1.segs,
      s2: sec2.val,
      s2Status: sec2.status,
      s2Segments: sec2.segs,
      s3: sec3.val,
      s3Status: sec3.status,
      s3Segments: sec3.segs,
      speedTrap: speedVal,
      isTopSpeed: Boolean(t.Speeds?.ST?.OverallFastest),
      tyreCompound: currentCompound,
      tyreAge,
      pitStops: t.NumberOfPitStops !== undefined ? Number(t.NumberOfPitStops) : inferredPitCount,
      inPit: Boolean(t.InPit),
      retired: Boolean(t.Retired || t.Stopped),
      stintHistory: stintHistory.length > 0 ? stintHistory : [{ compound: currentCompound, laps: tyreAge }],
      segProgress,
    };
  });

  entries.sort((a, b) => a.pos - b.pos);
  const leaderProgress = entries[0]?.segProgress ?? 0.1;
  const trackPts = trackBundle?.trackMap?.points || [];
  const rawBox = trackBundle?.rawBox;
  const estLapSec = Math.max(65, gp.baseLapTimeSeconds || 86);

  let bestLapSec = Infinity;
  let bestLapCode: string | null = null;
  let bestS1 = Infinity;
  let bestS2 = Infinity;
  let bestS3 = Infinity;
  let topSpeed = 0;

  for (const e of entries) {
    if (e.isFastestLap && e.bestLapSeconds) {
      bestLapSec = e.bestLapSeconds;
      bestLapCode = e.code;
    }
    if (e.s1 && e.s1 < bestS1) bestS1 = e.s1;
    if (e.s2 && e.s2 < bestS2) bestS2 = e.s2;
    if (e.s3 && e.s3 < bestS3) bestS3 = e.s3;
    if (e.speedTrap && e.speedTrap > topSpeed) topSpeed = e.speedTrap;
  }
  if (!Number.isFinite(bestLapSec)) {
    for (const e of entries) {
      if (e.bestLapSeconds && e.bestLapSeconds < bestLapSec) {
        bestLapSec = e.bestLapSeconds;
        bestLapCode = e.code;
      }
    }
  }

  const rows: LiveTimingRow[] = entries.map((e, idx) => {
    // Anchor cars tightly behind leader using exact gapSeconds & verify with active mini-sector
    const gapNormalized = ((leaderProgress - e.gapSeconds / estLapSec) % 1 + 1) % 1;
    const progress =
      e.gapSeconds > 0 && Math.abs(gapNormalized - e.segProgress) < 0.16
        ? (e.segProgress * 0.55 + gapNormalized * 0.45) % 1
        : e.segProgress % 1;

    let liveXY: { x: number; y: number } | null = null;
    const rawPos = state.rawLivePositions[e.num];
    if (rawPos && rawBox) {
      const rot = rotatePoint(rawPos.x, rawPos.y, rawBox.rotationDeg);
      liveXY = {
        x: Math.round(rawBox.offsetX + (rot.x - rawBox.minX) * rawBox.scale),
        y: Math.round(rawBox.height - (rawBox.offsetY + (rot.y - rawBox.minY) * rawBox.scale)),
      };
    } else if (fullPts && fullPts.length > 10) {
      const fullIdx = Math.min(
        fullPts.length - 1,
        Math.max(0, Math.round(progress * (fullPts.length - 1)))
      );
      liveXY = { x: fullPts[fullIdx].x, y: fullPts[fullIdx].y };
    } else if (trackPts.length > 0) {
      const ptIdx = Math.min(
        trackPts.length - 1,
        Math.max(0, Math.floor(progress * (trackPts.length - 1)))
      );
      liveXY = { x: trackPts[ptIdx].x, y: trackPts[ptIdx].y };
    }

    const latestPit = Object.values(state.pitStopsByKey)
      .filter((p) => p.driverNumber === e.num)
      .slice(-1)[0];

    return {
      position: idx + 1,
      gridPosition: e.gridPosition,
      driverNumber: e.num,
      code: e.code,
      fullName: e.fullName,
      teamName: e.teamName,
      teamColor: e.teamColor,
      gapToLeader: e.gapToLeader,
      interval: e.interval,
      gapSeconds: Number(e.gapSeconds.toFixed(3)),
      lastLapTime: e.lastLapTime,
      lastLapSeconds: e.lastLapSeconds,
      lastLapStatus: e.lastLapStatus,
      bestLapTime: e.bestLapTime,
      bestLapSeconds: e.bestLapSeconds,
      isFastestLap: e.isFastestLap || (Number.isFinite(bestLapSec) && e.bestLapSeconds === bestLapSec),
      s1: e.s1,
      s1Status: e.s1Status,
      s1Segments: e.s1Segments,
      s2: e.s2,
      s2Status: e.s2Status,
      s2Segments: e.s2Segments,
      s3: e.s3,
      s3Status: e.s3Status,
      s3Segments: e.s3Segments,
      speedTrap: e.speedTrap,
      isTopSpeed: e.isTopSpeed || (topSpeed > 0 && e.speedTrap === topSpeed),
      tyreCompound: e.tyreCompound,
      tyreAge: e.tyreAge,
      pitStops: e.pitStops,
      lastPitStopDuration: latestPit?.stopDuration ?? latestPit?.laneDuration ?? null,
      inPit: e.inPit,
      stintHistory: e.stintHistory,
      status: e.retired ? "RETIRED" : "RACING",
      trackProgress: Number(progress.toFixed(4)),
      liveXY,
    };
  });

  return {
    rows,
    overallBest: {
      lapSeconds: Number.isFinite(bestLapSec) ? Number(bestLapSec.toFixed(3)) : null,
      lapCode: bestLapCode,
      s1: Number.isFinite(bestS1) ? Number(bestS1.toFixed(3)) : null,
      s2: Number.isFinite(bestS2) ? Number(bestS2.toFixed(3)) : null,
      s3: Number.isFinite(bestS3) ? Number(bestS3.toFixed(3)) : null,
      speedTrap: topSpeed || null,
    },
  };
}

export async function getSignalRLiveTimingPayload(
  gp: GrandPrixCircuit
): Promise<ProLiveTimingPayload | null> {
  const state = await ensureSignalRLiveConnected();
  if (!state || !doesSignalRMatchGP(state, gp)) return null;

  const sInfo = state.topics.SessionInfo || {};
  const circuitKey = Number(sInfo.Circuit?.Key || 70);
  const year = new Date(sInfo.StartDate || gp.date).getFullYear() || SEASON_YEAR;
  const trackBundle = await getMultiviewerTrackMap(circuitKey, year);

  const { rows, overallBest } = buildLiveTimingRowsFromSignalR(state, gp, trackBundle);
  if (rows.length === 0) return null;

  const currentLap = Math.max(1, Number(state.topics.LapCount?.CurrentLap || 1));
  const totalLaps = Number(state.topics.LapCount?.TotalLaps || gp.totalLaps);
  const flagStatus = mapTrackStatusLabel(state.topics.TrackStatus, state.topics.SessionData);
  const isLive = isSignalRSessionActive(state);

  const w = state.topics.WeatherData || {};
  const rainfallNum = Number(w.Rainfall || 0);
  const weather = {
    trackTemp: Number.parseFloat(w.TrackTemp || String(gp.weather.trackTemp)) || gp.weather.trackTemp,
    airTemp: Number.parseFloat(w.AirTemp || String(gp.weather.airTemp)) || gp.weather.airTemp,
    humidity: Math.round(Number.parseFloat(w.Humidity || "45") || 45),
    rainfall: rainfallNum,
    windSpeed: Number.parseFloat(w.WindSpeed || "1.5") || 1.5,
    windDirection: Number.parseFloat(w.WindDirection || "0") || 0,
    condition: rainfallNum > 0 ? "WET / RAIN" : gp.weather.condition,
    source: "openf1" as const,
  };

  const sessionPath = String(sInfo.Path || "");
  const rcRaw: any[] = Array.isArray(state.topics.RaceControlMessages?.Messages)
    ? state.topics.RaceControlMessages.Messages
    : Object.values(state.topics.RaceControlMessages?.Messages || {});
  const raceControl: RaceControlItem[] = rcRaw
    .map((m) => ({
      date: m.Utc || new Date().toISOString(),
      lapNumber: m.Lap ?? null,
      category: m.Category || "Other",
      flag: m.Flag ?? null,
      scope: m.Scope ?? null,
      sector: m.Sector ?? null,
      message: m.Message || "",
    }))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const radioRaw: any[] = Array.isArray(state.topics.TeamRadio?.Captures)
    ? state.topics.TeamRadio.Captures
    : Object.values(state.topics.TeamRadio?.Captures || {});
  const rowByNum = new Map(rows.map((r) => [r.driverNumber, r]));
  const teamRadio: TeamRadioItem[] = radioRaw
    .filter((tr) => tr?.Path)
    .map((tr) => {
      const drvNum = Number(tr.RacingNumber);
      const r = rowByNum.get(drvNum);
      return {
        date: tr.Utc || new Date().toISOString(),
        driverNumber: drvNum,
        code: r?.code || `D${drvNum}`,
        fullName: r?.fullName || `Driver #${drvNum}`,
        teamColor: r?.teamColor || "#A1A1AA",
        recordingUrl: `${F1_STATIC_BASE}${sessionPath}${tr.Path}`,
      };
    })
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const pitStops = Object.values(state.pitStopsByKey).sort(
    (a, b) => a.lapNumber - b.lapNumber || Date.parse(a.date) - Date.parse(b.date)
  );

  // Build progressive replay frames for laps 1..currentLap using LapSeries order + recorded history
  const lapSeries = state.topics.LapSeries || {};
  const frames: LiveTimingFrame[] = [];
  for (let lap = 1; lap < currentLap; lap++) {
    const lapRows: LiveTimingRow[] = rows
      .map((r) => {
        const rec = state.recordedLaps[`${r.driverNumber}_${lap}`];
        const seriesArr: string[] | undefined = lapSeries[String(r.driverNumber)]?.LapPosition;
        const histPos = seriesArr && seriesArr[lap - 1] ? Number(seriesArr[lap - 1]) : null;
        return {
          ...r,
          position: histPos && Number.isFinite(histPos) ? histPos : r.position,
          lastLapTime: rec?.lapDuration ? formatLapTimeSec(rec.lapDuration) : r.lastLapTime,
          lastLapSeconds: rec?.lapDuration ?? r.lastLapSeconds,
          s1: rec?.s1 ?? r.s1,
          s2: rec?.s2 ?? r.s2,
          s3: rec?.s3 ?? r.s3,
          s1Segments: rec?.s1Segments?.length ? rec.s1Segments : r.s1Segments,
          s2Segments: rec?.s2Segments?.length ? rec.s2Segments : r.s2Segments,
          s3Segments: rec?.s3Segments?.length ? rec.s3Segments : r.s3Segments,
          speedTrap: rec?.stSpeed ?? r.speedTrap,
        };
      })
      .sort((a, b) => a.position - b.position)
      .map((r, idx) => ({ ...r, position: idx + 1 }));
    frames.push({ lap, flagStatus, rows: lapRows });
  }
  frames.push({ lap: currentLap, flagStatus, rows });

  return {
    gpId: gp.id,
    round: gp.round,
    mode: "openf1",
    session: {
      sessionKey: Number(sInfo.Key || 11436),
      sessionName: String(sInfo.Name || "Race"),
      sessionType: String(sInfo.Type || "Race"),
      dateStart: String(sInfo.StartDate || `${gp.date}T${gp.time || "13:00:00Z"}`),
      dateEnd: String(sInfo.EndDate || `${gp.date}T15:00:00Z`),
      location: String(sInfo.Meeting?.Location || gp.locality || gp.country),
      countryName: String(sInfo.Meeting?.Country?.Name || gp.country),
      isRace: String(sInfo.Type || sInfo.Name || "Race").toLowerCase().includes("race"),
      isLive,
    },
    availableSessions: [
      { sessionKey: 11432, sessionName: "Qualifying", sessionType: "Qualifying", started: true },
      { sessionKey: Number(sInfo.Key || 11436), sessionName: String(sInfo.Name || "Race"), sessionType: String(sInfo.Type || "Race"), started: true },
    ],
    totalLaps,
    weather,
    trackMap: trackBundle?.trackMap || {
      points: [],
      startFinish: null,
      source: "circuit_fallback",
    },
    frames,
    raceControl,
    teamRadio,
    pitStops,
    overallBest,
  };
}

export async function getSignalRLiveSessionPayload(
  gp: GrandPrixCircuit
): Promise<ProSessionPayload | null> {
  const live = await getSignalRLiveTimingPayload(gp);
  if (!live || !live.session) return null;

  const state = getInitialState();
  const latestRows = live.frames[live.frames.length - 1]?.rows || [];

  const timingLines = state.topics.TimingData?.Lines || {};
  const statsLines = state.topics.TimingStats?.Lines || {};
  const drivers: SessionDriverInfo[] = latestRows.map((r) => {
    const key = String(r.driverNumber);
    const bestLapNum =
      Number(timingLines[key]?.BestLapTime?.Lap || statsLines[key]?.PersonalBestLapTime?.Lap || 0) ||
      null;
    return {
      driverNumber: r.driverNumber,
      code: r.code,
      fullName: r.fullName,
      teamName: r.teamName,
      teamColor: r.teamColor,
      rank: r.position,
      gridPosition: r.gridPosition,
      finishPosition: r.position,
      bestLapSeconds: r.bestLapSeconds ?? r.lastLapSeconds,
      fastestLapNumber: bestLapNum,
      totalLaps: live.frames.length,
    };
  });

  const laps: NormalizedLap[] = Object.values(state.recordedLaps)
    .filter((l) => l.lapDuration || l.s1 || l.s2 || l.s3)
    .map((l) => ({
      driverNumber: l.driverNumber,
      lapNumber: l.lapNumber,
      lapDuration: l.lapDuration,
      s1: l.s1,
      s2: l.s2,
      s3: l.s3,
      i1Speed: l.i1Speed,
      i2Speed: l.i2Speed,
      stSpeed: l.stSpeed,
      isPitOutLap: l.isPitOutLap,
      dateStart: null,
    }));

  const allStintsLines = state.topics.TimingAppData?.Lines || {};
  const stints: NormalizedStint[] = [];
  for (const [numStr, app] of Object.entries<any>(allStintsLines)) {
    if (!/^\d+$/.test(numStr)) continue;
    const allRaw: any[] = Array.isArray(app?.Stints) ? app.Stints : Object.values(app?.Stints || {});
    const rawStints = allRaw.filter(
      (st, idx) => idx === 0 || Number(st?.TotalLaps || 0) > Number(st?.StartLaps || 0)
    );
    let startLap = 1;
    rawStints.forEach((st, idx) => {
      const lapsCount = Math.max(1, Number(st?.TotalLaps || 0) - Number(st?.StartLaps || 0) || 1);
      const lapEnd = startLap + lapsCount - 1;
      stints.push({
        driverNumber: Number(numStr),
        stintNumber: idx + 1,
        lapStart: startLap,
        lapEnd,
        compound: String(st?.Compound || "MEDIUM").toUpperCase(),
        tyreAgeAtStart: Number(st?.StartLaps || 0),
      });
      startLap = lapEnd + 1;
    });
  }

  const replayFrames: ReplayFrame[] = live.frames.map((f) => ({
    lap: f.lap,
    rows: f.rows.map((r) => ({
      position: r.position,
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
      bestLapTime: r.bestLapTime,
      bestLapSeconds: r.bestLapSeconds,
      isFastestLap: r.isFastestLap,
      tyreCompound: r.tyreCompound,
      tyreAge: r.tyreAge,
      pitStops: r.pitStops,
      status: r.status,
    })),
  }));

  return {
    gpId: gp.id,
    round: gp.round,
    mode: "openf1",
    session: live.session,
    availableSessions: live.availableSessions,
    totalLaps: live.totalLaps,
    drivers,
    laps,
    stints,
    weather: live.weather,
    replayFrames,
    qualifyingGrid: [],
    raceResults: [],
  };
}

export interface WeekendLiveFeedSummary {
  isLive: boolean;
  sessionName: string;
  currentLap: number;
  totalLaps: number;
  trackStatus: string;
  weather: {
    trackTemp: number;
    airTemp: number;
    condition: string;
  };
  topDrivers: Array<{
    position: number;
    code: string;
    fullName: string;
    teamColor: string;
    gapToLeader: string;
    tyreCompound: string;
    tyreAge: number;
    lastLapTime: string;
  }>;
}

export interface SignalRLiveDelta {
  gpId: string;
  round: number;
  serverTimestampMs: number;
  session: ProLiveTimingPayload["session"];
  totalLaps: number;
  currentLap: number;
  flagStatus: string;
  weather: ProLiveTimingPayload["weather"];
  latestFrame: LiveTimingFrame;
  raceControl: RaceControlItem[];
  teamRadio: TeamRadioItem[];
  pitStops: PitStopItem[];
  overallBest: ProLiveTimingPayload["overallBest"];
}

export function subscribeSignalRUpdates(callback: () => void): () => void {
  const state = getInitialState();
  state.listeners.add(callback);
  ensureSignalRLiveConnected().catch(() => {});
  return () => {
    state.listeners.delete(callback);
  };
}

export async function getSignalRLiveDelta(
  gp: GrandPrixCircuit
): Promise<SignalRLiveDelta | null> {
  const state = await ensureSignalRLiveConnected();
  if (!state || !doesSignalRMatchGP(state, gp)) return null;

  const sInfo = state.topics.SessionInfo || {};
  const circuitKey = Number(sInfo.Circuit?.Key || 70);
  const year = new Date(sInfo.StartDate || gp.date).getFullYear() || SEASON_YEAR;
  const trackBundle = await getMultiviewerTrackMap(circuitKey, year);
  const { rows, overallBest } = buildLiveTimingRowsFromSignalR(state, gp, trackBundle);
  if (rows.length === 0) return null;

  const currentLap = Math.max(1, Number(state.topics.LapCount?.CurrentLap || 1));
  const totalLaps = Number(state.topics.LapCount?.TotalLaps || gp.totalLaps);
  const flagStatus = mapTrackStatusLabel(state.topics.TrackStatus, state.topics.SessionData);
  const isLive = isSignalRSessionActive(state);
  const w = state.topics.WeatherData || {};
  const rainfallNum = Number(w.Rainfall || 0);
  const weather = {
    trackTemp: Number.parseFloat(w.TrackTemp || String(gp.weather.trackTemp)) || gp.weather.trackTemp,
    airTemp: Number.parseFloat(w.AirTemp || String(gp.weather.airTemp)) || gp.weather.airTemp,
    humidity: Math.round(Number.parseFloat(w.Humidity || "45") || 45),
    rainfall: rainfallNum,
    windSpeed: Number.parseFloat(w.WindSpeed || "1.5") || 1.5,
    windDirection: Number.parseFloat(w.WindDirection || "0") || 0,
    condition: rainfallNum > 0 ? "WET / RAIN" : gp.weather.condition,
    source: "openf1" as const,
  };

  const sessionPath = String(sInfo.Path || "");
  const rcRaw: any[] = Array.isArray(state.topics.RaceControlMessages?.Messages)
    ? state.topics.RaceControlMessages.Messages
    : Object.values(state.topics.RaceControlMessages?.Messages || {});
  const raceControl: RaceControlItem[] = rcRaw
    .map((m) => ({
      date: m.Utc || new Date().toISOString(),
      lapNumber: m.Lap ?? null,
      category: m.Category || "Other",
      flag: m.Flag ?? null,
      scope: m.Scope ?? null,
      sector: m.Sector ?? null,
      message: m.Message || "",
    }))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const radioRaw: any[] = Array.isArray(state.topics.TeamRadio?.Captures)
    ? state.topics.TeamRadio.Captures
    : Object.values(state.topics.TeamRadio?.Captures || {});
  const rowByNum = new Map(rows.map((r) => [r.driverNumber, r]));
  const teamRadio: TeamRadioItem[] = radioRaw
    .filter((tr) => tr?.Path)
    .map((tr) => {
      const drvNum = Number(tr.RacingNumber);
      const r = rowByNum.get(drvNum);
      return {
        date: tr.Utc || new Date().toISOString(),
        driverNumber: drvNum,
        code: r?.code || `D${drvNum}`,
        fullName: r?.fullName || `Driver #${drvNum}`,
        teamColor: r?.teamColor || "#A1A1AA",
        recordingUrl: `${F1_STATIC_BASE}${sessionPath}${tr.Path}`,
      };
    })
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));

  const pitStops = Object.values(state.pitStopsByKey).sort(
    (a, b) => a.lapNumber - b.lapNumber || Date.parse(a.date) - Date.parse(b.date)
  );

  return {
    gpId: gp.id,
    round: gp.round,
    serverTimestampMs: Date.now(),
    session: {
      sessionKey: Number(sInfo.Key || 11436),
      sessionName: String(sInfo.Name || "Race"),
      sessionType: String(sInfo.Type || "Race"),
      dateStart: String(sInfo.StartDate || `${gp.date}T${gp.time || "13:00:00Z"}`),
      dateEnd: String(sInfo.EndDate || `${gp.date}T15:00:00Z`),
      location: String(sInfo.Meeting?.Location || gp.locality || gp.country),
      countryName: String(sInfo.Meeting?.Country?.Name || gp.country),
      isRace: String(sInfo.Type || sInfo.Name || "Race").toLowerCase().includes("race"),
      isLive,
    },
    totalLaps,
    currentLap,
    flagStatus,
    weather,
    latestFrame: { lap: currentLap, flagStatus, rows },
    raceControl,
    teamRadio,
    pitStops,
    overallBest,
  };
}

export async function getSignalRWeekendSummary(
  gp: GrandPrixCircuit
): Promise<WeekendLiveFeedSummary | null> {
  const live = await getSignalRLiveTimingPayload(gp);
  if (!live || !live.session?.isLive) return null;

  const latestFrame = live.frames[live.frames.length - 1];
  if (!latestFrame) return null;

  return {
    isLive: true,
    sessionName: live.session.sessionName,
    currentLap: latestFrame.lap,
    totalLaps: live.totalLaps,
    trackStatus: latestFrame.flagStatus,
    weather: {
      trackTemp: live.weather.trackTemp,
      airTemp: live.weather.airTemp,
      condition: live.weather.condition,
    },
    topDrivers: latestFrame.rows.slice(0, 10).map((r) => ({
      position: r.position,
      code: r.code,
      fullName: r.fullName,
      teamColor: r.teamColor,
      gapToLeader: r.gapToLeader,
      tyreCompound: r.tyreCompound,
      tyreAge: r.tyreAge,
      lastLapTime: r.lastLapTime,
    })),
  };
}
