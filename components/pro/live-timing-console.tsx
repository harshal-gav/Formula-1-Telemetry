"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGP } from "@/context/gp-context";
import {
  useProLiveTiming,
  useProTelemetryTrace,
  resolvePairColors,
} from "@/hooks/use-pro-telemetry";
import {
  LiveTimingRow,
  ProLiveTimingPayload,
  SectorStatus,
  SegmentColor,
  TrackMapPoint,
} from "@/lib/api/telemetry-types";
import { formatLapTimeSec } from "@/lib/api/openf1-utils";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from "recharts";
import {
  Radio,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Thermometer,
  Wind,
  CloudRain,
  Flag,
  Map as MapIcon,
  Volume2,
  Square,
  AlertTriangle,
  Search,
  Activity,
  Loader2,
  Timer,
  Gauge,
} from "lucide-react";

function sectorTextClass(status: SectorStatus): string {
  switch (status) {
    case "purple":
      return "text-purple-400 font-bold";
    case "green":
      return "text-emerald-400 font-semibold";
    case "yellow":
      return "text-amber-300";
    default:
      return "text-zinc-400";
  }
}

function segmentBgClass(seg: SegmentColor): string {
  switch (seg) {
    case "purple":
      return "bg-purple-500";
    case "green":
      return "bg-emerald-500";
    case "yellow":
      return "bg-amber-400";
    case "pit":
      return "bg-sky-400";
    default:
      return "bg-zinc-800";
  }
}

function tyreBadgeClass(compound: string): string {
  switch (compound.toUpperCase()) {
    case "SOFT":
      return "bg-red-600 text-white border-red-400";
    case "MEDIUM":
      return "bg-amber-400 text-black border-amber-300";
    case "HARD":
      return "bg-zinc-100 text-black border-white";
    case "INTERMEDIATE":
      return "bg-emerald-500 text-black border-emerald-300";
    case "WET":
      return "bg-blue-500 text-white border-blue-300";
    default:
      return "bg-zinc-700 text-white border-zinc-500";
  }
}

function flagBannerStyle(flagStatus: string): string {
  const f = flagStatus.toUpperCase();
  if (f.includes("RED")) return "bg-red-600/20 text-red-300 border-red-500/50";
  if (f.includes("SAFETY") || f.includes("VSC") || f.includes("YELLOW")) {
    return "bg-amber-500/20 text-amber-300 border-amber-500/50";
  }
  if (f.includes("CHEQUERED")) return "bg-zinc-100/15 text-white border-zinc-300/40";
  if (f.includes("PRE-EVENT")) return "bg-cyan-500/15 text-cyan-300 border-cyan-500/30";
  return "bg-emerald-500/15 text-emerald-300 border-emerald-500/40";
}

function buildSectorPaths(points: TrackMapPoint[]) {
  if (points.length < 3) return { s1: "", s2: "", s3: "", full: "" };
  const full =
    points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ") + " Z";

  const makeSectorPath = (sectorNum: 1 | 2 | 3) => {
    const indices: number[] = [];
    points.forEach((p, idx) => {
      if (p.sector === sectorNum) indices.push(idx);
    });
    if (indices.length === 0) return "";
    // Include one bridge point after the sector so segments join seamlessly
    const lastIdx = indices[indices.length - 1];
    const pts = indices.map((idx) => points[idx]);
    if (lastIdx + 1 < points.length) pts.push(points[lastIdx + 1]);
    else if (sectorNum === 3) pts.push(points[0]);
    return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  };

  return {
    s1: makeSectorPath(1),
    s2: makeSectorPath(2),
    s3: makeSectorPath(3),
    full,
  };
}

function sampleTrackPointAtProgress(
  points: TrackMapPoint[],
  progress: number
): { x: number; y: number } {
  if (points.length === 0) return { x: 500, y: 300 };
  if (points.length === 1) return { x: points[0].x, y: points[0].y };
  const norm = ((progress % 1) + 1) % 1;
  const exact = norm * points.length;
  const idx0 = Math.floor(exact) % points.length;
  const idx1 = (idx0 + 1) % points.length;
  const frac = exact - Math.floor(exact);
  return {
    x: points[idx0].x + (points[idx1].x - points[idx0].x) * frac,
    y: points[idx0].y + (points[idx1].y - points[idx0].y) * frac,
  };
}

export function LiveTimingConsole() {
  const { selectedGP } = useGP();
  const queryClient = useQueryClient();
  const [sessionType, setSessionType] = useState<string>("auto");
  const [livePolling, setLivePolling] = useState<boolean>(false);
  const [sseConnected, setSseConnected] = useState<boolean>(false);
  const [currentLap, setCurrentLap] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2 | 4>(1);
  const [selectedDriverNum, setSelectedDriverNum] = useState<number | null>(null);
  const [driverFilter, setDriverFilter] = useState<string>("");
  const [sideTab, setSideTab] = useState<"rc" | "radio" | "pits">("rc");
  const [showSectorColors, setShowSectorColors] = useState<boolean>(true);
  const [showAllMapCars, setShowAllMapCars] = useState<boolean>(true);
  const [playingRadioUrl, setPlayingRadioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const carGroupRefs = useRef<Map<number, SVGGElement>>(new Map());
  const renderedProgRef = useRef<Map<number, number>>(new Map());
  const animTargetsRef = useRef<
    Map<number, { progress: number; lapSec: number; receivedAtMs: number }>
  >(new Map());

  useEffect(() => {
    setSessionType("auto");
    setIsPlaying(false);
    setSelectedDriverNum(null);
    setPlayingRadioUrl(null);
    if (audioRef.current) {
      audioRef.current.pause();
    }
  }, [selectedGP.id]);

  const { data: liveData, isLoading, isFetching } = useProLiveTiming(
    selectedGP.id,
    selectedGP.round,
    sessionType,
    livePolling,
    sseConnected
  );

  const isLiveNow = Boolean(liveData?.session?.isLive);

  // Automatically enable live streaming when watching an active session
  useEffect(() => {
    setLivePolling(isLiveNow);
    if (!isLiveNow) setSseConnected(false);
  }, [isLiveNow]);

  // Hybrid real-time sync: SSE locally (0-lag), lightweight Edge-cached ?slim=1 polling in production (-95% Vercel CPU/Transfer)
  useEffect(() => {
    const canStream =
      isLiveNow &&
      livePolling &&
      (sessionType === "auto" || sessionType.toLowerCase() === "race");
    if (!canStream) {
      setSseConnected(false);
      return;
    }

    const qKey = ["pro", "live", selectedGP.id, selectedGP.round ?? 0, sessionType] as const;

    const applySlimDelta = (delta: any) => {
      if (!delta?.latestFrame) return;
      const recvAt = Date.now();
      for (const r of delta.latestFrame.rows as LiveTimingRow[]) {
        animTargetsRef.current.set(r.driverNumber, {
          progress: r.trackProgress,
          lapSec: Math.max(65, r.lastLapSeconds || selectedGP.baseLapTimeSeconds || 86),
          receivedAtMs: recvAt,
        });
      }

      queryClient.setQueryData<ProLiveTimingPayload>(qKey, (prev) => {
        if (!prev) return prev;
        const nextFrames = [...prev.frames];
        const existingIdx = nextFrames.findIndex((f) => f.lap === delta.latestFrame.lap);
        if (existingIdx >= 0) {
          nextFrames[existingIdx] = delta.latestFrame;
        } else {
          nextFrames.push(delta.latestFrame);
        }
        return {
          ...prev,
          session: delta.session || prev.session,
          totalLaps: delta.totalLaps ?? prev.totalLaps,
          weather: delta.weather || prev.weather,
          frames: nextFrames,
          raceControl: delta.raceControl ?? prev.raceControl,
          teamRadio: delta.teamRadio ?? prev.teamRadio,
          pitStops: delta.pitStops ?? prev.pitStops,
          overallBest: delta.overallBest ?? prev.overallBest,
        };
      });
    };

    const allowSSE =
      process.env.NEXT_PUBLIC_ENABLE_SSE === "1" ||
      (typeof window !== "undefined" &&
        (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1"));

    if (allowSSE) {
      const url = `/api/telemetry/live/stream?gpId=${encodeURIComponent(selectedGP.id)}&round=${selectedGP.round}`;
      const es = new EventSource(url);
      es.onopen = () => setSseConnected(true);
      es.onmessage = (evt) => {
        try {
          setSseConnected(true);
          applySlimDelta(JSON.parse(evt.data));
        } catch {}
      };
      es.onerror = () => setSseConnected(false);
      return () => {
        es.close();
        setSseConnected(false);
      };
    }

    // Production Vercel mode: Edge-coalesced 4s slim (~7KB) refresh, paused when tab hidden
    let stopped = false;
    const pollSlim = async () => {
      if (stopped || (typeof document !== "undefined" && document.visibilityState !== "visible")) return;
      try {
        const res = await fetch(
          `/api/telemetry/live?gpId=${encodeURIComponent(selectedGP.id)}&round=${selectedGP.round}&sessionType=${encodeURIComponent(sessionType)}&slim=1`
        );
        if (res.ok) applySlimDelta(await res.json());
      } catch {}
    };

    const timer = setInterval(pollSlim, 4000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [isLiveNow, livePolling, selectedGP.id, selectedGP.round, selectedGP.baseLapTimeSeconds, sessionType, queryClient]);
  const isRealOpenF1 = liveData?.mode === "openf1";
  const frames = liveData?.frames || [];
  const totalLaps = frames.length || liveData?.totalLaps || selectedGP.totalLaps;
  const startedSessions = (liveData?.availableSessions || []).filter((s) => s.started);
  const latestFrameLap = frames[frames.length - 1]?.lap ?? 1;

  // Snap to latest lap whenever session/GP switches or live polling updates
  useEffect(() => {
    if (!isPlaying && frames.length > 0) {
      setCurrentLap(latestFrameLap);
    }
  }, [selectedGP.id, sessionType, latestFrameLap, frames.length, isPlaying]);

  // Playback loop
  useEffect(() => {
    if (!isPlaying || frames.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentLap((prev) => {
        if (prev >= totalLaps) {
          setIsPlaying(false);
          return totalLaps;
        }
        return prev + 1;
      });
    }, 1300 / playbackSpeed);
    return () => clearInterval(timer);
  }, [isPlaying, playbackSpeed, totalLaps, frames.length]);

  const activeFrame =
    frames.find((f) => f.lap === currentLap) || frames[frames.length - 1];
  const allRows: LiveTimingRow[] = activeFrame?.rows || [];

  // Default selected driver to P2 (for comparison vs P1) or P1
  const focusedDriver = useMemo(() => {
    if (allRows.length === 0) return null;
    if (selectedDriverNum !== null) {
      return allRows.find((r) => r.driverNumber === selectedDriverNum) || allRows[0];
    }
    return allRows[1] || allRows[0];
  }, [allRows, selectedDriverNum]);

  const referenceLeader = useMemo(() => {
    if (allRows.length === 0) return null;
    if (focusedDriver && allRows[0].driverNumber === focusedDriver.driverNumber) {
      return allRows[1] || allRows[0];
    }
    return allRows[0];
  }, [allRows, focusedDriver]);

  // Head-to-head telemetry trace for focusedDriver vs referenceLeader
  const { data: headToHeadTrace, isFetching: traceFetching } = useProTelemetryTrace({
    gpId: selectedGP.id,
    sessionType,
    sessionKey: liveData?.session?.sessionKey,
    driver1: focusedDriver?.driverNumber,
    driver2: referenceLeader?.driverNumber,
    isLive: isLiveNow,
    enabled: Boolean(
      liveData &&
        focusedDriver &&
        referenceLeader &&
        focusedDriver.driverNumber !== referenceLeader.driverNumber
    ),
  });

  const [traceColor1, traceColor2] = resolvePairColors(
    focusedDriver?.teamColor || "#27F4D2",
    referenceLeader?.teamColor || "#FF8000"
  );

  const filteredRows = useMemo(() => {
    if (!driverFilter) return allRows;
    const term = driverFilter.toLowerCase();
    return allRows.filter(
      (r) =>
        r.code.toLowerCase().includes(term) ||
        r.fullName.toLowerCase().includes(term) ||
        r.teamName.toLowerCase().includes(term) ||
        String(r.driverNumber) === term
    );
  }, [allRows, driverFilter]);

  const trackPoints = liveData?.trackMap?.points || [];
  const trackPaths = useMemo(() => buildSectorPaths(trackPoints), [trackPoints]);

  // Seed smooth car interpolation targets whenever live frame updates
  useEffect(() => {
    const latestFrame = frames[frames.length - 1];
    if (!latestFrame) return;
    const nowMs = Date.now();
    for (const r of latestFrame.rows) {
      animTargetsRef.current.set(r.driverNumber, {
        progress: r.trackProgress,
        lapSec: Math.max(65, r.lastLapSeconds || selectedGP.baseLapTimeSeconds || 86),
        receivedAtMs: nowMs,
      });
    }
  }, [frames, selectedGP.baseLapTimeSeconds]);

  // 60fps requestAnimationFrame polyline follower (smooth curve tracking, zero chord-cutting lag)
  useEffect(() => {
    const activeAnimating =
      isLiveNow &&
      !isPlaying &&
      currentLap === latestFrameLap &&
      trackPoints.length >= 3;
    if (!activeAnimating) return;

    let rafId = 0;
    let lastTick = performance.now();

    const animate = (nowRaf: number) => {
      const dt = Math.min(0.1, Math.max(0.001, (nowRaf - lastTick) / 1000));
      lastTick = nowRaf;
      const nowWall = Date.now();

      for (const [drvNum, el] of carGroupRefs.current.entries()) {
        const target = animTargetsRef.current.get(drvNum);
        if (!target) continue;
        const elapsedSinceServer = Math.min(3.5, Math.max(0, (nowWall - target.receivedAtMs) / 1000));
        const predicted = (target.progress + elapsedSinceServer / target.lapSec) % 1;
        const cur = renderedProgRef.current.get(drvNum) ?? predicted;
        const diff = ((predicted - cur + 1.5) % 1) - 0.5;
        const next = (cur + diff * Math.min(1, dt * 8.0) + 1) % 1;
        renderedProgRef.current.set(drvNum, next);
        const pt = sampleTrackPointAtProgress(trackPoints, next);
        el.setAttribute("transform", `translate(${pt.x.toFixed(1)}, ${pt.y.toFixed(1)})`);
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [isLiveNow, isPlaying, currentLap, latestFrameLap, trackPoints]);

  // Compute initial/replay map coordinates for each car
  const mapCars = useMemo(() => {
    const list = showAllMapCars ? allRows : allRows.slice(0, 10);
    return list
      .filter((r) => r.status === "RACING")
      .map((row) => {
        if (isLiveNow && row.liveXY && (isPlaying || currentLap !== latestFrameLap)) {
          return { row, x: row.liveXY.x, y: row.liveXY.y };
        }
        if (trackPoints.length > 0) {
          const pt = sampleTrackPointAtProgress(trackPoints, row.trackProgress);
          return { row, x: pt.x, y: pt.y };
        }
        if (row.liveXY) return { row, x: row.liveXY.x, y: row.liveXY.y };
        return null;
      })
      .filter((item): item is { row: LiveTimingRow; x: number; y: number } => Boolean(item));
  }, [allRows, showAllMapCars, isLiveNow, isPlaying, currentLap, latestFrameLap, trackPoints]);

  // Filtered Race Control messages up to currentLap
  const visibleRaceControl = useMemo(() => {
    const rc = liveData?.raceControl || [];
    return rc.filter((m) => m.lapNumber === null || m.lapNumber <= currentLap).slice(0, 40);
  }, [liveData?.raceControl, currentLap]);

  const toggleAudio = (url: string) => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.onended = () => setPlayingRadioUrl(null);
    }
    if (playingRadioUrl === url) {
      audioRef.current.pause();
      setPlayingRadioUrl(null);
    } else {
      audioRef.current.src = url;
      audioRef.current.play().catch((err) => {
        console.warn("Audio playback failed:", err);
        setPlayingRadioUrl(null);
      });
      setPlayingRadioUrl(url);
    }
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const togglePlay = () => {
    if (!isPlaying && currentLap >= totalLaps) {
      setCurrentLap(1);
    }
    setIsPlaying(!isPlaying);
  };

  return (
    <div className="space-y-5">
      {/* 1. TOP PITWALL STATUS & CONTROL BAR */}
      <Card className="border-zinc-800 bg-carbon-900/95 shadow-2xl">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            {/* Session + Track Flag Status */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div
                className={`px-3 py-1 rounded-md border text-xs font-mono font-extrabold uppercase flex items-center gap-1.5 ${flagBannerStyle(
                  activeFrame?.flagStatus || "GREEN"
                )}`}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>{activeFrame?.flagStatus || "GREEN"}</span>
              </div>

              <Badge
                variant={isLiveNow ? "racing" : "secondary"}
                className={`text-[10px] font-mono uppercase ${
                  isLiveNow
                    ? "bg-red-600 text-white animate-pulse"
                    : isRealOpenF1
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : ""
                }`}
              >
                {isLiveNow
                  ? "LIVE TIMING • AUTO SYNC"
                  : isRealOpenF1
                  ? `${liveData?.session?.sessionName?.toUpperCase()} ARCHIVE`
                  : "PRE-EVENT MODEL"}
              </Badge>

              {startedSessions.length > 0 && (
                <select
                  aria-label="Live Timing Session Selector"
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value)}
                  className="bg-zinc-950 border border-zinc-700 rounded-md px-2.5 py-1 text-xs font-mono text-white cursor-pointer"
                >
                  <option value="auto">Auto ({liveData?.session?.sessionName || "Best"})</option>
                  {startedSessions.map((s) => (
                    <option key={s.sessionKey} value={s.sessionName}>
                      {s.sessionName}
                    </option>
                  ))}
                </select>
              )}

              {isLiveNow && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setLivePolling(!livePolling)}
                  className={`h-7 text-[11px] font-mono ${
                    livePolling ? "border-emerald-500/50 text-emerald-300" : "text-zinc-400"
                  }`}
                >
                  <Radio className={`w-3 h-3 mr-1 ${livePolling ? "animate-pulse" : ""}`} />
                  {livePolling ? (sseConnected ? "LIVE STREAM" : "Live ON") : "Live Paused"}
                </Button>
              )}

              {(isLoading || (isFetching && !liveData && !sseConnected)) && (
                <span className="text-[11px] font-mono text-amber-400 flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> Connecting
                </span>
              )}
            </div>

            {/* Weather & Conditions Strip */}
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono bg-zinc-950/90 px-3 py-1.5 rounded-lg border border-zinc-800">
              <span className="flex items-center gap-1 text-zinc-300">
                <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                Track: <strong className="text-white">{liveData?.weather?.trackTemp ?? selectedGP.weather.trackTemp}°C</strong>
              </span>
              <span className="flex items-center gap-1 text-zinc-300">
                Air: <strong className="text-white">{liveData?.weather?.airTemp ?? selectedGP.weather.airTemp}°C</strong>
              </span>
              <span className="flex items-center gap-1 text-zinc-300">
                <CloudRain className="w-3.5 h-3.5 text-sky-400" />
                Hum: <strong className="text-white">{liveData?.weather?.humidity ?? 45}%</strong>
              </span>
              <span className="flex items-center gap-1 text-zinc-300">
                <Wind className="w-3.5 h-3.5 text-cyan-400" />
                {liveData?.weather?.windSpeed ?? 2.4} m/s
              </span>
            </div>
          </div>

          {/* Replay Scrub Controls + Session Purple Best Highlights */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-3 border-t border-zinc-800/70">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant={isPlaying ? "destructive" : "racing"}
                size="sm"
                onClick={togglePlay}
                disabled={frames.length <= 1}
                className="h-8 gap-1.5 font-mono text-xs font-bold cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {isPlaying ? "PAUSE" : "REPLAY"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentLap((p) => Math.max(1, p - 1));
                }}
                className="h-8 w-8 p-0"
                title="Previous Lap"
              >
                <SkipBack className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentLap((p) => Math.min(totalLaps, p + 1));
                }}
                className="h-8 w-8 p-0"
                title="Next Lap"
              >
                <SkipForward className="w-3.5 h-3.5" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentLap(1);
                }}
                className="h-8 w-8 p-0"
                title="Restart Lap 1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>

              <div className="flex items-center bg-zinc-950 rounded border border-zinc-800 p-0.5">
                {([1, 2, 4] as const).map((spd) => (
                  <button
                    key={spd}
                    onClick={() => setPlaybackSpeed(spd)}
                    className={`px-2 py-0.5 text-[10px] font-mono rounded cursor-pointer ${
                      playbackSpeed === spd ? "bg-zinc-800 text-white font-bold" : "text-zinc-500"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2.5 ml-1">
                <span className="font-mono text-xs font-bold text-white">
                  LAP {currentLap} / {totalLaps}
                </span>
                <input
                  type="range"
                  min={1}
                  max={Math.max(1, totalLaps)}
                  value={currentLap}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setCurrentLap(Number(e.target.value));
                  }}
                  className="w-32 sm:w-44 accent-racing-red cursor-pointer"
                />
              </div>
            </div>

            {/* Session Overall Purple Bests */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono bg-zinc-950/70 px-3 py-1.5 rounded-lg border border-zinc-800/80">
              <span className="text-purple-400 font-bold">
                FL: {formatLapTimeSec(liveData?.overallBest?.lapSeconds)}{" "}
                {liveData?.overallBest?.lapCode ? `(${liveData.overallBest.lapCode})` : ""}
              </span>
              <span className="text-zinc-600">•</span>
              <span className="text-zinc-300">
                S1: <strong className="text-purple-400">{liveData?.overallBest?.s1?.toFixed(3) ?? "--"}</strong>
              </span>
              <span className="text-zinc-300">
                S2: <strong className="text-purple-400">{liveData?.overallBest?.s2?.toFixed(3) ?? "--"}</strong>
              </span>
              <span className="text-zinc-300">
                S3: <strong className="text-purple-400">{liveData?.overallBest?.s3?.toFixed(3) ?? "--"}</strong>
              </span>
              <span className="text-zinc-300">
                Trap: <strong className="text-purple-400">{liveData?.overallBest?.speedTrap ?? "--"} km/h</strong>
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. MAIN SPLIT GRID: TIMING TOWER + TRACK MAP & FEEDS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: LIVE TIMING TOWER WITH MINI-SECTORS */}
        <Card className="xl:col-span-8 border-zinc-800 bg-carbon-900/95 shadow-2xl overflow-hidden">
          <CardHeader className="py-3 px-4 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm font-bold text-white uppercase tracking-wide">
                Live Timing Tower &amp; Mini-Sector Matrix
              </CardTitle>
              <CardDescription className="text-[11px] text-zinc-400 font-mono">
                Click any driver row to highlight on track map &amp; inspect head-to-head ECU trace vs P1. Purple = Session Best • Green = Personal Best • Yellow = Slower.
              </CardDescription>
            </div>
            <div className="relative shrink-0">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Filter driver..."
                value={driverFilter}
                onChange={(e) => setDriverFilter(e.target.value)}
                className="pl-8 pr-3 py-1 bg-zinc-950 border border-zinc-800 rounded text-xs font-mono text-white placeholder-zinc-500 focus:outline-none focus:ring-1 focus:ring-racing-red w-40"
              />
            </div>
          </CardHeader>

          <CardContent className="p-0">
            {isLoading ? (
              <div className="py-24 flex items-center justify-center text-xs font-mono text-zinc-400">
                <Loader2 className="w-4 h-4 animate-spin mr-2 text-racing-red" />
                Loading OpenF1 live timing streams...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-[11px]">
                  <thead className="bg-zinc-950 text-zinc-400 text-[10px] uppercase tracking-wider border-b border-zinc-800">
                    <tr>
                      <th className="py-2 px-2 text-center w-10">Pos</th>
                      <th className="py-2 px-2">Driver</th>
                      <th className="py-2 px-2 text-right">Gap / Int</th>
                      <th className="py-2 px-2 text-center">Tyre</th>
                      <th className="py-2 px-2 text-right">Last / Best</th>
                      <th className="py-2 px-2 text-center">S1 (Mini)</th>
                      <th className="py-2 px-2 text-center">S2 (Mini)</th>
                      <th className="py-2 px-2 text-center">S3 (Mini)</th>
                      <th className="py-2 px-2 text-right">Trap</th>
                      <th className="py-2 px-2 text-center">Pit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60">
                    {filteredRows.map((row) => {
                      const isSelected = focusedDriver?.driverNumber === row.driverNumber;
                      const posDelta =
                        row.gridPosition && row.gridPosition > 0
                          ? row.gridPosition - row.position
                          : 0;

                      return (
                        <tr
                          key={row.driverNumber}
                          onClick={() => setSelectedDriverNum(row.driverNumber)}
                          className={`cursor-pointer transition-colors ${
                            isSelected
                              ? "bg-racing-red/15 hover:bg-racing-red/20"
                              : "hover:bg-zinc-800/40"
                          } ${row.status === "RETIRED" ? "opacity-50" : ""}`}
                        >
                          {/* POS & Grid Delta */}
                          <td className="py-2 px-2 text-center">
                            <span
                              className={`font-extrabold block ${
                                row.position === 1
                                  ? "text-amber-400"
                                  : row.position <= 3
                                  ? "text-white"
                                  : "text-zinc-300"
                              }`}
                            >
                              {row.position}
                            </span>
                            {posDelta !== 0 && (
                              <span
                                className={`text-[9px] block ${
                                  posDelta > 0 ? "text-emerald-400" : "text-red-400"
                                }`}
                              >
                                {posDelta > 0 ? `▲${posDelta}` : `▼${Math.abs(posDelta)}`}
                              </span>
                            )}
                          </td>

                          {/* DRIVER */}
                          <td className="py-2 px-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-1 h-7 rounded-full shrink-0"
                                style={{ backgroundColor: row.teamColor }}
                              />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-white">{row.code}</span>
                                  <span className="text-[10px] text-zinc-500">#{row.driverNumber}</span>
                                  {row.inPit && (
                                    <span className="px-1 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[9px] font-bold">
                                      PIT
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-zinc-500 truncate block max-w-[125px]">
                                  {row.teamName}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* GAP / INTERVAL */}
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            <span className="font-bold text-zinc-100 block">{row.gapToLeader}</span>
                            <span className="text-[10px] text-zinc-500 block">{row.interval}</span>
                          </td>

                          {/* TYRE & STINT AGE */}
                          <td className="py-2 px-2 text-center">
                            <div className="inline-flex items-center gap-1">
                              <span
                                className={`w-5 h-5 rounded-full border text-[10px] font-extrabold inline-flex items-center justify-center ${tyreBadgeClass(
                                  row.tyreCompound
                                )}`}
                              >
                                {row.tyreCompound[0]}
                              </span>
                              <span className="text-zinc-300 text-[10px]">{row.tyreAge}L</span>
                            </div>
                            {row.stintHistory.length > 1 && (
                              <div className="text-[9px] text-zinc-500 mt-0.5">
                                {row.stintHistory.map((s) => s.compound[0]).join("→")}
                              </div>
                            )}
                          </td>

                          {/* LAST / BEST LAP */}
                          <td className="py-2 px-2 text-right whitespace-nowrap">
                            <span className={`block ${sectorTextClass(row.lastLapStatus)}`}>
                              {row.lastLapTime}
                            </span>
                            <span
                              className={`text-[10px] block ${
                                row.isFastestLap ? "text-purple-400 font-bold" : "text-zinc-500"
                              }`}
                            >
                              {row.bestLapTime}
                            </span>
                          </td>

                          {/* SECTOR 1 + MINI-SECTORS */}
                          <td className="py-2 px-1.5 text-center">
                            <span className={`block ${sectorTextClass(row.s1Status)}`}>
                              {row.s1 !== null ? row.s1.toFixed(3) : "--"}
                            </span>
                            <div className="flex items-center justify-center gap-0.5 mt-1">
                              {(row.s1Segments.length > 0
                                ? row.s1Segments
                                : Array(6).fill("none")
                              ).map((seg, i) => (
                                <span
                                  key={i}
                                  className={`w-1.5 h-1.5 rounded-[1px] ${segmentBgClass(seg)}`}
                                />
                              ))}
                            </div>
                          </td>

                          {/* SECTOR 2 + MINI-SECTORS */}
                          <td className="py-2 px-1.5 text-center">
                            <span className={`block ${sectorTextClass(row.s2Status)}`}>
                              {row.s2 !== null ? row.s2.toFixed(3) : "--"}
                            </span>
                            <div className="flex items-center justify-center gap-0.5 mt-1">
                              {(row.s2Segments.length > 0
                                ? row.s2Segments
                                : Array(6).fill("none")
                              ).map((seg, i) => (
                                <span
                                  key={i}
                                  className={`w-1.5 h-1.5 rounded-[1px] ${segmentBgClass(seg)}`}
                                />
                              ))}
                            </div>
                          </td>

                          {/* SECTOR 3 + MINI-SECTORS */}
                          <td className="py-2 px-1.5 text-center">
                            <span className={`block ${sectorTextClass(row.s3Status)}`}>
                              {row.s3 !== null ? row.s3.toFixed(3) : "--"}
                            </span>
                            <div className="flex items-center justify-center gap-0.5 mt-1">
                              {(row.s3Segments.length > 0
                                ? row.s3Segments
                                : Array(6).fill("none")
                              ).map((seg, i) => (
                                <span
                                  key={i}
                                  className={`w-1.5 h-1.5 rounded-[1px] ${segmentBgClass(seg)}`}
                                />
                              ))}
                            </div>
                          </td>

                          {/* SPEED TRAP */}
                          <td className="py-2 px-2 text-right">
                            <span
                              className={
                                row.isTopSpeed
                                  ? "text-purple-400 font-bold"
                                  : "text-zinc-300"
                              }
                            >
                              {row.speedTrap ?? "--"}
                            </span>
                          </td>

                          {/* PIT STOPS */}
                          <td className="py-2 px-2 text-center">
                            <span className="text-zinc-200 font-bold block">{row.pitStops}</span>
                            {row.lastPitStopDuration && (
                              <span className="text-[9px] text-amber-400 block">
                                {row.lastPitStopDuration.toFixed(1)}s
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* RIGHT COLUMN: INTERACTIVE TRACK MAP + RACE CONTROL / TEAM RADIO / PIT LOGS */}
        <div className="xl:col-span-4 space-y-5">
          {/* Interactive Circuit Track Map */}
          <Card className="border-zinc-800 bg-carbon-900/95 shadow-2xl">
            <CardHeader className="py-3 px-4 border-b border-zinc-800">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-sm font-bold text-white flex items-center gap-1.5">
                  <MapIcon className="w-4 h-4 text-racing-red" />
                  Live Circuit Tracker
                </CardTitle>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setShowSectorColors(!showSectorColors)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                      showSectorColors
                        ? "bg-zinc-800 text-white border-zinc-600"
                        : "bg-zinc-950 text-zinc-500 border-zinc-800"
                    }`}
                  >
                    Sectors
                  </button>
                  <button
                    onClick={() => setShowAllMapCars(!showAllMapCars)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono border cursor-pointer ${
                      showAllMapCars
                        ? "bg-zinc-800 text-white border-zinc-600"
                        : "bg-zinc-950 text-zinc-500 border-zinc-800"
                    }`}
                  >
                    {showAllMapCars ? "All Cars" : "Top 10"}
                  </button>
                </div>
              </div>
              <CardDescription className="text-[11px] font-mono text-zinc-400">
                {selectedGP.circuitName} •{" "}
                {liveData?.trackMap?.source === "openf1"
                  ? isLiveNow
                    ? "Official F1 Live Track & Mini-Sector Telemetry"
                    : "Official OpenF1 GPS Track Geometry"
                  : "Circuit Geometry"}
              </CardDescription>
            </CardHeader>

            <CardContent className="p-3">
              <div className="relative rounded-xl bg-zinc-950 border border-zinc-800/80 overflow-hidden">
                <svg viewBox="0 0 1000 600" className="w-full h-64 sm:h-72">
                  {/* Track shadow base */}
                  {trackPaths.full && (
                    <path
                      d={trackPaths.full}
                      fill="none"
                      stroke="#18181b"
                      strokeWidth="22"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}

                  {/* Colored sectors or monochrome */}
                  {showSectorColors ? (
                    <>
                      {trackPaths.s1 && (
                        <path
                          d={trackPaths.s1}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={0.75}
                        />
                      )}
                      {trackPaths.s2 && (
                        <path
                          d={trackPaths.s2}
                          fill="none"
                          stroke="#f59e0b"
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={0.75}
                        />
                      )}
                      {trackPaths.s3 && (
                        <path
                          d={trackPaths.s3}
                          fill="none"
                          stroke="#a855f7"
                          strokeWidth="7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={0.75}
                        />
                      )}
                    </>
                  ) : (
                    trackPaths.full && (
                      <path
                        d={trackPaths.full}
                        fill="none"
                        stroke="#52525b"
                        strokeWidth="7"
                        strokeLinejoin="round"
                      />
                    )
                  )}

                  {/* Start/Finish Marker */}
                  {liveData?.trackMap?.startFinish && (
                    <g>
                      <circle
                        cx={liveData.trackMap.startFinish.x}
                        cy={liveData.trackMap.startFinish.y}
                        r="10"
                        fill="#ffffff"
                        stroke="#e10600"
                        strokeWidth="3"
                      />
                      <text
                        x={liveData.trackMap.startFinish.x + 14}
                        y={liveData.trackMap.startFinish.y + 4}
                        fill="#e4e4e7"
                        fontSize="18"
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        S/F
                      </text>
                    </g>
                  )}

                  {/* Car Position Markers */}
                  {mapCars.map(({ row, x, y }) => {
                    const isFocused = focusedDriver?.driverNumber === row.driverNumber;
                    const isSmoothLive =
                      isLiveNow &&
                      !isPlaying &&
                      currentLap === latestFrameLap &&
                      trackPoints.length >= 3;
                    return (
                      <g
                        key={row.driverNumber}
                        ref={(el) => {
                          if (el) {
                            carGroupRefs.current.set(row.driverNumber, el);
                            if (!renderedProgRef.current.has(row.driverNumber)) {
                              renderedProgRef.current.set(row.driverNumber, row.trackProgress);
                            }
                            if (!el.getAttribute("transform")) {
                              el.setAttribute("transform", `translate(${x}, ${y})`);
                            }
                          } else {
                            carGroupRefs.current.delete(row.driverNumber);
                          }
                        }}
                        transform={isSmoothLive ? undefined : `translate(${x}, ${y})`}
                        onClick={() => setSelectedDriverNum(row.driverNumber)}
                        className="cursor-pointer"
                      >
                        {isFocused && (
                          <circle
                            cx={0}
                            cy={0}
                            r="22"
                            fill="none"
                            stroke="#ffffff"
                            strokeWidth="3"
                            strokeDasharray="4 3"
                          />
                        )}
                        <circle
                          cx={0}
                          cy={0}
                          r={isFocused ? "12" : "9"}
                          fill={row.teamColor}
                          stroke="#09090b"
                          strokeWidth="2.5"
                        />
                        {(isFocused || row.position <= 5 || !showAllMapCars) && (
                          <g>
                            <rect
                              x={12}
                              y={-12}
                              width="48"
                              height="22"
                              rx="4"
                              fill="#09090b"
                              fillOpacity="0.9"
                              stroke={isFocused ? "#ffffff" : row.teamColor}
                              strokeWidth="1.5"
                            />
                            <text
                              x={36}
                              y={3}
                              textAnchor="middle"
                              fill="#ffffff"
                              fontSize="14"
                              fontFamily="monospace"
                              fontWeight="bold"
                            >
                              {row.code}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {/* Sector Legend Overlay */}
                <div className="flex items-center justify-between px-3 py-1.5 bg-zinc-900/80 border-t border-zinc-800 text-[10px] font-mono text-zinc-400">
                  <div className="flex items-center gap-3">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-sky-400" /> S1
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-amber-400" /> S2
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-purple-400" /> S3
                    </span>
                  </div>
                  {focusedDriver && (
                    <span className="text-white font-bold">
                      P{focusedDriver.position} {focusedDriver.code} • {focusedDriver.gapToLeader}
                    </span>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tabbed Race Control / Team Radio / Pit Stops */}
          <Card className="border-zinc-800 bg-carbon-900/95 shadow-2xl">
            <CardHeader className="p-3 border-b border-zinc-800">
              <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-1 rounded-lg border border-zinc-800">
                <button
                  onClick={() => setSideTab("rc")}
                  className={`py-1.5 rounded text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                    sideTab === "rc" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Race Control ({visibleRaceControl.length})
                </button>
                <button
                  onClick={() => setSideTab("radio")}
                  className={`py-1.5 rounded text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                    sideTab === "radio" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Team Radio ({liveData?.teamRadio?.length || 0})
                </button>
                <button
                  onClick={() => setSideTab("pits")}
                  className={`py-1.5 rounded text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                    sideTab === "pits" ? "bg-zinc-800 text-white" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Pit Stops ({liveData?.pitStops?.length || 0})
                </button>
              </div>
            </CardHeader>

            <CardContent className="p-3 max-h-80 overflow-y-auto space-y-2">
              {sideTab === "rc" && (
                visibleRaceControl.length > 0 ? (
                  visibleRaceControl.map((rc, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800/80 text-xs font-mono space-y-1"
                    >
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="flex items-center gap-1.5">
                          <AlertTriangle className="w-3 h-3 text-amber-400" />
                          <span className="text-zinc-400">
                            {rc.lapNumber ? `LAP ${rc.lapNumber}` : "SESSION"}
                          </span>
                          {rc.flag && (
                            <span className="px-1.5 py-0.2 rounded bg-zinc-800 text-white font-bold">
                              {rc.flag}
                            </span>
                          )}
                        </span>
                        <span className="text-zinc-500">
                          {new Date(rc.date).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="text-zinc-200 text-[11px] leading-snug">{rc.message}</p>
                    </div>
                  ))
                ) : (
                  <p className="text-xs font-mono text-zinc-500 py-8 text-center">
                    No FIA Race Control messages recorded for this session yet.
                  </p>
                )
              )}

              {sideTab === "radio" && (
                (liveData?.teamRadio?.length || 0) > 0 ? (
                  liveData!.teamRadio.map((tr, idx) => {
                    const isPlayingClip = playingRadioUrl === tr.recordingUrl;
                    return (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800/80 flex items-center justify-between gap-2 text-xs font-mono"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-1.5 h-7 rounded-full shrink-0"
                            style={{ backgroundColor: tr.teamColor }}
                          />
                          <div className="min-w-0">
                            <span className="font-bold text-white block truncate">
                              #{tr.driverNumber} {tr.code} — {tr.fullName}
                            </span>
                            <span className="text-[10px] text-zinc-500 block">
                              {new Date(tr.date).toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit",
                              })}
                            </span>
                          </div>
                        </div>

                        <Button
                          variant={isPlayingClip ? "racing" : "outline"}
                          size="sm"
                          onClick={() => toggleAudio(tr.recordingUrl)}
                          className="h-7 px-2.5 text-[10px] gap-1 shrink-0 cursor-pointer"
                        >
                          {isPlayingClip ? (
                            <>
                              <Square className="w-3 h-3 fill-white" /> Stop
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3 h-3" /> Play
                            </>
                          )}
                        </Button>
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs font-mono text-zinc-500 py-8 text-center">
                    No team radio recordings available for this session yet.
                  </p>
                )
              )}

              {sideTab === "pits" && (
                (liveData?.pitStops?.length || 0) > 0 ? (
                  liveData!.pitStops
                    .filter((p) => p.lapNumber <= currentLap)
                    .map((p, idx) => (
                      <div
                        key={idx}
                        className="p-2 rounded-lg bg-zinc-950 border border-zinc-800/80 flex items-center justify-between text-xs font-mono"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-1.5 h-5 rounded-full"
                            style={{ backgroundColor: p.teamColor }}
                          />
                          <span className="font-bold text-white">
                            #{p.driverNumber} {p.code}
                          </span>
                          <span className="text-zinc-500 text-[10px]">Lap {p.lapNumber}</span>
                        </div>
                        <div className="text-right">
                          <span className="text-amber-400 font-bold block">
                            {p.stopDuration ? `${p.stopDuration.toFixed(1)}s stop` : "--"}
                          </span>
                          <span className="text-[10px] text-zinc-500 block">
                            Lane: {p.laneDuration ? `${p.laneDuration.toFixed(1)}s` : "--"}
                          </span>
                        </div>
                      </div>
                    ))
                ) : (
                  <p className="text-xs font-mono text-zinc-500 py-8 text-center">
                    No pit stops recorded up to Lap {currentLap}.
                  </p>
                )
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 3. SELECTED DRIVER HEAD-TO-HEAD TELEMETRY INSPECTOR */}
      {focusedDriver && referenceLeader && (
        <Card className="border-zinc-800 bg-carbon-900/95 shadow-2xl">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-bold text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-racing-red" />
                  Selected Car ECU Comparison: #{focusedDriver.driverNumber} {focusedDriver.code} vs #{referenceLeader.driverNumber} {referenceLeader.code}
                </CardTitle>
                <CardDescription className="text-xs font-mono text-zinc-400">
                  Speed trace &amp; cumulative lap time delta ({headToHeadTrace?.sessionName || "Fastest Lap"}). Click any driver row above to switch comparison.
                </CardDescription>
              </div>
              {traceFetching && (
                <span className="text-xs font-mono text-amber-400 flex items-center gap-1">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading car trace...
                </span>
              )}
            </div>
          </CardHeader>

          <CardContent className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Speed Overlay */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <span className="flex items-center gap-1 font-bold text-zinc-200">
                  <Gauge className="w-3.5 h-3.5 text-racing-red" /> Speed (km/h)
                </span>
                <span>
                  <span style={{ color: traceColor1 }}>{focusedDriver.code}</span> vs{" "}
                  <span style={{ color: traceColor2 }}>{referenceLeader.code}</span>
                </span>
              </div>
              <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={headToHeadTrace?.points || []}
                    syncId="live-inspector"
                    margin={{ top: 5, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e2438" />
                    <XAxis dataKey="distance" stroke="#64748b" fontSize={10} tickFormatter={(v) => `${v}m`} />
                    <YAxis stroke="#64748b" fontSize={10} domain={[50, "dataMax + 15"]} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b0d14",
                        borderColor: "#27272a",
                        borderRadius: "8px",
                        fontSize: "11px",
                        fontFamily: "monospace",
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="speed1"
                      name={`${focusedDriver.code} km/h`}
                      stroke={traceColor1}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="speed2"
                      name={`${referenceLeader.code} km/h`}
                      stroke={traceColor2}
                      strokeWidth={2}
                      strokeDasharray="4 3"
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Time Delta */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <span className="flex items-center gap-1 font-bold text-zinc-200">
                  <Timer className="w-3.5 h-3.5 text-cyan-400" /> Time Delta (seconds)
                </span>
                <span>
                  {focusedDriver.code} relative to {referenceLeader.code}
                </span>
              </div>
              <div className="w-full h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={headToHeadTrace?.points || []}
                    syncId="live-inspector"
                    margin={{ top: 5, right: 12, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e2438" />
                    <XAxis dataKey="distance" stroke="#64748b" fontSize={10} tickFormatter={(v) => `${v}m`} />
                    <YAxis
                      stroke="#64748b"
                      fontSize={10}
                      tickFormatter={(v) => `${v > 0 ? "+" : ""}${Number(v).toFixed(2)}s`}
                    />
                    <ReferenceLine y={0} stroke="#52525b" strokeDasharray="2 2" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#0b0d14",
                        borderColor: "#27272a",
                        borderRadius: "8px",
                        fontSize: "11px",
                        fontFamily: "monospace",
                      }}
                      formatter={(val: any) => [`${Number(val) >= 0 ? "+" : ""}${Number(val).toFixed(3)}s`, "Delta"]}
                    />
                    <Area
                      type="monotone"
                      dataKey="deltaSeconds"
                      stroke="#22d3ee"
                      fill="#22d3ee"
                      fillOpacity={0.14}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
