export interface TelemetrySessionInfo {
  sessionKey: number;
  sessionName: string;
  sessionType: string;
  dateStart: string;
  dateEnd: string;
  location: string;
  countryName: string;
  isRace: boolean;
  isLive: boolean;
}

export interface AvailableSessionOption {
  sessionKey: number;
  sessionName: string;
  sessionType: string;
  started: boolean;
}

export interface SessionDriverInfo {
  driverNumber: number;
  code: string;
  fullName: string;
  teamName: string;
  teamColor: string;
  rank: number;
  gridPosition?: number;
  finishPosition?: number;
  bestLapSeconds: number | null;
  fastestLapNumber: number | null;
  totalLaps: number;
}

export interface NormalizedLap {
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
  dateStart: string | null;
}

export interface NormalizedStint {
  driverNumber: number;
  stintNumber: number;
  lapStart: number;
  lapEnd: number;
  compound: string;
  tyreAgeAtStart: number;
}

export interface SessionWeatherSummary {
  trackTemp: number;
  airTemp: number;
  humidity: number;
  rainfall: number;
  windSpeed: number;
  condition: string;
  source: "openf1" | "circuit";
}

export interface ReplayFrameRow {
  position: number;
  driverNumber: number;
  code: string;
  fullName: string;
  teamName: string;
  teamColor: string;
  gapToLeader: string;
  interval: string;
  gapSeconds: number;
  lastLapTime: string;
  lastLapSeconds: number | null;
  bestLapTime: string;
  bestLapSeconds: number | null;
  isFastestLap: boolean;
  tyreCompound: string;
  tyreAge: number;
  pitStops: number;
  status: "RACING" | "RETIRED";
}

export interface ReplayFrame {
  lap: number;
  rows: ReplayFrameRow[];
}

export interface QualifyingGridEntry {
  driverNumber: number;
  code: string;
  fullName: string;
  constructorId: string;
  constructorName: string;
  teamColor: string;
  gridPosition: number;
  bestLapSeconds: number | null;
  bestLapFormatted: string;
  gapToPoleSeconds: number;
}

export interface RaceResultEntry {
  position: number;
  driverNumber: number;
  code: string;
  fullName: string;
  constructorName: string;
  gridPosition: number;
  status: string;
  timeText: string;
}

export interface ProSessionPayload {
  gpId: string;
  round: number;
  mode: "openf1" | "projected";
  session: TelemetrySessionInfo | null;
  availableSessions: AvailableSessionOption[];
  totalLaps: number;
  drivers: SessionDriverInfo[];
  laps: NormalizedLap[];
  stints: NormalizedStint[];
  weather: SessionWeatherSummary;
  replayFrames: ReplayFrame[];
  qualifyingGrid: QualifyingGridEntry[];
  raceResults: RaceResultEntry[];
}

export interface TracePoint {
  distance: number;
  progressPct: number;
  speed1: number;
  throttle1: number;
  brake1: number;
  gear1: number;
  rpm1: number;
  drs1: number;
  speed2: number;
  throttle2: number;
  brake2: number;
  gear2: number;
  rpm2: number;
  drs2: number;
  deltaSeconds: number; // time1(d) - time2(d): negative means Driver 1 is ahead
}

export interface TraceDriverMeta {
  driverNumber: number;
  code: string;
  fullName: string;
  teamName: string;
  teamColor: string;
  lapNumber: number;
  lapDuration: number | null;
  s1: number | null;
  s2: number | null;
  s3: number | null;
  topSpeed: number;
  avgSpeed: number;
  fullThrottlePct: number;
  brakingPct: number;
}

export interface ProTracePayload {
  mode: "openf1" | "projected";
  sessionKey: number | null;
  sessionName: string;
  lapDistanceMeters: number;
  driver1: TraceDriverMeta;
  driver2: TraceDriverMeta;
  points: TracePoint[];
}

// ============================================================================
// Pitwall Live Timing Console Types
// ============================================================================

export type SegmentColor = "purple" | "green" | "yellow" | "pit" | "none";
export type SectorStatus = "purple" | "green" | "yellow" | "none";

export interface TrackMapPoint {
  x: number;
  y: number;
  sector: 1 | 2 | 3;
}

export interface TrackMapData {
  points: TrackMapPoint[];
  startFinish: { x: number; y: number } | null;
  source: "openf1" | "circuit_fallback";
}

export interface RaceControlItem {
  date: string;
  lapNumber: number | null;
  category: string;
  flag: string | null;
  scope: string | null;
  sector: number | null;
  message: string;
}

export interface TeamRadioItem {
  date: string;
  driverNumber: number;
  code: string;
  fullName: string;
  teamColor: string;
  recordingUrl: string;
}

export interface PitStopItem {
  lapNumber: number;
  driverNumber: number;
  code: string;
  fullName: string;
  teamColor: string;
  laneDuration: number | null;
  stopDuration: number | null;
  date: string;
}

export interface LiveTimingRow {
  position: number;
  gridPosition?: number;
  driverNumber: number;
  code: string;
  fullName: string;
  teamName: string;
  teamColor: string;
  gapToLeader: string;
  interval: string;
  gapSeconds: number;
  lastLapTime: string;
  lastLapSeconds: number | null;
  lastLapStatus: SectorStatus;
  bestLapTime: string;
  bestLapSeconds: number | null;
  isFastestLap: boolean;
  s1: number | null;
  s1Status: SectorStatus;
  s1Segments: SegmentColor[];
  s2: number | null;
  s2Status: SectorStatus;
  s2Segments: SegmentColor[];
  s3: number | null;
  s3Status: SectorStatus;
  s3Segments: SegmentColor[];
  speedTrap: number | null;
  isTopSpeed: boolean;
  tyreCompound: string;
  tyreAge: number;
  pitStops: number;
  lastPitStopDuration: number | null;
  inPit: boolean;
  stintHistory: Array<{ compound: string; laps: number }>;
  status: "RACING" | "RETIRED";
  trackProgress: number; // 0..1 position along trackMap.points
  liveXY?: { x: number; y: number } | null;
}

export interface LiveTimingFrame {
  lap: number;
  flagStatus: string;
  rows: LiveTimingRow[];
}

export interface ProLiveTimingPayload {
  gpId: string;
  round: number;
  mode: "openf1" | "projected";
  session: TelemetrySessionInfo | null;
  availableSessions: AvailableSessionOption[];
  totalLaps: number;
  weather: SessionWeatherSummary & { windDirection?: number };
  trackMap: TrackMapData;
  frames: LiveTimingFrame[];
  raceControl: RaceControlItem[];
  teamRadio: TeamRadioItem[];
  pitStops: PitStopItem[];
  overallBest: {
    lapSeconds: number | null;
    lapCode: string | null;
    s1: number | null;
    s2: number | null;
    s3: number | null;
    speedTrap: number | null;
  };
}
